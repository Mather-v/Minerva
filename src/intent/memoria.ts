/**
 * Memoria de ejemplos: así "aprende" Minerva sin reentrenar ningún modelo.
 *
 * Cuando el estudiante elige una opción tras una duda, guardamos su frase
 * como un ejemplo más de ese objetivo. La próxima vez, esa frase (o una
 * parecida) va directo. Es el principio de k-NN (vecinos más cercanos):
 * aprender = añadir ejemplos, no cambiar pesos.
 *
 * Todo se guarda en chrome.storage.local, solo en el equipo del estudiante.
 */
export type Aprendidas = Record<string, string[]>;

const CLAVE = 'local:minerva:aprendidas';
const MAXIMO_POR_OBJETIVO = 50;

const limpiar = (frase: string) => frase.trim().toLowerCase().replace(/\s+/g, ' ');

export async function cargarAprendidas(): Promise<Aprendidas> {
  return (await storage.getItem<Aprendidas>(CLAVE)) ?? {};
}

/** Guarda la frase como ejemplo del objetivo elegido (y la quita de los demás). */
export async function aprender(frase: string, objetivoId: string): Promise<Aprendidas> {
  const f = limpiar(frase);
  const memoria = await cargarAprendidas();
  for (const id of Object.keys(memoria)) memoria[id] = memoria[id]!.filter((x) => x !== f);
  const lista = memoria[objetivoId] ?? [];
  memoria[objetivoId] = [f, ...lista].slice(0, MAXIMO_POR_OBJETIVO);
  await storage.setItem(CLAVE, memoria);
  return memoria;
}

/** "No era esto": si la frase estaba aprendida para ese objetivo, se olvida. */
export async function olvidar(frase: string, objetivoId: string): Promise<Aprendidas> {
  const memoria = await cargarAprendidas();
  memoria[objetivoId] = (memoria[objetivoId] ?? []).filter((x) => x !== limpiar(frase));
  await storage.setItem(CLAVE, memoria);
  return memoria;
}

/**
 * Descarga las frases aprendidas como JSON. Sirve de set de evaluación
 * (frase → objetivo correcto) y para proponer sinónimos nuevos al mapa.
 */
export async function exportarAprendidas() {
  const memoria = await cargarAprendidas();
  const filas = Object.entries(memoria).flatMap(([objetivo, frases]) => frases.map((frase) => ({ frase, objetivo })));
  const blob = new Blob([JSON.stringify(filas, null, 2)], { type: 'application/json' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = 'minerva-frases.json';
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}
