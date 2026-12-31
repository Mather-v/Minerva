/**
 * Dónde queda la voz natural (Piper) en el equipo. Va aparte de piper.ts para
 * que el service worker pueda revisarla sin cargar el motor de voz.
 */
export const VOZ_PIPER = {
  id: 'es_MX-claude-high',
  nombre: 'Piper es_MX "claude" (alta calidad)',
  /** Nombre del archivo que la librería guarda en OPFS (carpeta "piper"). */
  archivo: 'es_MX-claude-high.onnx',
  /** Tamaño exacto: sirve para saber si la descarga terminó bien. */
  bytes: 63_122_309,
} as const;

/** ¿La voz ya está completa en el equipo? (no descarga nada) */
export async function vozPiperGuardada(): Promise<boolean> {
  try {
    const carpeta = await (await navigator.storage.getDirectory()).getDirectoryHandle('piper');
    const archivo = await (await carpeta.getFileHandle(VOZ_PIPER.archivo)).getFile();
    return archivo.size === VOZ_PIPER.bytes;
  } catch {
    return false;
  }
}

/** Borra una descarga a medias para que la próxima empiece limpia. */
export async function borrarVozPiper() {
  try {
    const carpeta = await (await navigator.storage.getDirectory()).getDirectoryHandle('piper');
    await carpeta.removeEntry(VOZ_PIPER.archivo);
    await carpeta.removeEntry(`${VOZ_PIPER.archivo}.json`);
  } catch {
    /* no existía */
  }
}
