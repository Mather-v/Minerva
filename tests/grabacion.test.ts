import { describe, expect, test } from 'vitest';
import { AVISO_SIN_PERMISO, componenteDeRuta, convertir, opcionDesactivada, textoSeguro, type EventoGrabado } from '../src/grabacion/convertir';

let t = 0;
const pagina = (componente: string, marco: EventoGrabado['marco'] = 'principal', titulo?: string): EventoGrabado => ({
  tipo: 'pagina',
  momento: (t += 1000),
  componente,
  marco,
  titulo,
});
const clic = (componente: string, texto: string): EventoGrabado => ({ tipo: 'clic', momento: (t += 1000), componente, marco: 'principal', texto });

describe('modo grabación', () => {
  test('saca el componente PeopleSoft de la ruta', () => {
    expect(componenteDeRuta('/psp/CSPRD/EMPLOYEE/SA/c/SA_LEARNER_SERVICES.SSS_STUDENT_CENTER.GBL')).toBe('SA_LEARNER_SERVICES.SSS_STUDENT_CENTER.GBL');
  });

  test('descarta textos con correos o números largos', () => {
    expect(textoSeguro('  Certificados   de estudio ')).toBe('Certificados de estudio');
    expect(textoSeguro('ana@universidad.edu.co')).toBeNull();
    expect(textoSeguro('Documento 1023456789')).toBeNull();
    expect(textoSeguro('313/262-8204')).toBeNull();
    expect(textoSeguro('31/05/2021')).toBeNull();
    expect(textoSeguro('ANA PÉREZ GÓMEZ')).toBeNull();
    expect(textoSeguro('MATEMATI 163G7E Álgebra Lineal 3,00 Escala 0-5 Aprueba. 3.0 4,2')).toBeNull();
    expect(textoSeguro('Gestión de Trámites')).toBe('Gestión de Trámites');
    expect(textoSeguro('CCONDUEST')).toBe('CCONDUEST');
  });

  test('clic + página nueva = arista del mapa; las hojas son objetivos', () => {
    const b = convertir([
      pagina('INICIO.GBL', 'principal', 'Página de inicio'),
      clic('INICIO.GBL', 'Centro del Alumno'),
      pagina('CENTRO.GBL'),
      pagina('CENTRO.GBL', 'iframe'), // el iframe avisa la misma página: no se duplica
      clic('CENTRO.GBL', 'Notas finales'),
      pagina('NOTAS.GBL'),
      clic('NOTAS.GBL', 'Inicio'),
      pagina('INICIO.GBL'),
      clic('INICIO.GBL', 'Gestión de trámites'),
      pagina('TRAMITES.GBL'),
    ]);
    const porPagina = Object.fromEntries(b.nodos.map((n) => [n.pagina, n]));
    expect(b.nodos).toHaveLength(4);
    expect(porPagina['INICIO.GBL']).toMatchObject({ id: 'inicio', padre: null, label: 'Página de inicio' });
    expect(porPagina['CENTRO.GBL']).toMatchObject({ id: 'centro-del-alumno', padre: 'inicio' });
    expect(porPagina['NOTAS.GBL']).toMatchObject({ id: 'notas-finales', padre: 'centro-del-alumno', es_objetivo: true });
    expect(porPagina['TRAMITES.GBL']).toMatchObject({ padre: 'inicio', es_objetivo: true });
    expect(porPagina['CENTRO.GBL']?.es_objetivo).toBeUndefined();
    expect(b.volverAlInicio.texto).toBe('Página de inicio');
  });

  test('avisa de clics que no cambian de página (menús internos)', () => {
    const b = convertir([pagina('INICIO.GBL'), clic('INICIO.GBL', 'Menú'), clic('INICIO.GBL', 'Certificados'), pagina('CERT.GBL')]);
    expect(b.avisos.join(' ')).toMatch(/"Menú"/);
    expect(b.nodos.find((n) => n.pagina === 'CERT.GBL')?.label).toBe('Certificados');
  });

  test('reconoce el aviso de PeopleSoft de "no autorizado"', () => {
    expect(AVISO_SIN_PERMISO.test('No está autorizado a acceder a este componente.')).toBe(true);
    expect(AVISO_SIN_PERMISO.test('You are not authorized to access this component.')).toBe(true);
    expect(AVISO_SIN_PERMISO.test('Certificados de estudio')).toBe(false);
  });

  test('una página con aviso de "no autorizado" queda sin permiso', () => {
    const b = convertir([
      pagina('INICIO.GBL'),
      clic('INICIO.GBL', 'Paz y salvo'),
      { ...pagina('PAZ.GBL'), sinPermiso: true },
    ]);
    expect(b.nodos.find((n) => n.pagina === 'PAZ.GBL')).toMatchObject({ estado: 'sin_permiso', es_objetivo: true });
    expect(b.nodos.find((n) => n.pagina === 'INICIO.GBL')?.estado).toBe('disponible');
  });

  test('las opciones grises se agregan como objetivos no disponibles', () => {
    expect(opcionDesactivada('Paz y salvo (sin permiso)')).toEqual({ label: 'Paz y salvo', estado: 'sin_permiso' });
    expect(opcionDesactivada('Biblioteca virtual')).toEqual({ label: 'Biblioteca virtual', estado: 'no_implementado' });
    const b = convertir([{ ...pagina('INICIO.GBL'), desactivadas: ['Biblioteca virtual'] }]);
    expect(b.nodos.find((n) => n.label === 'Biblioteca virtual')).toMatchObject({
      padre: 'inicio',
      pagina: null,
      estado: 'no_implementado',
      es_objetivo: true,
    });
  });
});
