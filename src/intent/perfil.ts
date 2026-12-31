/**
 * Perfil de Minerva: responde cuando le preguntan por ella ("¿quién eres?",
 * "¿cómo estás?", "¿qué puedes hacer?"). Los textos viven en
 * data/perfil-minerva.json para poder cambiarlos sin tocar el código.
 *
 * Entiende variaciones de cada pregunta, palabra por palabra: sin tildes, sin
 * la "s" final ("qué puede hacer"), con abreviaturas ("q puedes hacer") o con
 * errores pequeños. Pero solo si la frase es esa pregunta (con a lo sumo una
 * palabra de más): "qué puedo hacer con mis notas" sigue yendo al campus.
 */
import perfil from '../../data/perfil-minerva.json';
import { mismaPalabra } from './buscar';

export interface TemaPerfil {
  id: string;
  respuesta: string;
}

// Palabras que pueden rodear la pregunta sin cambiarla.
const RELLENO = new Set(
  'hola oye oiga hey buenas buenos dias tardes noches minerva por favor porfa porfavor y tu usted dime cuentame'.split(' '),
);
// Abreviaturas comunes al escribir.
const ABREVIATURAS: Record<string, string> = { q: 'que', k: 'que', ke: 'que', xq: 'por que', pq: 'por que', tb: 'tambien' };

const palabras = (texto: string) =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zñ\s]/g, ' ')
    .split(/\s+/)
    .flatMap((p) => (ABREVIATURAS[p] ?? p).split(' '))
    .filter((p) => p && !RELLENO.has(p));

/** Cada palabra de una lista encuentra pareja en la otra. */
const cubre = (a: string[], b: string[]) => a.every((x) => b.some((y) => x === y || mismaPalabra(x, y)));

/** ¿La frase es esta pregunta? Toda la pregunta aparece y sobra a lo sumo una palabra. */
function esLaPregunta(frase: string[], pregunta: string[]): boolean {
  if (!pregunta.length || frase.length > pregunta.length + 1) return false;
  const sobrantes = frase.filter((x) => !pregunta.some((y) => x === y || mismaPalabra(x, y))).length;
  return cubre(pregunta, frase) && sobrantes <= 1;
}

const temas = perfil.temas.map((t) => ({ ...t, preguntas: t.frases.map(palabras) }));

/** El tema del perfil que pregunta la frase (con una de sus respuestas, al azar), o null. */
export function preguntaPorMinerva(frase: string, azar: () => number = Math.random): TemaPerfil | null {
  const limpia = palabras(frase);
  // Solo su nombre (o "hola Minerva"): se presenta.
  if (!limpia.length) return /minerva/i.test(frase) ? preguntaPorMinerva('quien eres', azar) : null;
  // La pregunta más larga que calce gana ("que no puedes hacer" antes que "que puedes hacer").
  let mejor: { tema: (typeof temas)[number]; largo: number } | null = null;
  for (const tema of temas)
    for (const p of tema.preguntas)
      if (esLaPregunta(limpia, p) && (!mejor || p.length > mejor.largo)) mejor = { tema, largo: p.length };
  if (!mejor) return null;
  const { respuestas, id } = mejor.tema;
  return { id, respuesta: respuestas[Math.floor(azar() * respuestas.length)]! };
}
