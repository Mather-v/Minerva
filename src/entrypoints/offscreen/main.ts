/**
 * Voz y modelo de lenguaje de Minerva, 100 % locales y open source. Corren en
 * un "offscreen document": una página invisible de la extensión que solo
 * existe mientras se usan.
 *
 *  - Escuchar (STT): Vosk (vosk-browser) con el modelo pequeño en español.
 *  - Hablar (TTS):   Piper (voz neuronal natural, src/voice/piper.ts). Mientras la voz
 *                    no esté descargada, o si falla, meSpeak (eSpeak en JavaScript).
 *
 * Además mide el volumen del micrófono (para las ondas del botón) y el de la
 * voz de Minerva (para mover la boca del avatar).
 *
 *  - Modelo de lenguaje: Qwen2.5-0.5B con wllama (src/llm/servidor.ts).
 */
import type { Model } from 'vosk-browser';
import type { MensajeVoz, EventoVoz } from '../../voice/mensajes';
import { esPedidoLlm } from '../../llm/mensajes';
import { atenderPedido, cancelarTodo } from '../../llm/servidor';
import { sintetizar, vozPiperGuardada } from '../../voice/piper';

// ---------- Utilidades ----------

/** Envía un evento al service worker, que lo reenvía a la pestaña del campus. */
const emitir = (evento: EventoVoz) => browser.runtime.sendMessage({ tipo: 'voz:evento', evento });

/** Volumen (0 a 1) de un trozo de audio: raíz cuadrática media (RMS). */
function volumen(analizador: AnalyserNode, datos: Float32Array<ArrayBuffer>): number {
  analizador.getFloatTimeDomainData(datos);
  let suma = 0;
  for (const v of datos) suma += v * v;
  return Math.min(1, Math.sqrt(suma / datos.length) * 4);
}

// ---------- Escuchar con Vosk ----------

let modelo: Model | null = null;
let detenerEscucha: (() => void) | null = null;

/**
 * vosk-browser crea su worker desde una URL blob:, que las extensiones MV3
 * bloquean. Redirigimos ese worker al archivo public/vosk-worker.js.
 */
function redirigirWorkerDeVosk() {
  const WorkerOriginal = window.Worker;
  window.Worker = class extends WorkerOriginal {
    constructor(url: string | URL, opciones?: WorkerOptions) {
      const destino = String(url).startsWith('blob:') ? recurso('/vosk-worker.js') : url;
      super(destino, opciones);
    }
  } as typeof Worker;
}

async function cargarModelo(): Promise<Model> {
  if (modelo) return modelo;
  emitir({ tipo: 'voz:cargando' });
  // Si el archivo del modelo no existe, Vosk se queda esperando para siempre: lo revisamos antes.
  const existe = await fetch(recurso('/vosk/modelo-es.tar.gz'), { method: 'HEAD' }).then((r) => r.ok, () => false);
  if (!existe) throw new Error('modelo ausente');
  redirigirWorkerDeVosk();
  const { createModel } = await import('vosk-browser'); // carga diferida: 5 MB
  modelo = await createModel(recurso('/vosk/modelo-es.tar.gz'));
  return modelo;
}

async function escuchar() {
  detenerEscucha?.();
  let microfono: MediaStream;
  try {
    microfono = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
  } catch (error) {
    const permiso = (error as DOMException).name === 'NotAllowedError';
    emitir({ tipo: 'voz:error', permiso, mensaje: permiso ? 'Falta permiso para el micrófono.' : 'No encontré un micrófono.' });
    return;
  }

  let vosk: Model;
  try {
    vosk = await cargarModelo();
  } catch {
    microfono.getTracks().forEach((t) => t.stop());
    emitir({ tipo: 'voz:error', mensaje: 'Falta el modelo de voz. Ejecuta "npm run modelo-voz".' });
    return;
  }

  const contexto = new AudioContext();
  const fuente = contexto.createMediaStreamSource(microfono);
  const analizador = contexto.createAnalyser();
  analizador.fftSize = 512;
  const datos = new Float32Array(analizador.fftSize);
  fuente.connect(analizador);

  const reconocedor = new vosk.KaldiRecognizer(contexto.sampleRate);
  // ScriptProcessor entrega el audio en bloques de 4096 muestras a Vosk.
  const procesador = contexto.createScriptProcessor(4096, 1, 1);
  procesador.onaudioprocess = (e) => reconocedor.acceptWaveform(e.inputBuffer);
  fuente.connect(procesador);
  procesador.connect(contexto.destination);

  // Nivel del micrófono ~20 veces por segundo, para las ondas del botón.
  const medidor = setInterval(() => emitir({ tipo: 'voz:nivel', nivel: volumen(analizador, datos) }), 50);

  reconocedor.on('partialresult', (m) => {
    const texto = (m as { result: { partial: string } }).result.partial;
    if (texto) emitir({ tipo: 'voz:parcial', texto });
  });
  reconocedor.on('result', (m) => {
    const texto = (m as { result: { text: string } }).result.text;
    if (texto) {
      emitir({ tipo: 'voz:final', texto });
      detenerEscucha?.();
    }
  });

  // Si nadie habla en 10 segundos, paramos solos (ahorra CPU y batería).
  const limite = setTimeout(() => {
    emitir({ tipo: 'voz:final', texto: '' });
    detenerEscucha?.();
  }, 10_000);

  detenerEscucha = () => {
    clearInterval(medidor);
    clearTimeout(limite);
    procesador.disconnect();
    fuente.disconnect();
    reconocedor.remove();
    microfono.getTracks().forEach((t) => t.stop());
    contexto.close();
    detenerEscucha = null;
    emitir({ tipo: 'voz:nivel', nivel: 0 });
  };
}

// ---------- Hablar con meSpeak (eSpeak) ----------

type MeSpeak = {
  loadConfig: (c: unknown) => void;
  loadVoice: (v: unknown) => void;
  speak: (texto: string, opciones: Record<string, unknown>) => ArrayBuffer | null;
};
let mespeak: MeSpeak | null = null;
let detenerHabla: (() => void) | null = null;

/** URL de un archivo de public/ que se genera al instalar (por eso no está en los tipos). */
const recurso = (ruta: string) => (browser.runtime.getURL as (r: string) => string)(ruta);

async function cargarMeSpeak(): Promise<MeSpeak> {
  if (mespeak) return mespeak;
  // Carga diferida: unos 5 MB que solo se cargan la primera vez que Minerva habla.
  await new Promise<void>((listo, fallo) => {
    const script = document.createElement('script');
    script.src = recurso('/mespeak/mespeak.js');
    script.onload = () => listo();
    script.onerror = () => fallo(new Error('No se pudo cargar meSpeak'));
    document.head.append(script);
  });
  const [config, voz] = await Promise.all([
    fetch(recurso('/mespeak/config.json')).then((r) => r.json()),
    fetch(recurso('/mespeak/es-la.json')).then((r) => r.json()),
  ]);
  mespeak = (self as unknown as { meSpeak: MeSpeak }).meSpeak;
  mespeak.loadConfig(config);
  mespeak.loadVoice(voz);
  return mespeak;
}

// Cada frase nueva tiene un número. Si mientras se prepara llega otra, la vieja
// se descarta: así nunca suenan dos a la vez (por ejemplo, "Te llevo a..." y
// "¡Llegaste!" cuando la página cambia al instante).
let turnoHabla = 0;
// La misma frase repetida en poco tiempo (varios marcos avisando lo mismo) suena una sola vez.
let ultimaFrase = { texto: '', momento: 0 };
const REPETICION_MS = 4000;

/** Audio WAV de la frase: voz natural (Piper) si ya está en el equipo; si no, meSpeak. */
async function audioDe(texto: string): Promise<ArrayBuffer | null> {
  if (await vozPiperGuardada()) {
    try {
      return await sintetizar(texto);
    } catch (error) {
      console.warn('[Minerva] Piper falló, uso meSpeak:', error);
    }
  }
  const motor = await cargarMeSpeak();
  return motor.speak(texto, { rawdata: 'arraybuffer', speed: 160, pitch: 55 });
}

async function hablar(texto: string) {
  const ahora = Date.now();
  if (texto === ultimaFrase.texto && ahora - ultimaFrase.momento < REPETICION_MS) return;
  ultimaFrase = { texto, momento: ahora };
  const turno = ++turnoHabla;
  detenerHabla?.();
  const wav = await audioDe(texto);
  if (!wav || turno !== turnoHabla) return;

  const contexto = new AudioContext();
  const audio = await contexto.decodeAudioData(wav);
  if (turno !== turnoHabla) {
    contexto.close();
    return;
  }
  detenerHabla?.(); // por si otra frase alcanzó a empezar mientras esta se preparaba
  const fuente = contexto.createBufferSource();
  fuente.buffer = audio;
  const analizador = contexto.createAnalyser();
  analizador.fftSize = 512;
  const datos = new Float32Array(analizador.fftSize);
  fuente.connect(analizador);
  analizador.connect(contexto.destination);

  // Volumen de la voz ~30 veces por segundo: el avatar abre más la boca cuanto más fuerte suena.
  const medidor = setInterval(() => emitir({ tipo: 'voz:boca', nivel: volumen(analizador, datos) }), 33);
  detenerHabla = () => {
    clearInterval(medidor);
    try {
      fuente.stop();
    } catch {
      /* ya había terminado */
    }
    contexto.close();
    detenerHabla = null;
    emitir({ tipo: 'voz:boca', nivel: 0 });
    emitir({ tipo: 'voz:fin-habla' });
  };
  fuente.onended = () => detenerHabla?.();
  fuente.start();
}

// ---------- Mensajes ----------

browser.runtime.onMessage.addListener((mensaje: MensajeVoz & { para?: string }, _remitente, responder) => {
  if (mensaje?.para !== 'offscreen') return; // no es para esta página
  // Pedidos al modelo de lenguaje: la respuesta vuelve por "responder".
  if (esPedidoLlm(mensaje)) {
    atenderPedido(mensaje).then(responder);
    return true; // respuesta asíncrona
  }
  if (mensaje.tipo === 'voz:escuchar') {
    cancelarTodo(); // voz y modelo no compiten por la CPU: lo que el modelo pensaba se cancela
    escuchar();
  }
  if (mensaje.tipo === 'voz:parar') detenerEscucha?.();
  if (mensaje.tipo === 'voz:hablar') hablar(mensaje.texto);
  if (mensaje.tipo === 'voz:callar') {
    turnoHabla++; // lo que se estuviera preparando tampoco suena
    detenerHabla?.();
  }
});
