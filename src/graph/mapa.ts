/**
 * El mapa del campus como grafo (en realidad un árbol: cada opción tiene un padre).
 *
 * Responde dos preguntas, sin IA:
 *  - ¿En qué nodo estoy?        → nodoDePagina(ruta de la URL, título de la página)
 *  - ¿Qué debo pulsar ahora?    → siguientePaso(objetivo, nodo actual)
 */
import real from '../../data/campus.json';
import maqueta from '../../data/maqueta.json';

/**
 * Dos mapas: el del campus real y el de la maqueta (npm run campus, en localhost).
 * Las pruebas automáticas (sin navegador) usan el de la maqueta.
 */
export const esMaqueta = () => typeof location === 'undefined' || ['localhost', '127.0.0.1'].includes(location.hostname);
const datos = esMaqueta() ? maqueta : real;

export type Estado = 'disponible' | 'sin_permiso' | 'no_implementado';

export interface Nodo {
  id: string;
  label: string;
  padre: string | null;
  pagina: string | null; // componente PeopleSoft al que lleva (ej. "SA_TRAMITES.GBL")
  /** Si varias opciones comparten la misma página técnica, el título de la pestaña las distingue. */
  titulo?: string;
  es_objetivo?: boolean;
  estado?: Estado;
  sinonimos?: string[];
  descripcion?: string;
  contacto?: { area: string; correo: string };
  localizador?: { texto: string };
}

export const NODOS = datos.nodos as Nodo[];
const POR_ID = new Map(NODOS.map((n) => [n.id, n]));

export const nodo = (id: string) => POR_ID.get(id);
export const objetivos = () => NODOS.filter((n) => n.es_objetivo);

/** Texto visible que hay que buscar en la página para pulsar este nodo. */
export const textoVisible = (n: Nodo) => n.localizador?.texto ?? n.label;

const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/**
 * Identifica el nodo actual a partir de la URL de ESTE marco y, si hace falta,
 * de su título. En el campus real los recuadros de inicio ("Gestión de Trámites",
 * "Gestión de Clases"...) usan la MISMA página técnica, y solo cambia el título.
 */
export function nodoDePagina(ruta: string, titulo = '', nodos: Nodo[] = NODOS): Nodo | undefined {
  const candidatos = nodos.filter((n) => n.pagina && (ruta === n.pagina || ruta.endsWith(`/${n.pagina}`)));
  if (candidatos.length <= 1) return candidatos[0];
  const t = sinTildes(titulo);
  return candidatos.find((n) => n.titulo && t.startsWith(sinTildes(n.titulo)));
}

/** Cadena desde la raíz hasta el nodo: [inicio, gestion-tramites, certificados, ...]. */
function cadena(id: string): Nodo[] {
  const resultado: Nodo[] = [];
  let actual = nodo(id);
  while (actual) {
    resultado.unshift(actual);
    actual = actual.padre ? nodo(actual.padre) : undefined;
  }
  return resultado;
}

/** Id del menú grande de Autoservicio en el mapa real (no existe en la maqueta). */
export const AUTOSERVICIO = 'autoservicio';

/** ¿El objetivo está dentro del menú de Autoservicio? */
export const enAutoservicio = (id: string) => cadena(id).some((n) => n.id === AUTOSERVICIO) && id !== AUTOSERVICIO;

/** Opciones finales de Autoservicio, en el orden del menú. */
export const opcionesDeAutoservicio = () => NODOS.filter((n) => n.es_objetivo && n.pagina && enAutoservicio(n.id));

/**
 * Dirección para abrir una página del campus DIRECTAMENTE, sin recorrer menús.
 * PeopleSoft abre cualquier componente con /psp/<sitio>/<portal>/<nodo>/c/<COMPONENTE>,
 * así que se toma ese comienzo de la dirección actual y se le pega el componente.
 */
export function urlDirecta(pagina: string, ruta: string, origen: string): string | null {
  const m = /^\/ps[pc]\/([^/]+)\/([^/]+)\/([^/]+)\//.exec(ruta);
  if (!m || !/\.GBL$/.test(pagina)) return null;
  return `${origen}/psp/${m[1]}/${m[2]}/${m[3]}/c/${pagina}`;
}

/** Las opciones que hay que pulsar para llegar al objetivo (sin la página inicial). */
export const rutaDe = (objetivoId: string) => cadena(objetivoId).slice(1);

export type Paso =
  | { tipo: 'clic'; texto: string; nodo: Nodo }
  | { tipo: 'volver-inicio'; texto: string }
  | { tipo: 'llegaste' };

/**
 * Calcula el siguiente clic. Como el mapa es un árbol, la ruta es la cadena
 * de padres del objetivo; si estamos en otra rama, primero volvemos a Inicio
 * (como un GPS que recalcula).
 */
export function siguientePaso(objetivoId: string, actual: Nodo | undefined): Paso {
  if (actual?.id === objetivoId) return { tipo: 'llegaste' };
  const ruta = cadena(objetivoId);
  const posicion = actual ? ruta.findIndex((n) => n.id === actual.id) : -1;
  // Fuera de la ruta (otra rama o página desconocida): primero volver a Inicio.
  const siguiente = posicion === -1 ? undefined : ruta[posicion + 1];
  if (!siguiente) return { tipo: 'volver-inicio', texto: datos.volverAlInicio.texto };
  return { tipo: 'clic', texto: textoVisible(siguiente), nodo: siguiente };
}

/** Lista de nombres de la ruta completa, para mostrarla al estudiante. */
export const nombresDeRuta = (objetivoId: string) => cadena(objetivoId).slice(1).map((n) => n.label);
