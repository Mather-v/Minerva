import { describe, expect, test } from 'vitest';
import { objetivos } from '../src/graph/mapa';
import { buscar, construirIndice } from '../src/intent/buscar';
import { construirIndiceConFuera, FUERA, temaFueraDelCampus } from '../src/intent/fuera';

const indice = construirIndiceConFuera(objetivos());

describe('temas de la universidad fuera del campus virtual', () => {
  // Frases que NO están copiadas en campus.json: comprueban que generaliza.
  test.each([
    ['donde almuerzo', 'cafeteria'],
    ['perdi mi carne', 'carne'],
    ['cita con el psicologo', 'bienestar'],
    ['clave del internet', 'instalaciones'],
    ['donde queda el bloque 5', 'instalaciones'],
    ['cuando son los grados', 'eventos'],
  ])('"%s" → %s', (frase, tema) => {
    expect(temaFueraDelCampus(frase, indice)?.id).toBe(tema);
  });

  test('la frase del caso débil ya no pregunta por opciones del campus', () => {
    expect(temaFueraDelCampus('¿A qué hora abre la cafetería?', indice)?.id).toBe('cafeteria');
  });

  test.each(['ver mis notas', 'quiero pagar la matricula', 'inscribir materias', 'horario de la biblioteca', 'necesito un certificado', 'paz y salvo', 'actualizar mis datos', 'el profe no ha subido las notas'])(
    '"%s" sigue siendo del campus',
    (frase) => {
      expect(temaFueraDelCampus(frase, indice)).toBeNull();
    },
  );

  test('los temas de fuera no aparecen en el buscador normal', () => {
    const r = buscar('donde almuerzo', construirIndice(objetivos()));
    expect(r.tipo === 'directo' ? r.nodo.id : '').not.toMatch(/^fuera:/);
  });

  test('cada tema tiene frases y hay respuesta y contacto', () => {
    expect(FUERA.respuesta).toMatch(/campus virtual/);
    expect(FUERA.contacto.correo).toBe('administracion@universidad.edu.co');
    for (const t of FUERA.temas) expect(t.frases.length).toBeGreaterThan(2);
  });
});
