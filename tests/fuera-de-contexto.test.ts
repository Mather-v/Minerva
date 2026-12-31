/**
 * Frases sin relación con el campus (o mal entendidas por la voz): Minerva no
 * debe guiar a ningún lado ni sugerir opciones que no tienen nada que ver.
 */
import { describe, expect, it } from 'vitest';
import real from '../data/campus.json';
import type { Nodo } from '../src/graph/mapa';
import { buscar, construirIndice } from '../src/intent/buscar';
import { construirIndiceConFuera, temaFueraDelCampus } from '../src/intent/fuera';

const objetivos = (real.nodos as Nodo[]).filter((n) => n.es_objetivo);
const indice = construirIndice(objetivos);
const conFuera = construirIndiceConFuera(objetivos);

/** Lo que haría Minerva: "fuera", "nada", "dudas:<ids>" o el id al que guía. */
function respuesta(frase: string): string {
  if (temaFueraDelCampus(frase, conFuera)) return 'fuera';
  const r = buscar(frase, indice);
  return r.tipo === 'directo' ? r.nodo.id : r.tipo === 'dudas' ? `dudas:${r.opciones.map((o) => o.id).join(',')}` : 'nada';
}

describe('frases fuera de contexto', () => {
  it.each([
    'soy minerva te acompañó paso a paso por el campus virtual',
    'qué día es hoy',
    'el perro se comió mi tarea',
    'cuéntame un chiste',
    'mmm este pues no sé',
    'cuál es la capital de francia',
    'me duele la cabeza',
    'quién ganó el partido',
    'ponme música',
    'eh bueno o sea',
    'el clima de mañana',
    'tengo hambre',
    'como se hace una torta',
    'eso no era',
    'estoy aburrido',
    'buenas tardes señor',
    'que es esto',
    'pasame el link',
    'no entiendo nada',
  ])('"%s" no guía ni sugiere nada', (frase) => {
    expect(['nada', 'fuera']).toContain(respuesta(frase));
  });

  it.each(['quiero comprar zapatos', 'la casa del árbol', 'el número de la suerte'])(
    '"%s" comparte una sola palabra: a lo sumo pregunta, nunca guía directo',
    (frase) => {
      expect(respuesta(frase)).toMatch(/^(nada|fuera|dudas:)/);
    },
  );
});

describe('las frases reales del campus siguen funcionando', () => {
  it.each([
    ['mis notas del semestre pasado', 'mis-calificaciones'],
    ['quiero cambiar mi correo', 'correos'],
    ['como va mi tramite', 'consulta-tramites'],
    ['inscribirme a un taller', 'eventos'],
    ['buscar un profesor', 'buscar-profesores'],
    ['materias que ya vi', 'historial-cursos'],
    ['mi promedio', 'registros-academicos'],
    ['pagar', 'recibo-pago'],
    ['ver las materias que tengo', 'lista-clases'],
    ['quiero aplicar a una beca', 'convocatorias'],
    ['contacto de emergencia', 'contactos-emergencia'],
    ['cuando me toca inscribir', 'citas-inscripcion'],
    ['quiero ver mi historial', 'historial-cursos'],
    ['cambiar el telefono', 'telefonos'],
  ])('"%s" → %s (directo o entre las opciones)', (frase, id) => {
    expect(respuesta(frase)).toMatch(new RegExp(`^(dudas:.*)?${id}`));
  });
});
