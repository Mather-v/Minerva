/**
 * Frases que piden DOS cosas del campus ("ver mis notas y sacar un certificado").
 *
 * Minerva solo puede guiar a un lugar a la vez, así que parte la frase en dos,
 * busca cada mitad por separado y pregunta por cuál empezar. Al llegar a la
 * primera, ofrece seguir con la otra. Todo con el buscador, sin el modelo.
 *
 * Una mitad puede ser ambigua ("sacar un certificado": ¿de notas o de estudio?).
 * Esa mitad se resuelve después con el camino de siempre (opciones o modelo).
 */
import type { Nodo } from '../graph/mapa';
import { buscar, type Indice, type Resultado } from './buscar';
import { partirEnDos } from './reglas';

export interface Parte {
  frase: string;
  /** El objetivo, si la mitad es clara; si es ambigua, undefined. */
  nodo?: Nodo;
  /** Texto del botón: el nombre del objetivo o, si es ambigua, la mitad de la frase. */
  label: string;
}

const comillas = (t: string) => `"${t.charAt(0).toUpperCase()}${t.slice(1)}"`;

/** Si la frase pide dos cosas distintas del campus, devuelve las dos partes; si no, null. */
export function dosPedidos(frase: string, indice: Indice): [Parte, Parte] | null {
  const partes = partirEnDos(frase);
  if (!partes) return null;
  const ra = buscar(partes[0], indice);
  const rb = buscar(partes[1], indice);
  if (ra.tipo === 'nada' || rb.tipo === 'nada') return null;
  // Al menos una mitad tiene que ser clara; si no, es una sola duda ("certificado y constancia").
  if (ra.tipo !== 'directo' && rb.tipo !== 'directo') return null;
  const ids = (r: Resultado) => (r.tipo === 'directo' ? [r.nodo.id] : r.tipo === 'dudas' ? r.opciones.map((n) => n.id) : []);
  const [ia, ib] = [ids(ra), ids(rb)];
  // Si una mitad solo puede ser lo mismo que la otra, no son dos cosas.
  if (ia.every((id) => ib.includes(id)) || ib.every((id) => ia.includes(id))) return null;

  const parte = (f: string, r: Resultado): Parte =>
    r.tipo === 'directo' ? { frase: f, nodo: r.nodo, label: r.nodo.label } : { frase: f, label: comillas(f) };
  return [parte(partes[0], ra), parte(partes[1], rb)];
}
