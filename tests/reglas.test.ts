import { describe, expect, it } from 'vitest';
import { pareceDoble, preguntaPorOpcion, respuestaSocial } from '../src/intent/reglas';

describe('reglas sin modelo', () => {
  it('saludos y agradecimientos', () => {
    expect(respuestaSocial('Hola')).toMatch(/Hola/);
    expect(respuestaSocial('buenos días')).toMatch(/Hola/);
    expect(respuestaSocial('muchas gracias!')).toMatch(/gusto/);
    expect(respuestaSocial('hola quiero mis notas')).toBeNull();
  });
  it('preguntas por una opción', () => {
    expect(preguntaPorOpcion('¿para qué sirve Gestión de trámites?')).toBe('Gestión de trámites');
    expect(preguntaPorOpcion('que es paz y salvo')).toBe('paz y salvo');
    expect(preguntaPorOpcion('quiero pagar')).toBeNull();
  });
  it('frases que piden dos cosas', () => {
    expect(pareceDoble('ver mis notas y sacar un certificado')).toBe(true);
    expect(pareceDoble('notas finales')).toBe(false);
  });
});
