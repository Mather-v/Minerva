/**
 * Voz natural de Minerva con Piper (red neuronal VITS, MIT), 100 % local.
 *
 *  - Voz: es_MX "claude" (calidad alta, Apache 2.0), unos 63 MB. Se descarga
 *    UNA vez desde Hugging Face al instalar y queda guardada en el equipo
 *    (almacenamiento privado de la extensión, carpeta "piper").
 *  - Motor: onnxruntime-web (WebAssembly) y piper_phonemize (eSpeak-ng, para
 *    pasar el texto a fonemas). Ambos van dentro de la extensión,
 *    porque una extensión MV3 no puede cargar código de internet.
 *
 * Si la voz todavía no está descargada o falla, Minerva habla con meSpeak.
 */
import { TtsSession } from '@mintplex-labs/piper-tts-web';
import * as ort from 'onnxruntime-web/wasm';
import { borrarVozPiper, VOZ_PIPER, vozPiperGuardada } from './piper-archivo';

export { VOZ_PIPER, vozPiperGuardada } from './piper-archivo';

/**
 * La librería pide un hilo por núcleo, pero las páginas de la extensión no
 * están "aisladas" (crossOriginIsolated) y onnxruntime se queda colgado
 * esperando los hilos. Fijamos un solo hilo, que la librería no puede cambiar.
 */
function unSoloHilo() {
  const wasm = (ort.env ?? (ort as unknown as { default: typeof ort }).default.env).wasm;
  if (Object.getOwnPropertyDescriptor(wasm, 'numThreads')?.set) return;
  Object.defineProperty(wasm, 'numThreads', { get: () => 1, set: () => {}, configurable: true });
}

const recurso = (ruta: string) => (browser.runtime.getURL as (r: string) => string)(ruta);

const rutas = () => ({
  // Sin ruta: onnxruntime usa su propio .wasm, que el empaquetador ya copia a la extensión.
  onnxWasm: undefined as unknown as string,
  piperData: recurso('/piper/piper_phonemize.data'),
  piperWasm: recurso('/piper/piper_phonemize.wasm'),
});

let sesion: Promise<TtsSession> | null = null;

/**
 * Carga la voz (y la descarga si hace falta). alAvanzar recibe los bytes del
 * modelo de voz mientras baja.
 */
export function cargarPiper(alAvanzar?: (bajados: number, total: number) => void): Promise<TtsSession> {
  unSoloHilo();
  sesion ??= TtsSession.create({
    voiceId: VOZ_PIPER.id,
    wasmPaths: rutas(),
    progress: (p) => {
      if (p.url.endsWith('.onnx')) alAvanzar?.(p.loaded, p.total || VOZ_PIPER.bytes);
    },
  }).catch(async (error) => {
    sesion = null; // se puede reintentar
    TtsSession._instance = null; // la librería guarda la sesión fallida: la olvidamos
    if (!(await vozPiperGuardada())) await borrarVozPiper(); // descarga a medias o dañada
    throw error;
  });
  return sesion;
}

/** Texto → audio WAV con la voz natural. */
export async function sintetizar(texto: string): Promise<ArrayBuffer> {
  const motor = await cargarPiper();
  return (await motor.predict(texto)).arrayBuffer();
}
