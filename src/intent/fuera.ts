/**
 * Temas de la universidad que NO están en el campus virtual
 * ("¿a qué hora abre la cafetería?", "perdí el carné", ...).
 *
 * No es entrenamiento del modelo: son FRASES DE EJEMPLO en data/fuera-del-campus.json. Se meten en el mismo buscador de trigramas que
 * los objetivos del mapa, como si fueran "objetivos falsos". Si la frase del
 * estudiante se parece más a uno de ellos que a cualquier opción real,
 * Minerva responde que eso no está en el campus, sin llamar al modelo.
 *
 * Para enseñarle una frase nueva basta con agregarla a la lista del tema.
 */
import datos from '../../data/fuera-del-campus.json';
import type { Nodo } from '../graph/mapa';
import { clasificar, construirIndice, type Indice } from './buscar';

export interface TemaFuera {
  id: string;
  tema: string;
  frases: string[];
}

interface SeccionFuera {
  respuesta: string;
  contacto: { area: string; correo: string };
  temas: TemaFuera[];
}

export const FUERA = datos as SeccionFuera;

const PREFIJO = 'fuera:';

/** Cada tema se vuelve un nodo "falso" cuyas frases son sus sinónimos. */
export const nodosFuera = (temas: TemaFuera[] = FUERA.temas): Nodo[] =>
  temas.map((t) => ({
    id: PREFIJO + t.id,
    label: t.tema,
    padre: null,
    pagina: null,
    sinonimos: t.frases,
  }));

/** Índice con los objetivos reales y los temas de fuera, para compararlos en igualdad. */
export const construirIndiceConFuera = (objetivos: Nodo[], aprendidas: Record<string, string[]> = {}, temas?: TemaFuera[]) =>
  construirIndice([...objetivos, ...nodosFuera(temas)], aprendidas);

/** Parecido mínimo con un ejemplo de fuera para creérselo (ajustado con tests/fuera.test.ts). */
export const MINIMO_FUERA = 0.35;
/** Ventaja mínima del tema de fuera sobre la mejor opción del campus. */
export const VENTAJA_FUERA = 0.15;

/**
 * Si la frase habla de un tema de fuera del campus (y se parece más a eso que
 * a cualquier opción del mapa), devuelve el tema; si no, null.
 */
export function temaFueraDelCampus(frase: string, indice: Indice, temas: TemaFuera[] = FUERA.temas): TemaFuera | null {
  const ranking = clasificar(frase, indice);
  const [primero] = ranking;
  if (!primero || !primero[0].startsWith(PREFIJO) || primero[1] < MINIMO_FUERA) return null;
  // Si una opción del campus está casi igual de cerca, no se descarta la frase:
  // mejor que el buscador o el modelo decidan ("menú principal" no es el menú del restaurante).
  const campus = ranking.find(([id]) => !id.startsWith(PREFIJO));
  if (campus && primero[1] - campus[1] < VENTAJA_FUERA) return null;
  const id = primero[0].slice(PREFIJO.length);
  return temas.find((t) => t.id === id) ?? null;
}
