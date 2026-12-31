import { describe, expect, it } from 'vitest';
import { preguntaPorMinerva } from '../src/intent/perfil';

const tema = (f: string) => preguntaPorMinerva(f)?.id ?? null;

describe('perfil de Minerva', () => {
  it.each([
    ['¿Quién eres?', 'presentacion'],
    ['Hola Minerva, ¿cómo te llamas?', 'presentacion'],
    ['preséntate', 'presentacion'],
    ['hola minerva', 'presentacion'],
    ['¿Cómo estás?', 'estado'],
    ['oye minerva como estas', 'estado'],
    ['¿Qué puedes hacer?', 'capacidades'],
    ['ayuda', 'capacidades'],
    ['¿en qué me puedes ayudar?', 'capacidades'],
    ['¿por qué te llamas Minerva?', 'nombre'],
    ['¿eres un robot?', 'naturaleza'],
    ['¿guardas mis datos?', 'privacidad'],
    ['¿quién te creó?', 'creadores'],
    ['¿puedes pagar por mí?', 'limites'],
    ['que puede hacer', 'capacidades'],
    ['q puedes hacer', 'capacidades'],
    ['Minerva, ¿qué puedes hacer por mí?', 'capacidades'],
    ['que no puedes hacer', 'limites'],
    ['como estas tu', 'estado'],
    ['oye y como te llamas', 'presentacion'],
    ['por que te llamas asi minerva', 'nombre'],
  ])('"%s" → %s', (frase, id) => {
    expect(tema(frase)).toBe(id);
  });

  it.each(['quiero ver mis notas', 'que puedo hacer con mis notas', 'como estan mis notas', 'hola', 'ayuda con la matricula', 'que puedo hacer para pagar', 'como hago un certificado'])(
    '"%s" no es una pregunta sobre Minerva',
    (frase) => {
      expect(tema(frase)).toBeNull();
    },
  );

  it('cada respuesta es breve (para leerla y oírla rápido)', () => {
    for (const f of ['quien eres', 'como estas', 'que puedes hacer', 'por que minerva', 'eres un robot', 'guardas mis datos'])
      for (const azar of [0, 0.5, 0.99]) expect(preguntaPorMinerva(f, () => azar)!.respuesta.length).toBeLessThan(260);
  });

  it('varía la respuesta para no sonar repetida', () => {
    const distintas = new Set([0, 0.5, 0.99].map((azar) => preguntaPorMinerva('como estas', () => azar)!.respuesta));
    expect(distintas.size).toBeGreaterThan(1);
  });
});
