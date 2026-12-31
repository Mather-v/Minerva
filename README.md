# Minerva

Asistente open source que guía a los estudiantes por el campus virtual (Oracle PeopleSoft) resaltando, paso a paso, la siguiente opción en la que deben hacer clic. Funciona por texto y por voz, y todo corre localmente en el navegador.

## Requisitos
- [Node.js](https://nodejs.org) 22.12 o más reciente (la versión LTS sirve) y [Git](https://git-scm.com).
- Google Chrome o Microsoft Edge. En Firefox funciona el panel por texto, pero no la voz ni el modelo de lenguaje.
- Conexión a internet la primera vez y cerca de 1 GB libre: unos 40 MB del modelo de voz al preparar el
  proyecto, y unos 740 MB (modelo de lenguaje y voz natural) que el navegador descarga al instalar la extensión.

## Instalación desde cero
```bash
git clone <url-del-repositorio> minerva
cd minerva
npm install          # instala dependencias y prepara las librerías de voz en public/
npm run modelo-voz   # descarga el modelo de voz en español (Vosk) a public/vosk/ (una sola vez)
npm test             # opcional: corre las pruebas automáticas
npm run dev          # abre Chrome con Minerva cargada
```

La primera vez que se carga la extensión se abre sola la página **"Instalando el modelo de lenguaje"**.
Déjala abierta hasta que diga que el modelo y la voz están listos. Mientras tanto, Minerva ya funciona por texto.
`npm run dev:firefox` abre Firefox en lugar de Chrome.

### Usarla sin modo desarrollo
```bash
npm run build        # crea la extensión en .output/chrome-mv3/
```
En Chrome abre `chrome://extensions` (en Edge, `edge://extensions`), activa **Modo de desarrollador**,
pulsa **Cargar descomprimida** y elige la carpeta `.output/chrome-mv3`.

## Probar sin el campus real (maqueta)
Si el campus no está disponible, abre dos terminales:
```bash
npm run campus       # terminal 1: maqueta tipo PeopleSoft en http://localhost:4000
npm run dev          # terminal 2: abre el navegador con Minerva sobre la maqueta
```
La maqueta imita la estructura de PeopleSoft (recuadros, iframes y URLs /psp/ y /psc/) con los 5 trámites, sin datos reales.

## Voz (open source y local)

- **Escuchar**: [Vosk](https://alphacephei.com/vosk/) (Apache 2.0), modelo `vosk-model-small-es-0.42` (39 MB).
- **Hablar**: [Piper](https://github.com/rhasspy/piper) (voz neuronal, MIT) con la voz es_MX "claude" (Apache 2.0, unos 63 MB que se descargan una vez al instalar), usando [piper-tts-web](https://github.com/Mintplex-Labs/piper-tts-web) y onnxruntime-web. Mientras la voz no esté descargada, o si falla, habla [meSpeak](https://www.masswerk.at/mespeak/) (eSpeak compilado a JavaScript, GPL).

El modelo para escuchar se descarga con `npm run modelo-voz` (ver **Instalación desde cero**).

Para hablarle, pulsa la cara de Minerva en el panel. La primera vez abre una pestaña para pedir permiso
del micrófono. La voz funciona en Chrome y Edge (usa una página invisible llamada *offscreen*).
El botón 🔊 / 🔇 silencia la voz de Minerva.

La voz natural se descarga en la misma página que el modelo de lenguaje (botón "Escuchar la voz" para oírla).
Si Minerva suena robótica, es que usa el respaldo: revisa en `chrome://extensions` → Minerva →
"Inspeccionar vistas: offscreen.html" → Consola. Decisión y detalles en `docs/adr/003-voz-natural-piper.md`.

## Modelo de lenguaje (local)

Cuando el buscador duda (por ejemplo, "necesito un certificado"), Minerva le pregunta a un modelo de
lenguaje pequeño que corre **en el equipo del estudiante**, sin servidores:

- **Modelo**: [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) en Q8_0 (Apache 2.0), unos 676 MB.
- **Motor**: [wllama](https://github.com/ngxson/wllama) (MIT), llama.cpp compilado a WebAssembly. Solo CPU.

Al instalar la extensión se abre sola una página que **descarga el modelo, lo guarda y lo prueba**
(muestra cuánto tarda en tu equipo). Si la descarga falla, ahí mismo puedes elegir el archivo `.gguf` a mano.
Mientras el modelo no esté, Minerva funciona igual que antes, y el panel muestra el botón
"Instalar el modelo de lenguaje".

El modelo solo elige entre opciones reales del mapa o hace una pregunta de aclaración (máximo 2 vueltas).
Detalles y porqué en `docs/adr/002-modelo-de-lenguaje-local.md`.

Dos casos se resuelven **antes** del modelo, con frases de ejemplo y sin entrenarlo:
- **Temas de la universidad que no están en el campus** (cafetería, carné, parqueadero, bienestar...):
  están en `data/fuera-del-campus.json`. Si una frase se parece más a esos ejemplos
  que a las opciones del mapa, Minerva dice que no está en el campus y da el correo de Administración.
  Para enseñarle una frase nueva, agrégala a la lista del tema que corresponda.
- **Frases que piden dos cosas** ("ver mis notas y sacar un certificado"): Minerva pregunta cuál hacer
  primero y, al llegar, ofrece seguir con la otra.
- **Preguntas sobre Minerva** ("¿quién eres?", "¿qué puedes hacer?", "¿cómo estás?"): responde con su perfil,
  en `data/perfil-minerva.json`. Entiende variaciones de cada pregunta y tiene varias respuestas por tema;
  puedes cambiar los textos ahí sin tocar el código.
- **Frases que no entiende**: si las palabras no calzan con ninguna opción, no adivina. Pide decirlo de otra
  forma y da ejemplos (`src/intent/buscar.ts`, ver `docs/evaluacion.md`).

## Armar el mapa del campus real (modo grabación)

`data/campus.json` es el mapa del **campus real**, armado con una grabación. `data/maqueta.json` es el de la
maqueta: Minerva lo usa sola cuando la página es `localhost` (y en las pruebas). Para actualizar el mapa real:

1. En el campus real, con tu sesión, abre el botón con la cara de Minerva y pulsa **"⏺ Grabar el campus"**.
2. Navega como siempre: entra a cada opción que un estudiante podría pedir y vuelve a Inicio entre una y otra.
   Abre también las que sabes que no funcionan o no tienen permiso.
3. Pulsa **"⏹ Detener grabación y descargar"**. Se descarga `minerva-grabacion.json`.
4. `npm run grabacion-a-mapa -- ruta/a/minerva-grabacion.json` crea `data/campus-borrador.json`.

Las grabaciones pueden tener datos personales: no se suben a GitHub (están en `.gitignore`).
Qué se guarda: el nombre técnico de cada página (sin los parámetros de la URL), el texto de lo que pulsas
y de las opciones visibles. Nunca lo que escribes. Textos con correos o números largos se descartan.
Qué detecta: páginas con el aviso de PeopleSoft "no está autorizado" (quedan `sin_permiso`) y opciones grises
o bloqueadas (quedan `no_implementado`; confirma cuál de las dos es). Sinónimos y descripciones se completan a mano.

## Generar la versión para entregar
```bash
npm run zip          # crea .output/minerva-<versión>-chrome.zip
```

## Estructura
- `src/entrypoints/content.ts`: corre dentro del campus; dibuja el botón y el resaltado.
- `src/entrypoints/background.ts`: service worker; coordina los mensajes.
- `src/entrypoints/instalar-modelo/`: página que descarga y prueba el modelo al instalar.
- `src/llm/`: el modelo de lenguaje (prompts, árbitro con sus frenos, motor wllama, descarga).
- `src/intent/`: entender la frase sin modelo (buscador, frases aprendidas, reglas, fuera del campus, dos pedidos).
- `src/grabacion/`: modo grabación y conversión de la grabación en mapa.
- `data/campus.json`: el mapa del campus real. `data/maqueta.json`: el de la maqueta.
- `data/fuera-del-campus.json`: temas de la universidad que no están en el campus.
- `data/perfil-minerva.json`: lo que Minerva responde sobre sí misma.
- `src/voice/`: la voz natural (Piper) y los mensajes de voz. `src/ui/`: panel, resaltado y avatar.
- `docs/adr/`: decisiones técnicas y su porqué (001 extensión local, 002 modelo de lenguaje, 003 voz).
- `docs/evaluacion.md`: resultados de las pruebas. `docs/riesgos-y-limitaciones.md`: riesgos, controles y límites.

## Licencia
GPL-3.0-or-later (texto completo en `LICENSE`). Los modelos y librerías de terceros conservan sus licencias,
indicadas en cada sección.
