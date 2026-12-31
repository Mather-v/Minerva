import { defineConfig } from 'wxt';

// Configuración de WXT: genera la extensión para Chrome, Edge y Firefox
// a partir del mismo código. https://wxt.dev
export default defineConfig({
  srcDir: 'src',
  manifest: {
    name: 'Minerva',
    description: 'Te guía paso a paso por el campus virtual resaltando la siguiente opción.',
    // storage: guardar la guía y lo aprendido · offscreen: página invisible para la voz y el modelo
    // unlimitedStorage: el modelo de lenguaje (unos 676 MB) se guarda en el equipo
    permissions: ['storage', 'offscreen', 'unlimitedStorage'],
    // wasm-unsafe-eval: permite ejecutar WebAssembly (el motor del modelo) en las páginas de la extensión
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
  },
  // En "npm run dev", Vite pre-empaqueta las librerías en node_modules/.vite/deps,
  // pero onnxruntime-web (motor de la voz natural) busca su .wasm/.mjs al lado de
  // su propio archivo: si se pre-empaqueta, no los encuentra y Minerva vuelve a
  // la voz robótica. Lo dejamos fuera de ese pre-empaquetado.
  vite: () => ({
    optimizeDeps: { exclude: ['onnxruntime-web', '@mintplex-labs/piper-tts-web'] },
  }),
  // Al correr "npm run dev", el navegador abre directo la maqueta del campus.
  webExt: {
    startUrls: ['http://localhost:4000'],
  },
});
