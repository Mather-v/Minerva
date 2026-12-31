/**
 * Dónde vive el modelo: el almacenamiento privado de la extensión (OPFS,
 * "Origin Private File System"). Lo comparten la página de instalación y la
 * página offscreen, porque ambas son páginas de la misma extensión.
 * El archivo queda en el disco del estudiante; no ocupa espacio en el zip.
 */
import { MODELO } from './config';

const raiz = () => navigator.storage.getDirectory();

/** Bytes ya guardados (0 si no existe). Sirve para continuar una descarga cortada. */
export async function bytesGuardados(): Promise<number> {
  try {
    const archivo = await (await raiz()).getFileHandle(MODELO.archivo);
    return (await archivo.getFile()).size;
  } catch {
    return 0;
  }
}

/** Devuelve el modelo solo si está completo y es un archivo GGUF; si no, null. */
export async function modeloGuardado(): Promise<File | null> {
  try {
    const archivo = await (await (await raiz()).getFileHandle(MODELO.archivo)).getFile();
    if (archivo.size !== MODELO.bytes) return null;
    const cabecera = new TextDecoder().decode(await archivo.slice(0, 4).arrayBuffer());
    return cabecera === 'GGUF' ? archivo : null;
  } catch {
    return null;
  }
}

/** Abre el archivo para escribir, conservando lo que ya tenía (para continuar). */
export async function abrirParaEscribir(desde: number) {
  const archivo = await (await raiz()).getFileHandle(MODELO.archivo, { create: true });
  const escritor = await archivo.createWritable({ keepExistingData: desde > 0 });
  if (desde > 0) await escritor.seek(desde);
  return escritor;
}

export async function borrarModelo() {
  try {
    await (await raiz()).removeEntry(MODELO.archivo);
  } catch {
    /* no existía */
  }
}

/**
 * Descarga el modelo desde Hugging Face al almacenamiento privado, con
 * progreso. Si se corta, la próxima vez continúa donde quedó (cabecera Range).
 */
export async function descargarModelo(alAvanzar: (bajados: number, total: number) => void, senal?: AbortSignal) {
  let desde = await bytesGuardados();
  if (desde > MODELO.bytes) {
    await borrarModelo();
    desde = 0;
  }
  if (desde === MODELO.bytes) return;

  const respuesta = await fetch(MODELO.url, { headers: desde ? { Range: `bytes=${desde}-` } : {}, signal: senal });
  if (!respuesta.ok || !respuesta.body) throw new Error(`El servidor respondió ${respuesta.status}`);
  // Si el servidor ignoró el Range, empezamos de cero.
  if (desde && respuesta.status !== 206) desde = 0;

  const escritor = await abrirParaEscribir(desde);
  let bajados = desde;
  const lector = respuesta.body.getReader();
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      await escritor.write(value);
      bajados += value.byteLength;
      alAvanzar(bajados, MODELO.bytes);
    }
  } finally {
    await escritor.close(); // guarda lo bajado aunque se corte: así se puede continuar
  }
}

/** Copia a mano un archivo .gguf elegido por el estudiante (respaldo sin Hugging Face). */
export async function guardarDesdeArchivo(archivo: File, alAvanzar: (bajados: number, total: number) => void) {
  if (archivo.size !== MODELO.bytes) {
    throw new Error(`Ese archivo no es el modelo esperado (${MODELO.nombre}, ${MODELO.bytes} bytes).`);
  }
  await borrarModelo();
  const escritor = await abrirParaEscribir(0);
  const lector = archivo.stream().getReader();
  let copiados = 0;
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      await escritor.write(value);
      copiados += value.byteLength;
      alAvanzar(copiados, archivo.size);
    }
  } finally {
    await escritor.close();
  }
}
