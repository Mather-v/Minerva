# ADR 002: Modelo de lenguaje local como árbitro

- Fecha: 2026-12-15
- Estado: aceptada
- Completa: ADR 001 (extensión local y open source)

## Contexto
El buscador de trigramas (TF-IDF + coseno) entiende bien las frases parecidas a los sinónimos del mapa,
pero duda con paráfrasis y frases ambiguas ("necesito un certificado"). La entrega pide usar un modelo de
lenguaje. El equipo de referencia es un Core i3 sin GPU con 6 GB de RAM, y la ADR 001 exige que todo corra
localmente, sin servidores ni APIs de pago.

## Decisión
- **Modelo:** Qwen2.5-0.5B-Instruct en Q8_0 (licencia Apache 2.0), unos 676 MB.
- **Motor:** wllama (licencia MIT), que es llama.cpp compilado a WebAssembly. Corre en CPU, dentro de la
  página offscreen de la extensión, nunca en la página del campus.
- **Instalación:** al instalar la extensión se abre una página que descarga el modelo desde Hugging Face,
  lo guarda en el almacenamiento privado de la extensión (OPFS) y hace una prueba de velocidad. Si la
  descarga falla, el estudiante puede elegir el archivo `.gguf` a mano. El modelo no va dentro del zip.
- **Rol del modelo:** árbitro, no agente. Solo entra cuando el buscador duda. Recibe hasta 5 opciones
  numeradas y responde con UN número; leemos la probabilidad de cada número y el código decide si guiar o
  preguntar. La pregunta de aclaración, la ruta y los contactos los escribe el código, no el modelo.
- **Frenos:** máximo 2 vueltas de aclaración, 4 llamadas por consulta, 1 reintento si la salida no sirve,
  15 s por llamada, corte por repetición, temperatura 0 y una consulta a la vez. Si el modelo falla, tarda o
  no está instalado, Minerva vuelve a las opciones del buscador, como antes.

## Por qué así
- Las misiones ATENEA 06 y 07 mostraron que un modelo de 0.5B como agente libre resuelve el 14–17 % de las
  tareas, mientras que un flujo por reglas resuelve el 58–64 %. Minerva ya es ese flujo (el mapa decide).
- Al probar Qwen2.5-0.5B con 20 frases, pedirle JSON con "elegir o aclarar" acertó 12/20 y casi nunca pidió
  aclarar. Pedirle solo el número de la opción y decidir con sus probabilidades más el puntaje del buscador
  acertó 13/20 y además pregunta en los empates claros ("certificado", "lo de la matrícula").
  Respuesta de 1 token: alrededor de 1–2 s en CPU.
- Q8 y no Q4: en la misión 06 el modelo de 0.5B se degradó mucho a 4 bits. 1.5B se descartó porque deja
  muy justos los 6 GB junto con Chrome y Vosk.

## Consecuencias
- La extensión pesa unos 11 MB más (el motor wasm); el modelo se descarga una vez (unos 676 MB).
- La primera descarga necesita internet. Después, todo funciona sin conexión.
- `navigator.deviceMemory` redondea hacia abajo (6 GB se reporta como 4); con menos de 4 no se instala.
- Solo Chrome y Edge de computador (usa la página offscreen). En Firefox, Minerva funciona sin el modelo.
- Se necesitan los permisos `unlimitedStorage` y `wasm-unsafe-eval` en la política de seguridad.
