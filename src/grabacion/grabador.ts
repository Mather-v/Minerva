/**
 * Modo grabación: mientras está activo, cada marco del campus anota qué página
 * abrió y qué botones o enlaces pulsó la estudiante. Con eso se arma el mapa real.
 *
 * Privacidad: solo se guardan el nombre técnico de la página (sin parámetros de
 * la URL) y el texto visible de lo que se pulsó. Nunca lo que se escribe en
 * formularios. Textos con correos o números largos se descartan.
 */
import { AVISO_SIN_PERMISO, componenteDeRuta, textoSeguro, type EventoGrabado } from './convertir';

export const CLAVE_GRABANDO = 'local:minerva:grabando';
// Cada marco guarda SUS eventos en su propia clave ("minerva:grab:<marco>"), así
// dos marcos nunca se pisan y no depende del service worker. Al exportar se juntan.
const PREFIJO = 'minerva:grab:';
const miClave = `${PREFIJO}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const misEventos: EventoGrabado[] = [];

const SELECTOR_CLICABLE = 'a, button, [role="link"], [role="button"], [role="menuitem"], [role="tab"], [onclick], input[type="button"], input[type="submit"]';

const marco = (): EventoGrabado['marco'] => (window === window.top ? 'principal' : 'iframe');

function enviar(evento: EventoGrabado) {
  misEventos.push(evento);
  browser.storage.local.set({ [miClave]: misEventos }).catch((error) => console.warn('[Minerva] no pude guardar un paso de la grabación', error));
}

/** Todos los eventos de todos los marcos, en orden. */
export async function leerGrabacion(): Promise<EventoGrabado[]> {
  const todo = await browser.storage.local.get(null);
  return Object.entries(todo)
    .filter(([k]) => k.startsWith(PREFIJO))
    .flatMap(([, v]) => v as EventoGrabado[])
    .sort((a, b) => a.momento - b.momento);
}

/** Borra la grabación anterior (al empezar una nueva). */
export async function borrarGrabacion() {
  const todo = await browser.storage.local.get(null);
  await browser.storage.local.remove(Object.keys(todo).filter((k) => k.startsWith(PREFIJO)));
  misEventos.length = 0;
}

/** Avisa cuántos pasos lleva la grabación cada vez que un marco guarda uno. */
export function alCambiarGrabacion(fn: (pasos: number) => void) {
  browser.storage.onChanged.addListener((cambios, area) => {
    if (area === 'local' && Object.keys(cambios).some((k) => k.startsWith(PREFIJO))) leerGrabacion().then((e) => fn(e.length));
  });
}

function alClic(e: MouseEvent) {
  const el = (e.target as Element | null)?.closest<HTMLElement>(SELECTOR_CLICABLE);
  if (!el || el.closest('#minerva-raiz')) return;
  const bruto = el instanceof HTMLInputElement ? el.value : el.innerText || el.getAttribute('aria-label') || el.title || '';
  const texto = textoSeguro(bruto);
  if (!texto) return;
  enviar({ tipo: 'clic', momento: Date.now(), componente: componenteDeRuta(location.pathname), marco: marco(), texto });
}

/** Textos de las opciones clicables visibles de este marco (como "Listar opciones"). */
function opcionesVisibles(): string[] {
  const textos = [...document.querySelectorAll<HTMLElement>(SELECTOR_CLICABLE)]
    .filter((el) => el.offsetParent !== null && !el.closest('#minerva-raiz'))
    .map((el) => textoSeguro(el instanceof HTMLInputElement ? el.value : el.innerText || el.getAttribute('aria-label') || ''))
    .filter((t): t is string => !!t);
  return [...new Set(textos)].slice(0, 80);
}

/** Opciones grises o bloqueadas (PeopleSoft usa aria-disabled o clases "disabled"). */
// Solo botones y enlaces: un CAMPO desactivado muestra datos de la persona (teléfono, documento...).
const SELECTOR_DESACTIVADA = ['[aria-disabled="true"]', ':disabled', '.disabled', '.PSDISABLED', '.ps-disabled']
  .flatMap((d) => ['a', 'button', '[role="button"]', '[role="link"]', '[role="menuitem"]', '[role="tab"]', 'input[type="button"]', 'input[type="submit"]'].map((c) => `${c}${d}`))
  .join(', ');

function opcionesDesactivadas(): string[] {
  const textos = [...document.querySelectorAll<HTMLElement>(SELECTOR_DESACTIVADA)]
    .filter((el) => el.offsetParent !== null && !el.closest('#minerva-raiz'))
    .map((el) => textoSeguro(el instanceof HTMLInputElement ? el.value : el.innerText || el.getAttribute('aria-label') || ''))
    .filter((t): t is string => !!t);
  return [...new Set(textos)].slice(0, 40);
}

/** ¿La página muestra el aviso de "no está autorizado"? (se lee solo para esto; no se guarda) */
const paginaSinPermiso = () => AVISO_SIN_PERMISO.test(`${document.title}\n${document.body?.innerText.slice(0, 3000) ?? ''}`);

let activo = false;

function activar(si: boolean) {
  if (si === activo) return;
  activo = si;
  if (si) {
    misEventos.length = 0; // grabación nueva: este marco empieza de cero
    document.addEventListener('click', alClic, { capture: true });
    enviar({
      tipo: 'pagina',
      momento: Date.now(),
      componente: componenteDeRuta(location.pathname),
      marco: marco(),
      titulo: textoSeguro(document.title) ?? undefined,
      opciones: opcionesVisibles(),
      desactivadas: opcionesDesactivadas(),
      sinPermiso: paginaSinPermiso(),
    });
  } else {
    document.removeEventListener('click', alClic, { capture: true });
  }
}

/** Se llama en cada marco al cargar: graba si el modo está encendido. */
export function iniciarGrabador() {
  storage.getItem<boolean>(CLAVE_GRABANDO).then((g) => activar(!!g));
  storage.watch<boolean>(CLAVE_GRABANDO, (g) => activar(!!g));
}

/** Descarga la grabación como archivo JSON (para enviarla y armar el mapa). */
export async function exportarGrabacion() {
  const eventos = await leerGrabacion();
  if (!eventos.length) return 0;
  const blob = new Blob([JSON.stringify({ version: 1, eventos }, null, 2)], { type: 'application/json' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(blob);
  enlace.download = 'minerva-grabacion.json';
  enlace.click();
  URL.revokeObjectURL(enlace.href);
  return eventos.length;
}
