/**
 * Copia el motor del modelo de lenguaje (wllama, llama.cpp compilado a
 * WebAssembly) a public/wllama/, para que la extensión lo cargue desde sus
 * propios archivos. Se ejecuta solo tras "npm install" (postinstall).
 *
 * El modelo (unos 676 MB) NO va dentro de la extensión: se descarga la
 * primera vez, al instalarla (ver src/entrypoints/instalar-modelo/).
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const carpeta = dirname(require.resolve('@wllama/wllama/package.json'));
mkdirSync('public/wllama', { recursive: true });
copyFileSync(join(carpeta, 'esm/wasm/wllama.wasm'), 'public/wllama/wllama.wasm');
console.log('[Minerva] motor del modelo listo en public/wllama/wllama.wasm');
