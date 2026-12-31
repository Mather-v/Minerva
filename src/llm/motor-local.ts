/**
 * El modelo corriendo de verdad: Qwen2.5-0.5B con wllama (llama.cpp en
 * WebAssembly), en CPU y dentro de una página de la extensión. Nunca corre
 * en la página del campus: así no la frena.
 *
 * Lo usan la página offscreen (para el árbitro) y la página de instalación
 * (para la prueba de velocidad).
 */
import type { Wllama } from '@wllama/wllama';
import type { Motor } from './arbitro';
import type { MensajeChat, TokenProbable } from './prompt';

export interface MotorLocal extends Motor {
  cerrar: () => Promise<void>;
  segundosCarga: number;
}

/** URL de un archivo de public/ (se genera al instalar, por eso no está en los tipos). */
const recurso = (ruta: string) => (browser.runtime.getURL as (r: string) => string)(ruta);

// Una sola inferencia a la vez: llama.cpp no atiende dos pedidos en paralelo.
let cola: Promise<unknown> = Promise.resolve();
function enCola<T>(tarea: () => Promise<T>): Promise<T> {
  const siguiente = cola.then(tarea, tarea);
  cola = siguiente.catch(() => {});
  return siguiente;
}

export async function crearMotorLocal(modelo: Blob): Promise<MotorLocal> {
  const inicio = performance.now();
  // Carga diferida: el motor (unos 11 MB de wasm) solo se baja al usarlo.
  const { Wllama, LoggerWithoutDebug } = await import('@wllama/wllama');
  const wllama: Wllama = new Wllama({ default: recurso('/wllama/wllama.wasm') }, { logger: LoggerWithoutDebug, suppressNativeLog: true });
  // n_ctx 1024: el prompt del árbitro cabe de sobra (unos 200 tokens) y usa poca RAM.
  // n_gpu_layers 0: el equipo de referencia no tiene GPU; todo en CPU.
  await wllama.loadModel([modelo], { n_ctx: 1024, n_gpu_layers: 0 });
  const segundosCarga = (performance.now() - inicio) / 1000;

  return {
    segundosCarga,
    probabilidades: (mensajes: MensajeChat[], senal: AbortSignal) =>
      enCola(async () => {
        // Solo 1 token (el número de la opción) y las 10 alternativas más probables.
        const r = await wllama.createChatCompletion({
          messages: mensajes,
          max_tokens: 1,
          temperature: 0,
          logprobs: true,
          top_logprobs: 10,
          abortSignal: senal,
        });
        const primeros = r.choices[0]?.logprobs?.content?.[0]?.top_logprobs ?? [];
        return primeros.map(({ token, logprob }): TokenProbable => ({ token, logprob }));
      }),
    redactar: (mensajes: MensajeChat[], maxTokens: number, senal: AbortSignal) =>
      enCola(async () => {
        const r = await wllama.createChatCompletion({ messages: mensajes, max_tokens: maxTokens, temperature: 0, abortSignal: senal });
        return r.choices[0]?.message.content ?? '';
      }),
    cerrar: () => wllama.exit(),
  };
}
