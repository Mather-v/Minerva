/**
 * Convierte una GRABACIÓN del campus real en un borrador del mapa (campus.json).
 *
 * La grabación es la lista de cosas que pasaron mientras la estudiante navegaba:
 *  - { tipo: 'pagina' }: se abrió una página (componente PeopleSoft de la URL).
 *  - { tipo: 'clic' }:   se pulsó un botón o enlace (su texto visible).
 * Un clic seguido de una página NUEVA es una arista del grafo:
 *   página de origen --(texto del clic)--> página de destino.
 *
 * Sin imports a propósito: así también lo usa scripts/grabacion-a-mapa.mjs con Node.
 */

export interface EventoGrabado {
  tipo: 'pagina' | 'clic';
  momento: number;
  componente: string; // último trozo de la ruta, ej. "SA_LEARNER_SERVICES.SSS_STUDENT_CENTER.GBL"
  marco: 'principal' | 'iframe';
  texto?: string; // clic: texto visible del elemento
  titulo?: string; // página: título de la pestaña o del iframe
  opciones?: string[]; // página: textos de los botones y enlaces visibles (para sinónimos y pasos sin clic)
  desactivadas?: string[]; // página: opciones grises o bloqueadas (texto tal cual se ve)
  sinPermiso?: boolean; // página: PeopleSoft mostró su aviso de "no está autorizado"
}

export type EstadoBorrador = 'disponible' | 'sin_permiso' | 'no_implementado';

export interface NodoBorrador {
  id: string;
  label: string;
  padre: string | null;
  pagina: string | null;
  es_objetivo?: boolean;
  estado?: EstadoBorrador;
  sinonimos: string[];
  descripcion: string;
  /** Opciones visibles en esa página (solo informativo; se borra al pasar al mapa final). */
  opcionesVistas?: string[];
}

export interface Borrador {
  volverAlInicio: { texto: string };
  nodos: NodoBorrador[];
  avisos: string[];
}

/** Tiempo máximo entre un clic y la página que abre (PeopleSoft puede ser lento). */
const ESPERA_MAXIMA = 20_000;

/** Último trozo de la ruta de una URL: ".../c/MENU.COMPONENTE.GBL" → "MENU.COMPONENTE.GBL". */
export const componenteDeRuta = (ruta: string) => ruta.split('/').filter(Boolean).pop() ?? '';

/** Avisos con que PeopleSoft dice que la cuenta no puede abrir una página (español e inglés). */
export const AVISO_SIN_PERMISO =
  /no (est[aá]|tiene)\s+autorizad|no tiene autorizaci[oó]n|not authorized|no tiene (permiso|acceso) para|acceso denegado|access denied/i;

/** "Paz y salvo (sin permiso)" → { label: "Paz y salvo", estado: "sin_permiso" }. */
export function opcionDesactivada(texto: string): { label: string; estado: EstadoBorrador } {
  const m = /\s*\(([^)]*)\)\s*$/.exec(texto);
  const label = m ? texto.slice(0, m.index).trim() : texto;
  const pista = m?.[1] ?? '';
  return { label, estado: /permiso|autoriza/i.test(pista) ? 'sin_permiso' : 'no_implementado' };
}

/** Quita lo que pueda ser personal de un texto visible (correos, documentos, códigos). */
export function textoSeguro(texto: string): string | null {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (!t || t.length > 50) return null; // los nombres de menú son cortos; lo largo suele ser una fila de datos
  if (/@/.test(t)) return null; // correos
  if ((t.match(/\d/g) ?? []).length > 3 || /\d[/-]\d/.test(t)) return null; // documentos, teléfonos, fechas, notas
  const palabras = t.split(' ').filter((p) => /\p{L}{2,}/u.test(p));
  if (palabras.length >= 2 && t === t.toUpperCase() && /\p{Lu}/u.test(t)) return null; // NOMBRES EN MAYÚSCULAS (personas, materias)
  return t;
}

const aId = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'pagina';

export function convertir(eventos: EventoGrabado[]): Borrador {
  const ordenados = [...eventos].sort((a, b) => a.momento - b.momento);
  const nodos = new Map<string, NodoBorrador>(); // por componente
  const ids = new Set<string>();
  const avisos: string[] = [];
  const clicsSinPagina = new Map<string, Set<string>>(); // componente → textos

  const nuevoId = (base: string) => {
    let id = aId(base);
    for (let i = 2; ids.has(id); i++) id = `${aId(base)}-${i}`;
    ids.add(id);
    return id;
  };

  // Páginas con aviso de "no autorizado" y opciones grises, por componente.
  const sinPermiso = new Set<string>();
  const desactivadas = new Map<string, Set<string>>();
  const anotarPagina = (n: NodoBorrador, e: EventoGrabado) => {
    if (e.sinPermiso) sinPermiso.add(n.pagina!);
    if (e.desactivadas?.length) {
      if (!desactivadas.has(n.pagina!)) desactivadas.set(n.pagina!, new Set());
      for (const t of e.desactivadas) desactivadas.get(n.pagina!)!.add(t);
    }
  };

  let actual: string | null = null; // componente donde está la estudiante
  let ultimoClic: { evento: EventoGrabado; usado: boolean } | null = null;

  const cerrarClic = () => {
    if (ultimoClic && !ultimoClic.usado && ultimoClic.evento.texto) {
      const c = ultimoClic.evento.componente;
      if (!clicsSinPagina.has(c)) clicsSinPagina.set(c, new Set());
      clicsSinPagina.get(c)!.add(ultimoClic.evento.texto);
    }
    ultimoClic = null;
  };

  for (const e of ordenados) {
    if (e.tipo === 'clic') {
      cerrarClic();
      ultimoClic = { evento: e, usado: false };
      continue;
    }
    // Página: el marco principal (/psp/) y el iframe (/psc/) suelen avisar la misma.
    if (e.componente === actual) {
      const n = nodos.get(e.componente);
      if (n) anotarPagina(n, e);
      if (n && e.opciones?.length) n.opcionesVistas = [...new Set([...(n.opcionesVistas ?? []), ...e.opciones])];
      continue;
    }
    const anterior = actual;
    actual = e.componente;
    if (nodos.has(e.componente)) {
      if (ultimoClic) ultimoClic.usado = true;
      anotarPagina(nodos.get(e.componente)!, e);
      continue;
    }
    if (!nodos.size) {
      // La primera página grabada es la raíz (Inicio).
      nodos.set(e.componente, {
        id: nuevoId('inicio'),
        label: e.titulo || 'Inicio',
        padre: null,
        pagina: e.componente,
        sinonimos: [],
        descripcion: '',
        ...(e.opciones?.length ? { opcionesVistas: e.opciones } : {}),
      });
      anotarPagina(nodos.get(e.componente)!, e);
      continue;
    }
    const clic = ultimoClic && e.momento - ultimoClic.evento.momento <= ESPERA_MAXIMA ? ultimoClic : null;
    const origen = clic ? nodos.get(clic.evento.componente) : anterior ? nodos.get(anterior) : undefined;
    if (clic) clic.usado = true;
    const label = clic?.evento.texto || e.titulo || e.componente;
    if (!clic) avisos.push(`Llegué a "${label}" (${e.componente}) sin ver el clic que la abrió: revisa su padre.`);
    nodos.set(e.componente, {
      id: nuevoId(label),
      label,
      padre: origen?.id ?? null,
      pagina: e.componente,
      sinonimos: [],
      descripcion: '',
      ...(e.opciones?.length ? { opcionesVistas: e.opciones } : {}),
    });
    anotarPagina(nodos.get(e.componente)!, e);
  }
  cerrarClic();

  // Páginas que dijeron "no está autorizado": quedan sin permiso.
  for (const c of sinPermiso) {
    const n = nodos.get(c)!;
    n.estado = 'sin_permiso';
    avisos.push(`"${n.label}" mostró el aviso de "no autorizado": queda como sin permiso.`);
  }
  // Opciones grises: se agregan como objetivos sin página, para que Minerva avise en vez de guiar.
  const todos = [...nodos.values()];
  for (const [c, textos] of desactivadas) {
    const padre = nodos.get(c)!;
    for (const t of textos) {
      const { label, estado } = opcionDesactivada(t);
      if (todos.some((n) => n.label.toLowerCase() === label.toLowerCase())) continue;
      const n: NodoBorrador = { id: nuevoId(label), label, padre: padre.id, pagina: null, estado, sinonimos: [], descripcion: '' };
      todos.push(n);
      nodos.set(`desactivada:${n.id}`, n);
      avisos.push(
        `"${label}" (en "${padre.label}") está gris o bloqueada: queda como ${estado === 'sin_permiso' ? 'sin permiso' : 'no disponible'}. Confirma cuál de las dos es.`,
      );
    }
  }

  // Hojas del árbol = objetivos (lo que un estudiante pediría).
  const conHijos = new Set([...nodos.values()].map((n) => n.padre).filter(Boolean));
  for (const n of nodos.values()) if (n.padre && !conHijos.has(n.id)) n.es_objetivo = true;
  for (const n of nodos.values()) n.estado ??= 'disponible';

  for (const [c, textos] of clicsSinPagina) {
    const n = nodos.get(c);
    avisos.push(`En "${n?.label ?? c}" pulsaste sin cambiar de página: ${[...textos].map((t) => `"${t}"`).join(', ')} (menús o pestañas internas).`);
  }

  const raiz = [...nodos.values()].find((n) => n.padre === null);
  return { volverAlInicio: { texto: raiz?.label ?? 'Inicio' }, nodos: [...nodos.values()], avisos };
}
