/**
 * El "árbitro": decide con ayuda del modelo cuando el buscador duda, con
 * frenos deterministas (misión ATENEA 06): máximo de llamadas y de vueltas,
 * reintento único si la salida no sirve, tiempo límite y detección de repetición.
 *
 * No depende del navegador: recibe el `Motor` desde fuera. Así se prueba con
 * un modelo simulado (tests/arbitro.test.ts) y en la extensión se conecta al real.
 */
import { FRENOS } from './config';
import {
  decidir,
  mensajesArbitro,
  mensajesExplicacion,
  plantillaExplicacion,
  preguntaAclaracion,
  probabilidadesPorOpcion,
  validarExplicacion,
  type Candidato,
  type MensajeChat,
  type TokenProbable,
  type Turno,
} from './prompt';

/** Lo que el árbitro necesita del modelo. Ambas funciones deben respetar `senal` (cancelar). */
export interface Motor {
  /** Tokens más probables para el PRIMER token de la respuesta. */
  probabilidades: (mensajes: MensajeChat[], senal: AbortSignal) => Promise<TokenProbable[]>;
  /** Texto libre corto. */
  redactar: (mensajes: MensajeChat[], maxTokens: number, senal: AbortSignal) => Promise<string>;
}

export type Resultado =
  | { tipo: 'guiar'; id: string }
  | { tipo: 'preguntar'; pregunta: string; opciones: string[] }
  | { tipo: 'ninguna' }
  /** El modelo no ayudó: se muestran las opciones del buscador, como antes. */
  | { tipo: 'respaldo'; motivo: 'fallo' | 'tiempo' | 'limite' | 'vueltas' | 'repeticion' | 'cancelado' };

export class TiempoAgotado extends Error {}

/** Ejecuta `tarea` con un tiempo límite y la posibilidad de cancelarla desde fuera. */
export async function conTiempo<T>(tarea: (senal: AbortSignal) => Promise<T>, ms: number, externa?: AbortSignal): Promise<T> {
  const control = new AbortController();
  const cancelar = () => control.abort();
  if (externa?.aborted) control.abort();
  externa?.addEventListener('abort', cancelar, { once: true });
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, fallar) => {
    reloj = setTimeout(() => {
      control.abort();
      fallar(new TiempoAgotado());
    }, ms);
  });
  try {
    return await Promise.race([tarea(control.signal), limite]);
  } finally {
    clearTimeout(reloj);
    externa?.removeEventListener('abort', cancelar);
  }
}

/**
 * Estado de UNA consulta del estudiante, con sus vueltas de aclaración.
 * Se crea al escribir una frase nueva y se descarta al terminar.
 */
export class Conversacion {
  readonly turnos: Turno[] = [];
  llamadas = 0;
  preguntasHechas = 0;
  private ultimaClave = '';
  private preguntaPendiente = '';

  constructor(readonly fraseOriginal: string) {}

  /** ¿Minerva está esperando la respuesta a una pregunta de aclaración? */
  get esperandoRespuesta() {
    return this.preguntaPendiente !== '';
  }

  /** El estudiante respondió (escribiendo o hablando) a la última pregunta. */
  responder(respuesta: string) {
    this.turnos.push({ pregunta: this.preguntaPendiente, respuesta });
    this.preguntaPendiente = '';
  }

  /** Texto para volver a buscar: la frase original más lo aclarado. */
  get fraseCompleta() {
    return [this.fraseOriginal, ...this.turnos.map((t) => t.respuesta)].join('. ');
  }

  quedanLlamadas() {
    return this.llamadas < FRENOS.maxLlamadas;
  }

  /** Registra una pregunta; la rechaza si ya no quedan vueltas o si repite la anterior. */
  registrarPregunta(pregunta: string, opciones: string[]): 'ok' | 'vueltas' | 'repeticion' {
    if (this.preguntasHechas >= FRENOS.maxVueltas) return 'vueltas';
    const clave = [...opciones].sort().join('|');
    if (clave === this.ultimaClave) return 'repeticion';
    this.ultimaClave = clave;
    this.preguntaPendiente = pregunta;
    this.preguntasHechas++;
    return 'ok';
  }
}

/**
 * Una decisión del árbitro: hasta 1 + reintentosJson llamadas al modelo.
 * Nunca devuelve un ID que no esté en `candidatos`.
 */
export async function resolver(conv: Conversacion, candidatos: Candidato[], motor: Motor, cancelar?: AbortSignal): Promise<Resultado> {
  if (candidatos.length === 0) return { tipo: 'ninguna' };
  const mensajes = mensajesArbitro(conv.fraseOriginal, candidatos, conv.turnos);

  for (let intento = 0; intento <= FRENOS.reintentosJson; intento++) {
    if (cancelar?.aborted) return { tipo: 'respaldo', motivo: 'cancelado' };
    if (!conv.quedanLlamadas()) return { tipo: 'respaldo', motivo: 'limite' };
    conv.llamadas++;
    let tokens: TokenProbable[];
    try {
      tokens = await conTiempo((senal) => motor.probabilidades(mensajes, senal), FRENOS.tiempoLlamada, cancelar);
    } catch (error) {
      if (cancelar?.aborted) return { tipo: 'respaldo', motivo: 'cancelado' };
      return { tipo: 'respaldo', motivo: error instanceof TiempoAgotado ? 'tiempo' : 'fallo' };
    }

    const decision = decidir(probabilidadesPorOpcion(tokens, candidatos), candidatos, conv.turnos.length === 0);
    if (!decision) continue; // el modelo no respondió con un número válido: un reintento
    if (decision.accion === 'elegir') return { tipo: 'guiar', id: decision.id };

    const nombres = decision.opciones.map((id) => candidatos.find((c) => c.id === id)!.label);
    const pregunta = preguntaAclaracion(nombres);
    const registro = conv.registrarPregunta(pregunta, decision.opciones);
    if (registro !== 'ok') return { tipo: 'respaldo', motivo: registro };
    return { tipo: 'preguntar', pregunta, opciones: decision.opciones };
  }
  return { tipo: 'respaldo', motivo: 'fallo' };
}

/**
 * Explicación en lectura fácil de la opción elegida (situación 4).
 * Si no quedan llamadas, tarda o no pasa la validación, usa la plantilla fija.
 */
export async function explicar(
  conv: Conversacion,
  opcion: Pick<Candidato, 'label' | 'descripcion'>,
  motor: Motor,
  cancelar?: AbortSignal,
): Promise<{ texto: string; delModelo: boolean }> {
  const plantilla = { texto: plantillaExplicacion(opcion), delModelo: false };
  if (!opcion.descripcion || !conv.quedanLlamadas() || cancelar?.aborted) return plantilla;
  conv.llamadas++;
  try {
    const texto = await conTiempo(
      (senal) => motor.redactar(mensajesExplicacion(opcion), FRENOS.tokensExplicacion, senal),
      FRENOS.tiempoLlamada,
      cancelar,
    );
    const valido = validarExplicacion(texto);
    return valido ? { texto: valido, delModelo: true } : plantilla;
  } catch {
    return plantilla;
  }
}
