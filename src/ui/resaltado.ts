/**
 * Resaltado del siguiente paso.
 *
 * No tocamos el elemento del campus (cambiarle el estilo podría romper su
 * diseño). Dibujamos un marco flotante ENCIMA, en la misma posición, dentro
 * de un Shadow DOM para que el CSS del campus no lo afecte.
 */

let marco: HTMLDivElement | null = null;
let objetivo: HTMLElement | null = null;
let pendiente = false;

function crearMarco(): HTMLDivElement {
  const anfitrion = document.createElement('div');
  anfitrion.id = 'minerva-resaltado';
  const sombra = anfitrion.attachShadow({ mode: 'open' });
  sombra.innerHTML = `
    <style>
      .marco {
        position: fixed; z-index: 2147483646; pointer-events: none; /* no bloquea el clic */
        border: 3px solid #ffb000; border-radius: 8px;
        box-shadow: 0 0 0 4px rgba(255, 176, 0, .35);
        animation: pulso 1.4s ease-in-out infinite;
      }
      @keyframes pulso { 30% { box-shadow: 0 0 0 9px rgba(255, 176, 0, .12); } }
      @media (prefers-reduced-motion: reduce) { .marco { animation: none; } }
    </style>
    <div class="marco" role="presentation"></div>`;
  document.documentElement.appendChild(anfitrion);
  return sombra.querySelector('.marco')!;
}

/** Recoloca el marco sobre el elemento. Se agrupa en un cuadro de animación. */
function recolocar() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => {
    pendiente = false;
    if (!marco || !objetivo) return;
    const r = objetivo.getBoundingClientRect();
    const margen = 4;
    Object.assign(marco.style, {
      top: `${r.top - margen}px`,
      left: `${r.left - margen}px`,
      width: `${r.width + margen * 2}px`,
      height: `${r.height + margen * 2}px`,
    });
  });
}

export function resaltar(elemento: HTMLElement) {
  quitarResaltado();
  objetivo = elemento;
  marco = crearMarco();
  elemento.scrollIntoView({ block: 'center', behavior: 'smooth' });
  recolocar();
  // passive: true le dice al navegador que no vamos a bloquear el scroll.
  window.addEventListener('scroll', recolocar, { passive: true, capture: true });
  window.addEventListener('resize', recolocar, { passive: true });
}

export function quitarResaltado() {
  document.getElementById('minerva-resaltado')?.remove();
  window.removeEventListener('scroll', recolocar, { capture: true });
  window.removeEventListener('resize', recolocar);
  marco = null;
  objetivo = null;
}

const SELECTOR_CLICABLE = 'a, button, [role="link"], [role="button"], [onclick], [tabindex]';
const limpiar = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** Opciones grises o bloqueadas: PeopleSoft usa aria-disabled, disabled o clases "disabled". */
const SELECTOR_DESACTIVADA = '[aria-disabled="true"], :disabled, .disabled, .PSDISABLED, .ps-disabled';

/** ¿El elemento (o el recuadro que lo contiene) está desactivado ahora mismo en la página? */
export const estaDesactivado = (el: HTMLElement) => el.matches(SELECTOR_DESACTIVADA) || !!el.closest('[aria-disabled="true"]');

/** Texto sin la nota entre paréntesis que algunos campus agregan: "Paz y salvo (sin permiso)" → "paz y salvo". */
const sinNota = (t: string) => limpiar(t).replace(/\s*\([^)]*\)$/, '');

/**
 * Busca en ESTE marco el elemento clicable visible cuyo texto coincide.
 * Primero coincidencia exacta; si no, uno que empiece por ese texto.
 */
export function buscarElemento(texto: string): HTMLElement | null {
  const buscado = limpiar(texto);
  const candidatos = [...document.querySelectorAll<HTMLElement>(SELECTOR_CLICABLE)].filter(
    (el) => el.offsetParent !== null && !el.closest('#minerva-raiz'),
  );
  const encontrado =
    candidatos.find((el) => limpiar(el.innerText) === buscado) ?? candidatos.find((el) => limpiar(el.innerText).startsWith(buscado));
  if (encontrado) return encontrado;
  // También puede estar visible pero desactivado (un recuadro gris que ya no es clicable).
  return (
    [...document.querySelectorAll<HTMLElement>(SELECTOR_DESACTIVADA)]
      .filter((el) => el.offsetParent !== null && !el.closest('#minerva-raiz'))
      .find((el) => sinNota(el.innerText) === buscado) ?? null
  );
}

/**
 * Como PeopleSoft carga partes de la página tarde, si el elemento no está
 * aún, observamos los cambios del DOM durante unos segundos.
 */
export function esperarElemento(texto: string | string[], alEncontrar: (el: HTMLElement, texto: string) => void, msMax = 8000) {
  // Con varios textos, gana el primero de la lista que aparezca.
  const textos = Array.isArray(texto) ? texto : [texto];
  const buscarAlguno = (): [HTMLElement, string] | null => {
    for (const t of textos) {
      const el = buscarElemento(t);
      if (el) return [el, t];
    }
    return null;
  };
  const ya = buscarAlguno();
  if (ya) return alEncontrar(...ya), () => {};
  const observador = new MutationObserver(() => {
    const el = buscarAlguno();
    if (el) {
      detener();
      alEncontrar(...el);
    }
  });
  const temporizador = setTimeout(() => detener(), msMax);
  const detener = () => {
    observador.disconnect();
    clearTimeout(temporizador);
  };
  observador.observe(document.body, { childList: true, subtree: true });
  return detener;
}
