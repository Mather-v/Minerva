/**
 * Situaciones que se resuelven con reglas, sin modelo (documento de alcance):
 *  - Saludos y agradecimientos (situación 9).
 *  - "¿Para qué sirve X?" (situación 6): se responde con la descripción del mapa.
 */
import { normalizar } from './buscar';

const SALUDOS = new Set(['hola', 'buenas', 'buenos', 'dias', 'tardes', 'noches', 'hey', 'saludos', 'que', 'tal']);
const GRACIAS = new Set(['gracias', 'muchas', 'mil', 'listo', 'perfecto', 'genial', 'chao', 'adios']);

/** Respuesta fija si la frase es SOLO un saludo o un agradecimiento; si no, null. */
export function respuestaSocial(frase: string): string | null {
  const palabras = frase
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!palabras.length) return null;
  if (palabras.every((p) => SALUDOS.has(p))) return '¡Hola! Dime qué necesitas hacer en el campus y te guío.';
  if (palabras.every((p) => GRACIAS.has(p))) return '¡Con gusto! Si necesitas algo más, aquí estoy.';
  return null;
}

const PREGUNTA_DESCRIPCION = /^\s*¿?\s*(para\s+qu[eé]\s+(sirve|es)|qu[eé]\s+(es|hay\s+en|hago\s+en|significa))\s+/i;

/**
 * Si la frase pregunta qué es o para qué sirve una opción, devuelve el resto
 * de la frase (el nombre de la opción); si no, null.
 */
export function preguntaPorOpcion(frase: string): string | null {
  const m = frase.match(PREGUNTA_DESCRIPCION);
  if (!m) return null;
  const resto = frase.slice(m[0].length).replace(/[?¿]/g, '').trim();
  return normalizar(resto).length ? resto : null;
}

/**
 * ¿La frase pide dos cosas? ("ver mis notas y sacar un certificado").
 * Solo es una pista: el modelo y el estudiante deciden.
 */
export const pareceDoble = (frase: string) => /\s(y|tambi[eé]n|adem[aá]s)\s/i.test(frase);

const SEPARADOR_DOBLE = /\s+(?:y\s+(?:tambi[eé]n|adem[aá]s)|y|tambi[eé]n|adem[aá]s|luego|despu[eé]s)\s+/i;

/**
 * Parte una frase que pide dos cosas en sus dos mitades:
 * "ver mis notas y sacar un certificado" → ["ver mis notas", "sacar un certificado"].
 * Si no hay separador, o una mitad queda vacía, devuelve null.
 */
export function partirEnDos(frase: string): [string, string] | null {
  const m = SEPARADOR_DOBLE.exec(frase);
  if (!m) return null;
  const a = frase.slice(0, m.index).trim();
  const b = frase.slice(m.index + m[0].length).trim();
  return normalizar(a).length && normalizar(b).length ? [a, b] : null;
}
