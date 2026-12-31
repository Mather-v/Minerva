/** El mapa del campus REAL (data/campus.json): que esté bien armado y que Minerva lo entienda. */
import { describe, expect, it } from 'vitest';
import real from '../data/campus.json';
import { nodoDePagina, type Nodo } from '../src/graph/mapa';
import { buscar, construirIndice } from '../src/intent/buscar';
import { construirIndiceConFuera, temaFueraDelCampus } from '../src/intent/fuera';

const nodos = real.nodos as Nodo[];
const objetivos = nodos.filter((n) => n.es_objetivo);
const porId = new Map(nodos.map((n) => [n.id, n]));

describe('mapa del campus real', () => {
  it('cada nodo cuelga de un padre que existe y hay una sola raíz', () => {
    expect(nodos.filter((n) => n.padre === null)).toHaveLength(1);
    for (const n of nodos) if (n.padre) expect(porId.has(n.padre), n.id).toBe(true);
  });

  it('cada objetivo tiene página, sinónimos y contacto', () => {
    for (const n of objetivos) {
      if (n.id !== 'autoservicio') expect(n.pagina, n.id).toBeTruthy(); // Autoservicio es un menú que se despliega, sin página propia
      expect(n.sinonimos?.length, n.id).toBeGreaterThan(1);
      expect(n.contacto?.correo, n.id).toMatch(/@/);
    }
  });

  it('los recuadros que comparten página se distinguen por el título', () => {
    const ruta = '/psp/CSPRD/EMPLOYEE/SA/c/NUI_FRAMEWORK.PT_AGSTARTPAGE_NUI.GBL';
    expect(nodoDePagina(ruta, 'Gestión de Clases y Horarios', nodos)?.id).toBe('gestion-clases');
    expect(nodoDePagina(ruta, 'Gestion de Tramites', nodos)?.id).toBe('gestion-tramites');
    expect(nodoDePagina(ruta, 'Cuenta Financiera', nodos)?.id).toBe('cuenta-financiera');
    expect(nodoDePagina(ruta, 'Otra cosa', nodos)).toBeUndefined();
  });

  it('no confunde páginas con nombres parecidos', () => {
    expect(nodoDePagina('/psc/CSPRD/EMPLOYEE/SA/c/SA_LEARNER_SERVICES_2.SSR_SSENRL_CART.GBL', '', nodos)?.id).toBe('carrito-inscripcion');
    expect(nodoDePagina('/psc/CSPRD/EMPLOYEE/SA/c/SA_LEARNER_SERVICES.SSR_SSENRL_CART.GBL', '', nodos)?.id).toBe('inscribir-asignatura');
  });

  const indice = construirIndice(objetivos);
  it.each([
    ['ver mis notas', 'mis-calificaciones'],
    ['necesito un certificado de estudio', 'peticion-tramite'],
    ['quiero pagar la matricula', 'recibo-pago'],
    ['inscribir materias', 'inscribir-asignatura'],
    ['actualizar mis datos', 'datos-personales-alumno'],
    ['cambiar mi numero de celular', 'telefonos'],
    ['evaluar a los profesores', 'centro-evaluacion'],
    ['becas de alimentacion', 'form-becas-alimentacion'],
    ['mi horario', 'horario-semanal'],
    ['cancelar una materia', 'cancelar-asignatura'],
    ['cuanto me falta para graduarme', 'progreso-academico'],
    ['ver mi carne', 'carne-digital'],
  ])('"%s" → %s', (frase, id) => {
    const r = buscar(frase, indice);
    expect(r.tipo === 'directo' ? r.nodo.id : r.tipo).toBe(id);
  });

  it('los temas de fuera del campus siguen fuera con el mapa real', () => {
    const conFuera = construirIndiceConFuera(objetivos);
    expect(temaFueraDelCampus('a que hora abre la cafeteria', conFuera)?.id).toBe('cafeteria');
    expect(temaFueraDelCampus('perdi mi carne', conFuera)?.id).toBe('carne');
    expect(temaFueraDelCampus('ver mi carne digital', conFuera)).toBeNull();
  });
});

describe('ir al menú principal', () => {
  const indice = construirIndice(objetivos);
  it('"menú principal" lleva a la página inicial, no a "fuera del campus"', () => {
    const conFuera = construirIndiceConFuera(objetivos);
    for (const f of ['llevame al menu principal', 'menú principal', 'volver al inicio', 'ir a la pagina principal']) {
      expect(temaFueraDelCampus(f, conFuera), f).toBeNull();
      const r = buscar(f, indice);
      expect(r.tipo === 'directo' ? r.nodo.id : r.tipo, f).toBe('inicio');
    }
    expect(temaFueraDelCampus('menu del restaurante', conFuera)?.id).toBe('cafeteria');
  });
});

describe('ir directo a una opción de Autoservicio', () => {
  it('arma la dirección con el sitio actual y el componente', async () => {
    const { urlDirecta } = await import('../src/graph/mapa');
    expect(urlDirecta('CC_PORTFOLIO.SS_CC_PERS_PHONE.GBL', '/psc/CSPRD/EMPLOYEE/SA/c/ETY_PARAM.ETY_CARNE.GBL', 'https://campus.u.edu.co')).toBe(
      'https://campus.u.edu.co/psp/CSPRD/EMPLOYEE/SA/c/CC_PORTFOLIO.SS_CC_PERS_PHONE.GBL',
    );
    expect(urlDirecta('X.GBL', '/psp/CSPRD/EMPLOYEE/SA/s/WEBLIB_PTPP_SC.HOMEPAGE.FieldFormula.IScript_AppHP', 'https://c')).toBe('https://c/psp/CSPRD/EMPLOYEE/SA/c/X.GBL');
    expect(urlDirecta('X.GBL', '/otra/cosa', 'https://c')).toBeNull();
  });

  it('todas las opciones de Autoservicio tienen página para abrirlas directo', () => {
    const bajo = (id: string): boolean => id === 'autoservicio' || (!!porId.get(id)?.padre && bajo(porId.get(id)!.padre!));
    const opciones = objetivos.filter((n) => n.id !== 'autoservicio' && bajo(n.id));
    expect(opciones.length).toBeGreaterThan(15);
    for (const n of opciones) expect(n.pagina, n.id).toMatch(/\.GBL$/);
  });
});
