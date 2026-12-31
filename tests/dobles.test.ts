import { describe, expect, test } from 'vitest';
import { objetivos } from '../src/graph/mapa';
import { construirIndice } from '../src/intent/buscar';
import { dosPedidos } from '../src/intent/dobles';
import { partirEnDos } from '../src/intent/reglas';

const indice = construirIndice(objetivos());
const resumen = (f: string) => dosPedidos(f, indice)?.map((p) => p.nodo?.id ?? `"${p.frase}"`) ?? null;

describe('frases que piden dos cosas', () => {
  test('parte la frase por "y", "también", "además", "luego"', () => {
    expect(partirEnDos('ver mis notas y sacar un certificado')).toEqual(['ver mis notas', 'sacar un certificado']);
    expect(partirEnDos('pagar la matricula y tambien inscribir materias')).toEqual(['pagar la matricula', 'inscribir materias']);
    expect(partirEnDos('actualizar mis datos luego la biblioteca')).toEqual(['actualizar mis datos', 'la biblioteca']);
    expect(partirEnDos('ver mis notas')).toBeNull();
  });

  test('el caso débil: notas + un certificado ambiguo', () => {
    expect(resumen('ver mis notas y sacar un certificado')).toEqual(['notas-finales', '"sacar un certificado"']);
  });

  test('dos objetivos claros', () => {
    expect(resumen('pagar la matricula y tambien inscribir materias')).toEqual(['pago-matricula', 'inscripcion-materias']);
    expect(resumen('actualizar mis datos y luego ver la biblioteca')).toEqual(['datos-personales', 'biblioteca']);
  });

  test.each(['quiero un paz y salvo', 'notas y notas finales', 'buscar libros y revistas', 'necesito un certificado y una constancia'])(
    '"%s" no se trata como doble',
    (f) => {
      expect(resumen(f)).toBeNull();
    },
  );
});
