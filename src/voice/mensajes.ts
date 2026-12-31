/**
 * Mensajes de voz entre las piezas de la extensión.
 * Tenerlos tipados evita errores de escritura entre archivos.
 *
 *   content script  →  service worker  →  página offscreen (MensajeVoz)
 *   página offscreen →  service worker  →  content script (EventoVoz)
 */
export type MensajeVoz =
  | { tipo: 'voz:escuchar' }
  | { tipo: 'voz:parar' }
  | { tipo: 'voz:hablar'; texto: string }
  | { tipo: 'voz:callar' };

export type EventoVoz =
  | { tipo: 'voz:cargando' }
  | { tipo: 'voz:nivel'; nivel: number } // volumen del micrófono (ondas)
  | { tipo: 'voz:parcial'; texto: string } // lo que va entendiendo
  | { tipo: 'voz:final'; texto: string } // frase completa
  | { tipo: 'voz:boca'; nivel: number } // volumen de la voz de Minerva (boca)
  | { tipo: 'voz:fin-habla' }
  | { tipo: 'voz:error'; mensaje: string; permiso?: boolean };
