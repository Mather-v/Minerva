/**
 * Widget de Minerva: botón redondo + panel con la caja de texto.
 * Vive en un Shadow DOM para que el CSS del campus no lo rompa.
 *
 * El widget NO decide nada: solo muestra cosas y avisa lo que hace el
 * estudiante (patrón "componente tonto"). La lógica está en content.ts.
 */

export interface Acciones {
  alPedir: (frase: string) => void;
  alElegir: (objetivoId: string) => void;
  alCancelar: () => void;
  alNoEraEsto: () => void;
  alExportar: () => void;
  alListar: () => void;
  alMicrofono: () => void;
  alSilenciar: (silencio: boolean) => void;
  alInstalarModelo: () => void;
  alGrabar: () => void;
  alAutoservicio: () => void;
}

export interface Opcion {
  id: string;
  label: string;
}

const ESTILOS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  .boton {
    position: fixed; right: 20px; bottom: 20px; z-index: 2147483647;
    width: 56px; height: 56px; border-radius: 50%; border: none;
    background: #5b4bdb; color: #fff; font-size: 22px; font-weight: 600;
    box-shadow: 0 4px 14px rgba(0,0,0,.25); cursor: pointer;
    display: grid; place-items: center; padding: 0;
  }
  .boton .cara { width: 46px; height: 46px; }
  .boton:focus-visible, button:focus-visible, input:focus-visible { outline: 3px solid #ffb000; outline-offset: 2px; }
  .panel {
    position: fixed; right: 20px; bottom: 88px; z-index: 2147483647;
    width: min(340px, calc(100vw - 40px)); padding: 16px; border-radius: 12px;
    background: #fff; color: #1d1d1f; font-size: 14px; line-height: 1.4;
    box-shadow: 0 8px 28px rgba(0,0,0,.2);
  }
  .panel[hidden] { display: none; }
  form { display: flex; gap: 8px; margin-top: 10px; }
  input { flex: 1; min-width: 0; padding: 8px 10px; border: 1px solid #c7c7cc; border-radius: 8px; font-size: 14px; }
  button.primario { padding: 8px 12px; border: none; border-radius: 8px; background: #5b4bdb; color: #fff; cursor: pointer; }
  .mensaje { margin-top: 12px; }
  .mensaje:empty { display: none; }
  .opciones { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; max-height: 40vh; overflow-y: auto; overscroll-behavior: contain; }
  .opciones button, .secundario {
    padding: 8px 10px; border: 1px solid #5b4bdb; border-radius: 8px; background: #fff;
    color: #5b4bdb; text-align: left; cursor: pointer; font-size: 14px;
  }
  .pie { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  .pie .secundario { font-size: 12px; padding: 6px 8px; }
  .ruta { color: #6e6e73; font-size: 13px; margin-top: 4px; }
  .nota { margin-top: 6px; }
  .pensando { color: #6e6e73; font-style: italic; }
  .cabecera { display: flex; align-items: flex-start; gap: 8px; }
  .cabecera strong { flex: 1; }
  .mute { border: none; background: none; font-size: 18px; cursor: pointer; padding: 2px 4px; }
  /* Botón de voz: un círculo con 3 anillos que crecen con el volumen de tu voz.
     Solo animamos transform y opacity, que son baratas incluso sin tarjeta gráfica. */
  .zona-voz { display: flex; flex-direction: column; align-items: center; margin-top: 14px; gap: 6px; }
  .mic { position: relative; width: 84px; height: 84px; --nivel: 0; }
  /* El botón para hablar ES la cara de Minerva. */
  .mic button {
    position: relative; z-index: 1; width: 84px; height: 84px; border-radius: 50%; border: none;
    background: none; padding: 0; cursor: pointer; transition: transform .15s;
  }
  .mic button:hover { transform: scale(1.05); }
  .mic button .cara { width: 84px; height: 84px; }
  .mic .onda {
    position: absolute; inset: 0; border-radius: 50%; border: 2px solid #5b4bdb;
    opacity: 0; transform: scale(1); transition: transform 90ms linear, opacity 90ms linear;
  }
  .mic.escuchando .onda { opacity: calc(.15 + var(--nivel) * .6); }
  .mic.escuchando .onda.o1 { transform: scale(calc(1.15 + var(--nivel) * .35)); }
  .mic.escuchando .onda.o2 { transform: scale(calc(1.3 + var(--nivel) * .7)); }
  .mic.escuchando .onda.o3 { transform: scale(calc(1.45 + var(--nivel) * 1.05)); }
  .ayuda-voz { color: #6e6e73; font-size: 12px; }
  @media (prefers-reduced-motion: reduce) { .mic .onda { transition: none; } }
  @media (max-width: 600px) {
    .panel { right: 0; left: 0; bottom: 0; width: 100%; border-radius: 16px 16px 0 0; padding-bottom: 88px; }
  }
`;

export function montarWidget(acciones: Acciones) {
  const anfitrion = document.createElement('div');
  anfitrion.id = 'minerva-raiz';
  const sombra = anfitrion.attachShadow({ mode: 'open' });
  sombra.innerHTML = `
    <style>${ESTILOS}</style>
    <div class="panel" role="dialog" aria-label="Minerva" hidden>
      <div class="cabecera">
        <strong>Hola, soy Minerva. ¿Qué necesitas hacer en el campus?</strong>
        <button class="mute" type="button" aria-pressed="false" aria-label="Silenciar a Minerva" title="Silenciar">🔊</button>
      </div>
      <div class="zona-voz">
        <div class="mic">
          <span class="onda o1"></span><span class="onda o2"></span><span class="onda o3"></span>
          <button type="button" class="avatar" aria-label="Hablarle a Minerva" title="Pulsa para hablarme"></button>
        </div>
        <span class="ayuda-voz">Pulsa mi cara y dime qué necesitas</span>
      </div>
      <form>
        <input type="text" placeholder="Ej.: certificado de estudio" aria-label="Escribe lo que necesitas" />
        <button class="primario" type="submit">Guiarme</button>
      </form>
      <div class="mensaje" aria-live="polite"></div>
      <div class="pie">
        <button class="secundario cancelar" type="button" hidden>Cancelar guía</button>
        <button class="secundario corregir" type="button" hidden>No era esto</button>
        <button class="secundario autoservicio" type="button" hidden>☰ Autoservicio</button>
        <button class="secundario exportar" type="button">Exportar mis frases</button>
        <button class="secundario listar" type="button">Listar opciones (modo explorar)</button>
        <button class="secundario grabar" type="button" aria-pressed="false">⏺ Grabar el campus (para el mapa)</button>
        <button class="secundario instalar" type="button" hidden>Instalar el modelo de lenguaje</button>
      </div>
    </div>
    <button class="boton" type="button" aria-label="Abrir Minerva"></button>`;

  const panel = sombra.querySelector<HTMLDivElement>('.panel')!;
  const entrada = sombra.querySelector<HTMLInputElement>('input')!;
  const mensaje = sombra.querySelector<HTMLDivElement>('.mensaje')!;
  const cancelar = sombra.querySelector<HTMLButtonElement>('.cancelar')!;
  const corregir = sombra.querySelector<HTMLButtonElement>('.corregir')!;
  const mic = sombra.querySelector<HTMLDivElement>('.mic')!;
  const ayudaVoz = sombra.querySelector<HTMLSpanElement>('.ayuda-voz')!;
  const mute = sombra.querySelector<HTMLButtonElement>('.mute')!;
  const instalar = sombra.querySelector<HTMLButtonElement>('.instalar')!;

  sombra.querySelector('.boton')!.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) entrada.focus();
  });
  sombra.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    if (entrada.value.trim()) acciones.alPedir(entrada.value);
  });
  cancelar.addEventListener('click', acciones.alCancelar);
  corregir.addEventListener('click', acciones.alNoEraEsto);
  sombra.querySelector('.exportar')!.addEventListener('click', acciones.alExportar);
  sombra.querySelector('.listar')!.addEventListener('click', acciones.alListar);
  mic.querySelector('button')!.addEventListener('click', acciones.alMicrofono);
  mute.addEventListener('click', () => acciones.alSilenciar(mute.getAttribute('aria-pressed') !== 'true'));
  instalar.addEventListener('click', acciones.alInstalarModelo);
  const grabar = sombra.querySelector<HTMLButtonElement>('.grabar')!;
  const autoservicio = sombra.querySelector<HTMLButtonElement>('.autoservicio')!;
  autoservicio.addEventListener('click', acciones.alAutoservicio);
  grabar.addEventListener('click', acciones.alGrabar);

  document.body.appendChild(anfitrion);

  // Funciones que content.ts usa para mostrar cosas. Usamos textContent
  // (nunca innerHTML con texto del usuario) para evitar inyección de código.
  return {
    /** El botón de grabar cambia a "Detener" mientras graba. */
    grabando(activo: boolean, pasos = 0) {
      grabar.setAttribute('aria-pressed', String(activo));
      grabar.textContent = activo ? `⏹ Detener y descargar (${pasos} pasos grabados)` : '⏺ Grabar el campus (para el mapa)';
    },
    abrir() {
      panel.hidden = false;
    },
    mostrarTexto(texto: string, detalle?: string) {
      mensaje.replaceChildren();
      const p = document.createElement('div');
      p.textContent = texto;
      mensaje.append(p);
      if (detalle) {
        const d = document.createElement('div');
        d.className = 'ruta';
        d.textContent = detalle;
        mensaje.append(d);
      }
    },
    mostrarOpciones(texto: string, opciones: Opcion[]) {
      this.mostrarTexto(texto);
      const lista = document.createElement('div');
      lista.className = 'opciones';
      for (const o of opciones) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = o.label;
        b.addEventListener('click', () => acciones.alElegir(o.id));
        lista.append(b);
      }
      mensaje.append(lista);
    },
    /** Una línea más bajo el mensaje (por ejemplo, la explicación del modelo). */
    agregarNota(texto: string) {
      const n = document.createElement('div');
      n.className = 'nota';
      n.textContent = texto;
      mensaje.append(n);
    },
    /** "Pensando…" mientras el modelo decide; el botón Cancelar sirve para detenerlo. */
    pensando(activo: boolean) {
      if (activo) {
        mensaje.replaceChildren();
        const p = document.createElement('div');
        p.className = 'pensando';
        p.textContent = 'Pensando…';
        mensaje.append(p);
        cancelar.textContent = 'Cancelar';
      } else {
        cancelar.textContent = 'Cancelar guía';
      }
      cancelar.hidden = !activo;
    },
    /** Botón para instalar el modelo cuando aún no está listo. */
    /** El botón "Autoservicio" solo aparece si el mapa tiene ese menú (campus real). */
    mostrarAutoservicio(visible: boolean) {
      autoservicio.hidden = !visible;
    },
    mostrarInstalarModelo(visible: boolean) {
      instalar.hidden = !visible;
    },
    /** Muestra u oculta "Cancelar guía" y, si Minerva adivinó sola, "No era esto". */
    guiando(activo: boolean, puedeCorregir = false) {
      cancelar.hidden = !activo;
      corregir.hidden = !(activo && puedeCorregir);
    },
    /** Pone el botón de voz en modo "escuchando" (las ondas se activan). */
    escuchando(activo: boolean, ayuda?: string) {
      mic.classList.toggle('escuchando', activo);
      ayudaVoz.textContent = ayuda ?? (activo ? 'Te escucho...' : 'Pulsa y di lo que necesitas');
      if (!activo) mic.style.setProperty('--nivel', '0');
    },
    /** Volumen del micrófono (0 a 1): mueve las ondas. */
    nivelMicrofono(nivel: number) {
      mic.style.setProperty('--nivel', nivel.toFixed(2));
    },
    /** Lo que Vosk va entendiendo mientras hablas. */
    textoParcial(texto: string) {
      entrada.value = texto;
    },
    silenciado(silencio: boolean) {
      mute.setAttribute('aria-pressed', String(silencio));
      mute.textContent = silencio ? '🔇' : '🔊';
      mute.setAttribute('aria-label', silencio ? 'Activar la voz de Minerva' : 'Silenciar a Minerva');
    },
    /** Contenedor donde se dibuja el avatar (bloque 8). */
    contenedorAvatar: sombra.querySelector<HTMLElement>('.avatar')!,
    /** El botón flotante que abre el panel: también muestra la cara de Minerva. */
    contenedorAvatarBoton: sombra.querySelector<HTMLElement>('.boton')!,
  };
}

export type Widget = ReturnType<typeof montarWidget>;
