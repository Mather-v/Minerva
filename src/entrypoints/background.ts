/**
 * Service worker de Minerva (el "director de orquesta").
 *
 * Hace de cartero entre las piezas:
 *  - "listar opciones": reenvía el pedido a TODOS los marcos de la pestaña.
 *  - Voz: crea la página invisible de voz (offscreen) cuando hace falta y
 *    pasa los mensajes entre ella y la pestaña del campus.
 *  - Modelo de lenguaje: lleva los pedidos del campus a la página offscreen
 *    (donde corre el modelo) y devuelve la respuesta.
 *  - Al instalar Minerva abre la página que descarga y prueba el modelo.
 */
import type { EventoVoz } from '../voice/mensajes';
import { esPedidoLlm } from '../llm/mensajes';
import { modeloGuardado } from '../llm/almacen';
import { CLAVES, type EstadoModelo } from '../llm/config';
import { vozPiperGuardada } from '../voice/piper-archivo';

const RUTA_OFFSCREEN = '/offscreen.html';
// Pestaña que está usando la voz (se guarda por si el service worker se duerme).
const pestanaVoz = storage.defineItem<number>('session:minerva:pestana-voz');

// Si llegan dos pedidos seguidos, ambos esperan la MISMA creación (Chrome solo permite una).
let creando: Promise<void> | null = null;

async function asegurarOffscreen() {
  const existentes = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (existentes.length) return;
  creando ??= browser.offscreen
    .createDocument({
      url: RUTA_OFFSCREEN,
      reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK', 'WORKERS'],
      justification: 'Reconocer la voz del estudiante, leerle las instrucciones y correr el modelo de lenguaje, todo localmente.',
    })
    .finally(() => (creando = null));
  await creando;
}

const abrirInstalador = () => browser.tabs.create({ url: browser.runtime.getURL('/instalar-modelo.html') });

export default defineBackground(() => {
  console.info('[Minerva] service worker iniciado');

  // Justo al instalar (o al actualizar, si el modelo o la voz natural aún no
  // están), se abre la página que los descarga y configura.
  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason !== 'install' && reason !== 'update') return;
    const estado = await storage.getItem<EstadoModelo>(CLAVES.estado);
    if (!(await modeloGuardado()) || estado?.fase !== 'listo' || !(await vozPiperGuardada())) abrirInstalador();
  });

  browser.runtime.onMessage.addListener((mensaje, remitente, responder) => {
    const pestana = remitente.tab?.id;

    if (mensaje?.tipo === 'llm:abrir-instalador') {
      abrirInstalador();
      return;
    }

    // Pedidos al modelo desde el campus → página offscreen; la respuesta vuelve por "responder".
    if (esPedidoLlm(mensaje) && pestana !== undefined) {
      (async () => {
        await asegurarOffscreen();
        responder(await browser.runtime.sendMessage({ ...mensaje, para: 'offscreen' }));
      })().catch((error) => responder({ ok: false, error: String(error) }));
      return true; // respuesta asíncrona
    }

    if (mensaje?.tipo === 'listar-opciones' && pestana !== undefined) {
      // Sin frameId => el mensaje llega a todos los marcos de la pestaña.
      browser.tabs.sendMessage(pestana, { tipo: 'listar-opciones' });
      return;
    }

    // Pedidos de voz desde el campus → página offscreen.
    if (typeof mensaje?.tipo === 'string' && mensaje.tipo.startsWith('voz:') && mensaje.tipo !== 'voz:evento' && pestana !== undefined) {
      (async () => {
        await pestanaVoz.setValue(pestana);
        await asegurarOffscreen();
        browser.runtime.sendMessage({ ...mensaje, para: 'offscreen' });
      })();
      return;
    }

    // Eventos de la página offscreen → marco principal de la pestaña del campus.
    if (mensaje?.tipo === 'voz:evento') {
      const evento = mensaje.evento as EventoVoz;
      (async () => {
        const destino = await pestanaVoz.getValue();
        if (destino !== null) browser.tabs.sendMessage(destino, { tipo: 'voz:evento', evento }, { frameId: 0 }).catch(() => {});
        // Sin permiso de micrófono: abrimos la página que lo pide.
        if (evento.tipo === 'voz:error' && evento.permiso) {
          browser.tabs.create({ url: browser.runtime.getURL('/permiso-microfono.html') });
        }
      })();
    }
  });
});
