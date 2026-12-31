/**
 * Mensajes del modelo entre las piezas de la extensión (tipados, como los de voz).
 *
 *   content script → service worker → página offscreen (PedidoLlm)
 *   página offscreen → service worker → content script (RespuestaLlm, por sendResponse)
 */
import type { MensajeChat, TokenProbable } from './prompt';

export type PedidoLlm =
  | { tipo: 'llm:probabilidades'; id: string; mensajes: MensajeChat[] }
  | { tipo: 'llm:redactar'; id: string; mensajes: MensajeChat[]; maxTokens: number }
  | { tipo: 'llm:cancelar'; id: string };

export type RespuestaLlm =
  | { ok: true; datos: TokenProbable[] | string }
  | { ok: false; error: string; sinModelo?: boolean };

export const esPedidoLlm = (m: unknown): m is PedidoLlm =>
  typeof (m as { tipo?: unknown })?.tipo === 'string' && (m as { tipo: string }).tipo.startsWith('llm:') && (m as { tipo: string }).tipo !== 'llm:abrir-instalador';
