/**
 * Descarga el modelo de voz en español de Vosk (open source, Apache 2.0, 39 MB)
 * y lo convierte al formato que necesita vosk-browser (.tar.gz).
 *
 * Uso (una sola vez):  npm run modelo-voz
 * Resultado:           public/vosk/modelo-es.tar.gz
 *
 * El modelo no se sube a GitHub (está en .gitignore): cada quien lo genera
 * con este comando.
 */
import AdmZip from 'adm-zip';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as tar from 'tar';

const NOMBRE = 'vosk-model-small-es-0.42';
// Sitio oficial de Vosk y, si no responde, la copia pública en Hugging Face.
const URLS_MODELO = [
  `https://alphacephei.com/vosk/models/${NOMBRE}.zip`,
  `https://huggingface.co/rhasspy/vosk-models/resolve/main/es/${NOMBRE}.zip`,
];
const DESTINO = 'public/vosk/modelo-es.tar.gz';

if (existsSync(DESTINO)) {
  console.log(`[Minerva] El modelo ya existe en ${DESTINO}. Nada que hacer.`);
  process.exit(0);
}

async function descargar() {
  for (const url of URLS_MODELO) {
    try {
      console.log(`[Minerva] Descargando ${url} (unos 39 MB)...`);
      const respuesta = await fetch(url);
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      return Buffer.from(await respuesta.arrayBuffer());
    } catch (error) {
      console.warn(`[Minerva] No se pudo desde ahí (${error.cause?.code ?? error.message}). Pruebo la siguiente.`);
    }
  }
  throw new Error('No se pudo descargar el modelo de voz. Revisa tu conexión a internet y vuelve a intentar.');
}

const zip = new AdmZip(await descargar());

console.log('[Minerva] Descomprimiendo y convirtiendo a .tar.gz...');
const temporal = mkdtempSync(join(tmpdir(), 'minerva-'));
zip.extractAllTo(temporal, true);

mkdirSync('public/vosk', { recursive: true });
await tar.create({ gzip: true, file: DESTINO, cwd: temporal, portable: true }, [NOMBRE]);
writeFileSync('public/vosk/LEEME.txt', `Modelo ${NOMBRE} de Vosk (Apache 2.0). Generado con "npm run modelo-voz".\n`);
console.log(`[Minerva] Listo: ${DESTINO}`);
