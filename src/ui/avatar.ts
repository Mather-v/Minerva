/**
 * Avatar de Minerva: una cabeza de robot de metal azul oscuro, con la frente
 * amplia y un mentón marcado, y dos ojos alargados que brillan dentro de
 * cuencas aún más oscuras con aro morado (el mismo morado del botón de Minerva).
 * No tiene boca: TODAS las expresiones salen de los ojos (párpados, forma y brillo).
 *
 * Estados:
 *  - reposo:     parpadea de vez en cuando.
 *  - escuchando: ojos muy abiertos y más brillantes.
 *  - pensando:   párpados a media altura, mirada hacia arriba y brillo que late.
 *  - hablando:   el brillo de los ojos sube y baja con el volumen de la voz.
 *  - feliz:      ojos en forma de arco (sonrisa con los ojos), al llegar.
 *  - triste:     párpados caídos hacia afuera, cuando algo no se puede.
 *
 * En todos los estados la mirada sigue al puntero del mouse, y la cabeza la
 * acompaña con un movimiento sutil.
 *
 * Solo se animan transform y opacity: es barato incluso sin tarjeta gráfica.
 */
export type EstadoAvatar = 'reposo' | 'escuchando' | 'pensando' | 'hablando' | 'feliz' | 'triste';

const CABEZA =
  'M 24.0 1.0 C 36.4 1.0 44.2 11.0 44.2 22.0 C 44.2 29.0 41.9 33.6 38.3 37.6 C 34.6 41.7 29.5 46.5 25.3 47.7 C 24.5 47.9 23.5 47.9 22.7 47.7 C 18.5 46.5 13.4 41.7 9.7 37.6 C 6.1 33.6 3.8 29.0 3.8 22.0 C 3.8 11.0 11.6 1.0 24.0 1.0 Z';
const CY = 26.5; // altura de los ojos
const RX = 4.6; // ojos alargados: más altos que anchos
const RY = 6.6;
const INCLINACION = 10; // grados: la parte de arriba de cada ojo se abre hacia afuera

const OJO = (x: number, lado: 'izq' | 'der') => /* html */ `
  <g style="transform: rotate(${lado === 'izq' ? -INCLINACION : INCLINACION}deg); transform-origin: center">
    <ellipse class="cuenca" cx="${x}" cy="${CY}" rx="${RX + 2}" ry="${RY + 2}" fill="url(#minerva-cuenca)"/>
    <g class="ojo ${lado}" clip-path="url(#minerva-recorte-${lado})">
      <ellipse cx="${x}" cy="${CY}" rx="${RX}" ry="${RY}" fill="#03061a"/>
      <g class="mirada">
        <ellipse class="iris" cx="${x}" cy="${CY}" rx="3.5" ry="5.3" fill="url(#minerva-brillo)"/>
        <ellipse class="destello" cx="${x - 1.2}" cy="${CY - 2.4}" rx="1" ry="1.4" fill="#fff"/>
      </g>
      <rect class="parpado" x="${x - RX - 1}" y="${CY - RY}" width="${2 * RX + 2}" height="${2 * RY + 0.4}" fill="#0b1236"/>
    </g>
    <ellipse class="aro" cx="${x}" cy="${CY}" rx="${RX + 0.5}" ry="${RY + 0.5}" fill="none" stroke="url(#minerva-aro)" stroke-width="1"/>
    <path class="sonrisa" d="M${x - 3.8} ${CY + 1.8} Q${x} ${CY - 4.6} ${x + 3.8} ${CY + 1.8}" fill="none" stroke="#bff4ff" stroke-width="2.2" stroke-linecap="round"/>
  </g>`;

const SVG = /* html */ `
<style>
  .cara { width: 48px; height: 48px; display: block; overflow: visible; --abre: 0; }
  .cara * { transform-box: fill-box; }
  .ojo .iris { transform-origin: center; transition: transform .2s, opacity .2s; opacity: calc(.85 + var(--abre) * .15);
               transform: scale(calc(1 + var(--abre) * .18)); }
  /* La mirada sigue al puntero (--mx y --my los pone montarAvatar). */
  .mirada { transform: translate(var(--mx, 0px), var(--my, 0px)); transition: transform .12s ease-out; }
  .ojo .parpado { transform-origin: 50% 0%; transform: translateY(-14px); transition: transform .18s ease-out; }
  /* La cabeza acompaña a la mirada: se corre y se ladea apenas (--gx y --gy van de -1 a 1). */
  .cuerpo { transform-origin: 50% 70%;
            transform: translate(calc(var(--gx, 0) * 1.2px), calc(var(--gy, 0) * 0.9px)) rotate(calc(var(--gx, 0) * 4deg));
            transition: transform .35s ease-out; }
  .sonrisa { opacity: 0; transition: opacity .15s; }
  .reposo .parpado { animation: parpadeo 5s infinite; }
  .escuchando .iris { transform: scale(1.18); }
  .escuchando .aro { stroke-width: 1.9; }
  .pensando .parpado { transform: translateY(-9.5px); }
  .pensando .iris, .pensando .destello { transform: translate(1px, -1.6px); animation: late 1.2s ease-in-out infinite; }
  .triste .izq .parpado { transform-origin: 50% 100%; transform: translateY(-8.5px) rotate(-20deg) scaleX(1.6); }
  .triste .der .parpado { transform-origin: 50% 100%; transform: translateY(-8.5px) rotate(20deg) scaleX(1.6); }
  .triste .iris { opacity: .65; }
  .triste .destello { opacity: 0; }
  .feliz .ojo { opacity: 0; }
  .feliz .sonrisa { opacity: 1; }
  @keyframes parpadeo { 0%, 93%, 100% { transform: translateY(-14px); } 96% { transform: translateY(0); } }
  @keyframes late { 50% { opacity: .55; } }
  @media (prefers-reduced-motion: reduce) {
    .reposo .parpado, .pensando .iris, .pensando .destello { animation: none; }
    .cuerpo { transform: none; }
  }
</style>
<svg class="cara reposo" viewBox="0 0 48 48" role="img" aria-label="Minerva">
  <defs>
    <radialGradient id="minerva-casco" cx="35%" cy="25%" r="85%">
      <stop offset="0" stop-color="#3a5296"/><stop offset=".45" stop-color="#1c2a63"/><stop offset=".85" stop-color="#0e1640"/>
      <stop offset="1" stop-color="#080d2b"/>
    </radialGradient>
    <linearGradient id="minerva-sombra-menton" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".62" stop-color="#02040f" stop-opacity="0"/><stop offset="1" stop-color="#02040f" stop-opacity=".55"/>
    </linearGradient>
    <radialGradient id="minerva-cuenca">
      <stop offset=".72" stop-color="#03061a"/><stop offset=".9" stop-color="#0b1236"/><stop offset="1" stop-color="#050920"/>
    </radialGradient>
    <radialGradient id="minerva-brillo">
      <stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#d4f6ff"/><stop offset="1" stop-color="#5ccfff"/>
    </radialGradient>
    <linearGradient id="minerva-aro" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7a6cf0"/><stop offset="1" stop-color="#5b4bdb"/>
    </linearGradient>
    <clipPath id="minerva-recorte-izq"><ellipse cx="15" cy="${CY}" rx="${RX}" ry="${RY}"/></clipPath>
    <clipPath id="minerva-recorte-der"><ellipse cx="33" cy="${CY}" rx="${RX}" ry="${RY}"/></clipPath>
  </defs>
  <g class="cuerpo">

  <!-- Cabeza: frente amplia y redonda que se estrecha en una barbilla suave -->
  <path d="${CABEZA}" fill="url(#minerva-casco)"/>
  <!-- Brillo metálico en la parte alta y borde -->
  <path d="M 12.0 10.0 C 16.6 4.9 25.8 3.8 32.3 7.2" fill="none" stroke="#9fb6ff" stroke-width="1.2" stroke-linecap="round" opacity=".45"/>
  <path d="${CABEZA}" fill="url(#minerva-sombra-menton)"/>
  <path d="${CABEZA}" fill="none" stroke="#0e1530" stroke-width=".8" opacity=".6"/>

  ${OJO(15, 'izq')}
  ${OJO(33, 'der')}
  </g>
</svg>`;

/**
 * Dibuja el avatar en el contenedor. prefijo: nombre para los ids internos del
 * SVG; cada avatar de la misma página necesita el suyo (si no, uno oculto le
 * "roba" los degradados al otro).
 */
export function montarAvatar(contenedor: HTMLElement, prefijo = 'minerva') {
  contenedor.innerHTML = SVG.replaceAll('minerva-', `${prefijo}-`);
  const svg = contenedor.querySelector('svg')!;
  let regreso: ReturnType<typeof setTimeout> | undefined;

  const poner = (e: EstadoAvatar) => {
    svg.setAttribute('class', `cara ${e}`);
    if (e !== 'hablando') svg.style.setProperty('--abre', '0');
  };

  // La mirada sigue al puntero: como mucho 1,6 unidades, para no salirse del ojo.
  const MAX = 1.6;
  let pendiente = false;
  let ultimo = { x: 0, y: 0 };
  const mirar = () => {
    pendiente = false;
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const dx = ultimo.x - (r.left + r.width / 2);
    const dy = ultimo.y - (r.top + r.height * 0.58);
    const d = Math.hypot(dx, dy) || 1;
    const fuerza = Math.min(1, d / 220); // cerca de la cara mira menos lejos
    svg.style.setProperty('--mx', `${((dx / d) * MAX * fuerza).toFixed(2)}px`);
    svg.style.setProperty('--my', `${((dy / d) * MAX * fuerza).toFixed(2)}px`);
    // La cabeza sigue el mismo rumbo, más despacio (ver .cuerpo en el CSS).
    svg.style.setProperty('--gx', ((dx / d) * fuerza).toFixed(3));
    svg.style.setProperty('--gy', ((dy / d) * fuerza).toFixed(3));
  };
  // passive y un cálculo por cuadro: no frena la página del campus.
  document.addEventListener(
    'pointermove',
    (e) => {
      ultimo = { x: e.clientX, y: e.clientY };
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(mirar);
      }
    },
    { passive: true },
  );

  let emocionando = false; // feliz o triste: no la tapa "hablando" ni "reposo" mientras dura

  return {
    estado(e: EstadoAvatar) {
      const esEmocion = e === 'feliz' || e === 'triste';
      if (emocionando && (e === 'hablando' || e === 'reposo')) return;
      clearTimeout(regreso);
      emocionando = esEmocion;
      poner(e);
      // Las emociones duran un momento y luego vuelve a la calma.
      if (esEmocion)
        regreso = setTimeout(() => {
          emocionando = false;
          poner('reposo');
        }, 3000);
    },
    /** nivel de 0 a 1 mientras habla: el brillo de los ojos sigue a la voz (no tiene boca). */
    boca(nivel: number) {
      svg.style.setProperty('--abre', String(Math.min(1, nivel)));
    },
  };
}
