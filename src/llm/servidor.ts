/**
 * Atiende los pedidos del modelo dentro de la página offscreen.
 *  - Carga el modelo la primera vez que se necesita (carga diferida).
 *  - Lo libera de la memoria tras LIBERAR_TRAS sin uso.
 *  - Permite cancelar un pedido en curso (una frase nueva cancela la anterior).
 */
import { LIBERAR_TRAS, MEMORIA_MINIMA_GB } from './config';
import { modeloGuardado } from './almacen';
import { crearMotorLocal, type MotorLocal } from './motor-local';
import type { PedidoLlm, RespuestaLlm } from './mensajes';
import type { MensajeChat } from './prompt';

let motor: Promise<MotorLocal> | null = null;
let reloj: ReturnType<typeof setTimeout> | undefined;
const enCurso = new Map<string, AbortController>();

class SinModelo extends Error {}

function memoriaSuficiente() {
  const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return gb === undefined || gb >= MEMORIA_MINIMA_GB;
}

async function obtenerMotor(): Promise<MotorLocal> {
  if (!motor) {
    motor = (async () => {
      if (!memoriaSuficiente()) throw new SinModelo('Este equipo tiene poca memoria para el modelo.');
      const archivo = await modeloGuardado();
      if (!archivo) throw new SinModelo('El modelo no está instalado.');
      return crearMotorLocal(archivo);
    })();
    motor.catch(() => (motor = null)); // si falla, se intenta de nuevo la próxima vez
  }
  return motor;
}

/** Cada uso reinicia la cuenta; al cumplirse, se libera la memoria. */
function programarLiberacion() {
  clearTimeout(reloj);
  reloj = setTimeout(async () => {
    const actual = motor;
    motor = null;
    if (actual) (await actual.catch(() => null))?.cerrar();
    console.info('[Minerva] modelo liberado de la memoria por inactividad');
  }, LIBERAR_TRAS);
}

/** Cancela todo lo que el modelo esté pensando (por ejemplo, al empezar a escuchar). */
export function cancelarTodo() {
  for (const control of enCurso.values()) control.abort();
}

export async function atenderPedido(pedido: PedidoLlm): Promise<RespuestaLlm> {
  if (pedido.tipo === 'llm:cancelar') {
    enCurso.get(pedido.id)?.abort();
    return { ok: true, datos: '' };
  }
  const control = new AbortController();
  enCurso.set(pedido.id, control);
  try {
    const m = await obtenerMotor();
    programarLiberacion();
    const mensajes: MensajeChat[] = pedido.mensajes;
    const datos =
      pedido.tipo === 'llm:probabilidades'
        ? await m.probabilidades(mensajes, control.signal)
        : await m.redactar(mensajes, pedido.maxTokens, control.signal);
    return { ok: true, datos };
  } catch (error) {
    return { ok: false, error: (error as Error).message ?? String(error), sinModelo: error instanceof SinModelo };
  } finally {
    enCurso.delete(pedido.id);
  }
}
