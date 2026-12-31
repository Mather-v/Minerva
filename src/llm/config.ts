/**
 * Configuración del modelo de lenguaje local de Minerva.
 * Los números salen del documento de alcance; cambiarlos aquí cambia todo.
 */

/** Modelo: Qwen2.5-0.5B-Instruct en Q8 (Apache 2.0). */
export const MODELO = {
  nombre: 'Qwen2.5-0.5B-Instruct (Q8_0)',
  url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q8_0.gguf',
  /** Tamaño exacto del archivo: sirve para comprobar que la descarga terminó bien. */
  bytes: 675_710_816,
  /** Nombre del archivo dentro del almacenamiento privado de la extensión (OPFS). */
  archivo: 'qwen2.5-0.5b-instruct-q8_0.gguf',
};

/** Frenos del bucle (documento de alcance, sección "Recursividad y frenos"). */
export const FRENOS = {
  /** Vueltas de aclaración por consulta. */
  maxVueltas: 2,
  /** Llamadas al modelo por consulta (1 árbitro + 2 aclaraciones + 1 explicación). */
  maxLlamadas: 4,
  /** Reintentos si la salida no es JSON válido. */
  reintentosJson: 1,
  /** Tiempo máximo por llamada (ms). */
  tiempoLlamada: 15_000,
  /** El árbitro responde con 1 token (el número de la opción); la explicación, hasta 40. */
  tokensExplicacion: 40,
  /** Candidatos que se le pasan al modelo. */
  maxCandidatos: 5,
};

/** El modelo se libera de la memoria tras este tiempo sin uso (ms). */
export const LIBERAR_TRAS = 5 * 60_000;

/**
 * Memoria mínima del equipo para cargar el modelo. navigator.deviceMemory
 * redondea hacia abajo a potencias de 2: un equipo de 6 GB reporta 4.
 */
export const MEMORIA_MINIMA_GB = 4;

/** Claves en chrome.storage.local. */
export const CLAVES = {
  estado: 'local:minerva:modelo-estado',
} as const;

export type EstadoModelo =
  | { fase: 'sin-modelo' }
  | { fase: 'descargando'; bajados: number; total: number }
  | { fase: 'probando' }
  | { fase: 'listo'; segundosCarga: number; segundosRespuesta: number; fecha: number }
  | { fase: 'error'; mensaje: string }
  | { fase: 'no-compatible'; motivo: string };
