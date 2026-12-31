/**
 * Pruebas de la comprensión de intención con frases como las diría un estudiante,
 * incluidas frases mal escritas. Correr con: npm test
 */
import { describe, expect, it } from 'vitest';
import { buscar, construirIndice } from '../src/intent/buscar';
import { objetivos } from '../src/graph/mapa';

const indice = construirIndice(objetivos());

const casos: [string, string][] = [
  ['necesito el certificado de estudio', 'certificados-estudio'],
  ['certifcado de estudio', 'certificados-estudio'],
  ['constancia de que estudio aqui', 'certificados-estudio'],
  ['quiero ver mis notas', 'notas-finales'],
  ['notas finales', 'notas-finales'],
  ['como me fue en el semestre', 'notas-finales'],
  ['inscribir materias', 'inscripcion-materias'],
  ['inscripsion de materias', 'inscripcion-materias'],
  ['pagar matricula', 'pago-matricula'],
  ['recibo de pago del semestre', 'pago-matricula'],
  ['cambiar mi direccion', 'datos-personales'],
  ['actualizar mis datos personales', 'datos-personales'],
  ['biblioteca', 'biblioteca'],
];

describe('buscar intención', () => {
  for (const [frase, esperado] of casos) {
    it(`"${frase}" → ${esperado}`, () => {
      const r = buscar(frase, indice);
      const ids =
        r.tipo === 'directo' ? [r.nodo.id] : r.tipo === 'dudas' ? r.opciones.map((n) => n.id) : [];
      // Vale acertar directo o que la respuesta correcta esté entre las opciones.
      expect(ids).toContain(esperado);
    });
  }

  it('no inventa: una frase sin relación no da resultado', () => {
    expect(buscar('pizza con piña', indice).tipo).toBe('nada');
  });

  it('aprende: una frase elegida por el estudiante pasa a ir directo', () => {
    const frase = 'el papelito para el banco';
    expect(buscar(frase, indice).tipo).not.toBe('directo');
    const conMemoria = construirIndice(objetivos(), { 'certificados-estudio': [frase] });
    const r = buscar(frase, conMemoria);
    expect(r.tipo === 'directo' && r.nodo.id).toBe('certificados-estudio');
  });

  it('si la frase es ambigua, pregunta en vez de adivinar', () => {
    const r = buscar('certificado', indice);
    expect(r.tipo).toBe('dudas');
  });
});
