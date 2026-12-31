/**
 * El modelo visto desde el campus (content script): un Motor que en realidad
 * manda mensajes a la página offscreen, donde corre el modelo.
 */
import type { Motor } from './arbitro';
import { CLAVES, type EstadoModelo } from './config';
import type { PedidoLlm, RespuestaLlm } from './mensajes';
import type { TokenProbable } from './prompt';

export class ErrorModelo extends Error {
  constructor(
    mensaje: string,
    readonly sinModelo = false,
  ) {
    super(mensaje);
  }
}

type SinId<T> = T extends unknown ? Omit<T, 'id'> : never;

async function pedir<T>(pedido: SinId<Exclude<PedidoLlm, { tipo: 'llm:cancelar' }>>, senal: AbortSignal): Promise<T> {
  const id = crypto.randomUUID();
  const cancelar = () => browser.runtime.sendMessage({ tipo: 'llm:cancelar', id } satisfies PedidoLlm).catch(() => {});
  senal.addEventListener('abort', cancelar, { once: true });
  try {
    const r = (await browser.runtime.sendMessage({ ...pedido, id })) as RespuestaLlm | undefined;
    if (!r) throw new ErrorModelo('Sin respuesta del modelo');
    if (!r.ok) throw new ErrorModelo(r.error, r.sinModelo);
    return r.datos as T;
  } finally {
    senal.removeEventListener('abort', cancelar);
  }
}

export const motorRemoto: Motor = {
  probabilidades: (mensajes, senal) => pedir<TokenProbable[]>({ tipo: 'llm:probabilidades', mensajes }, senal),
  redactar: (mensajes, maxTokens, senal) => pedir<string>({ tipo: 'llm:redactar', mensajes, maxTokens }, senal),
};

/** ¿El modelo quedó instalado y probado? (lo escribe la página de instalación). */
export async function modeloListo(): Promise<boolean> {
  const estado = await storage.getItem<EstadoModelo>(CLAVES.estado);
  return estado?.fase === 'listo';
}

export const abrirInstalador = () => browser.runtime.sendMessage({ tipo: 'llm:abrir-instalador' }).catch(() => {});
