/**
 * Comprensión de intención 100 % local, sin LLM.
 *
 * Idea: convertir cada texto en un VECTOR de trigramas (trozos de 3 letras)
 * pesados con TF-IDF, y comparar vectores con SIMILITUD COSENO.
 *  - Los trigramas toleran errores: "certifcado" comparte casi todos sus
 *    trozos con "certificado".
 *  - TF-IDF da más peso a los trozos raros ("cer", "tif") que a los comunes.
 *  - El coseno mide el ángulo entre dos vectores: 1 = idénticos, 0 = nada en común.
 */
import type { Nodo } from '../graph/mapa';

// Palabras que no aportan significado a la búsqueda.
const PALABRAS_VACIAS = new Set(
  ('a al algo como con de del donde el en es esta este hacer la las lo los me mi mis necesito ' +
    'para por puedo que quiero quisiera se sobre su tengo un una unas unos ver voy y yo ayuda ayudame ir llevame muestrame luego tambien despues ademas')
    .split(' '),
);

/** minúsculas, sin tildes, sin signos y sin palabras vacías. */
export function normalizar(texto: string): string[] {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita tildes: "matrícula" → "matricula"
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .split(/\s+/)
    .filter((p) => p.length > 1 && !PALABRAS_VACIAS.has(p));
}

/** Trigramas de cada palabra, con bordes: "nota" → " no", "not", "ota", "ta ". */
function trigramas(palabras: string[]): Map<string, number> {
  const conteo = new Map<string, number>();
  for (const p of palabras) {
    const conBordes = ` ${p} `;
    for (let i = 0; i < conBordes.length - 2; i++) {
      const t = conBordes.slice(i, i + 3);
      conteo.set(t, (conteo.get(t) ?? 0) + 1);
    }
  }
  return conteo;
}

type Vector = Map<string, number>;

function coseno(a: Vector, b: Vector): number {
  let producto = 0;
  let normaA = 0;
  let normaB = 0;
  for (const [t, v] of a) {
    normaA += v * v;
    producto += v * (b.get(t) ?? 0);
  }
  for (const v of b.values()) normaB += v * v;
  return normaA && normaB ? producto / Math.sqrt(normaA * normaB) : 0;
}

/** Un "documento" por cada frase conocida de cada objetivo. */
interface Documento {
  nodoId: string;
  conteo: Map<string, number>;
  palabras: string[];
}

export interface Indice {
  documentos: Documento[];
  idf: Map<string, number>;
  nodos: Map<string, Nodo>;
}

/**
 * Construye el índice. Cada objetivo aporta varias frases (nombre, sinónimos,
 * descripción y las frases aprendidas de los estudiantes).
 */
export function construirIndice(objetivos: Nodo[], aprendidas: Record<string, string[]> = {}): Indice {
  const documentos: Documento[] = [];
  for (const n of objetivos) {
    const frases = [n.label, ...(n.sinonimos ?? []), n.descripcion ?? '', ...(aprendidas[n.id] ?? [])];
    for (const f of frases) {
      const palabras = normalizar(f);
      if (palabras.length) documentos.push({ nodoId: n.id, conteo: trigramas(palabras), palabras });
    }
  }
  // IDF: cuanto menos documentos tienen un trigrama, más pesa.
  const df = new Map<string, number>();
  for (const d of documentos) for (const t of d.conteo.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = new Map<string, number>();
  for (const [t, n] of df) idf.set(t, Math.log(1 + documentos.length / n));
  return { documentos, idf, nodos: new Map(objetivos.map((n) => [n.id, n])) };
}

const ponderar = (conteo: Map<string, number>, idf: Map<string, number>): Vector =>
  new Map([...conteo].map(([t, tf]) => [t, tf * (idf.get(t) ?? Math.log(2))]));

export type Resultado =
  | { tipo: 'directo'; nodo: Nodo; puntaje: number }
  | { tipo: 'dudas'; opciones: Nodo[] }
  | { tipo: 'nada' };

/**
 * ¿Dos palabras son "la misma"? Igual raíz (las primeras 5 letras: "inscribirme"
 * e "inscribir", "profesora" y "profesores") o trigramas casi iguales (errores
 * de tipeo o de la voz: "certifcado"). Así "clima" no se confunde con "clase".
 */
export function mismaPalabra(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) return true;
  const ta = [...trigramas([a]).keys()];
  const tb = new Set(trigramas([b]).keys());
  const comunes = ta.filter((t) => tb.has(t)).length;
  return (2 * comunes) / (ta.length + tb.size) >= 0.6;
}

/**
 * Cuánto se cubren la frase y la frase conocida, palabra por palabra (0 a 1):
 * qué parte de la frase se reconoce y qué parte de la frase conocida aparece.
 * Una sola palabra suelta en común ("casa", "número") no alcanza para guiar:
 * "la casa del árbol" no es "Direcciones".
 */
function cobertura(consulta: string[], documento: string[]) {
  const enConsulta = consulta.filter((p) => documento.some((d) => mismaPalabra(p, d))).length / consulta.length;
  const enDocumento = documento.filter((d) => consulta.some((p) => mismaPalabra(p, d))).length / documento.length;
  const armonica = enConsulta && enDocumento ? (2 * enConsulta * enDocumento) / (enConsulta + enDocumento) : 0;
  return { enConsulta, enDocumento, armonica };
}

/** ¿Alguna frase conocida del objetivo cumple la condición de cobertura? */
function cubre(nodoId: string, palabras: string[], indice: Indice, ok: (c: ReturnType<typeof cobertura>) => boolean) {
  return indice.documentos.some((d) => d.nodoId === nodoId && ok(cobertura(palabras, d.palabras)));
}

// Umbrales (se ajustan con las pruebas de tests/buscar.test.ts y tests/fuera-de-contexto.test.ts).
const SEGURO = 0.45; // por encima: confiamos
const VENTAJA = 0.15; // diferencia mínima con el segundo
const MINIMO = 0.3; // por debajo: no entendimos
// Para guiar sin preguntar: se reconocen casi todas las palabras de la frase y al
// menos la mitad de la frase conocida. Para siquiera sugerir: la media armónica.
const COBERTURA_GUIAR = 0.66; // dos de cada tres palabras
const COBERTURA_SUGERIR = 0.5;

/** Todos los objetivos ordenados por parecido con la frase: [[id, puntaje], ...]. */
export function clasificar(frase: string, indice: Indice): [string, number][] {
  const palabras = normalizar(frase);
  if (!palabras.length) return [];
  const consulta = ponderar(trigramas(palabras), indice.idf);

  // Puntaje de cada objetivo = su mejor frase (incluidas las aprendidas).
  const mejores = new Map<string, number>();
  for (const d of indice.documentos) {
    const s = coseno(consulta, ponderar(d.conteo, indice.idf));
    if (s > (mejores.get(d.nodoId) ?? 0)) mejores.set(d.nodoId, s);
  }
  return [...mejores].sort((a, b) => b[1] - a[1]);
}

/** Devuelve el objetivo más parecido a la frase, o varias opciones si hay empate. */
export function buscar(frase: string, indice: Indice): Resultado {
  const ranking = clasificar(frase, indice);
  const [primero, segundo] = ranking;
  if (!primero || primero[1] < MINIMO) return { tipo: 'nada' };

  const palabras = normalizar(frase);
  const ventaja = primero[1] - (segundo?.[1] ?? 0);
  if (primero[1] >= SEGURO && ventaja >= VENTAJA && cubre(primero[0], palabras, indice, (c) => c.enConsulta >= COBERTURA_GUIAR && c.enDocumento >= 0.5)) {
    return { tipo: 'directo', nodo: indice.nodos.get(primero[0])!, puntaje: primero[1] };
  }
  // Empate o poca seguridad: ofrecemos hasta 3 opciones cercanas, pero solo las
  // que de verdad comparten palabras con la frase (no un parecido de letras).
  const opciones = ranking
    .filter(([, s]) => s >= MINIMO && s >= primero[1] - 0.15)
    .filter(([id]) => cubre(id, palabras, indice, (c) => c.armonica >= COBERTURA_SUGERIR))
    .slice(0, 3)
    .map(([id]) => indice.nodos.get(id)!);
  return opciones.length ? { tipo: 'dudas', opciones } : { tipo: 'nada' };
}
