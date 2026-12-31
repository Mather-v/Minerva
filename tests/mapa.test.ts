/** Pruebas del mapa: ¿calcula bien el siguiente clic? Correr con: npm test */
import { describe, expect, it } from 'vitest';
import { nodo, siguientePaso } from '../src/graph/mapa';

describe('siguiente paso', () => {
  it('desde inicio, el primer clic hacia el certificado es "Gestión de trámites"', () => {
    const paso = siguientePaso('certificados-estudio', nodo('inicio'));
    expect(paso).toMatchObject({ tipo: 'clic', texto: 'Gestión de trámites' });
  });

  it('desde Certificados, el siguiente clic es el objetivo', () => {
    const paso = siguientePaso('certificados-estudio', nodo('certificados'));
    expect(paso).toMatchObject({ tipo: 'clic', texto: 'Certificados de estudio' });
  });

  it('en otra rama, recalcula volviendo a Inicio (como un GPS)', () => {
    expect(siguientePaso('certificados-estudio', nodo('perfil')).tipo).toBe('volver-inicio');
  });

  it('en el objetivo, avisa que llegaste', () => {
    expect(siguientePaso('notas-finales', nodo('notas-finales')).tipo).toBe('llegaste');
  });
});
