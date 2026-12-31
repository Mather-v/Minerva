# ADR 003: Voz natural con Piper

- Fecha: 2026-12-18
- Estado: aceptada
- Completa: ADR 001 (extensión local y open source)

## Contexto
Minerva hablaba con meSpeak (eSpeak compilado a JavaScript). Es liviano e instantáneo, pero arma la voz con
reglas fonéticas y suena robótica. La regla del proyecto es que todo sea open source y corra en el equipo
del estudiante.

## Opciones consideradas
| Opción | A favor | En contra |
|---|---|---|
| Ajustar meSpeak (tono, velocidad) | Sin peso extra, instantáneo | Sigue sonando robótica |
| **Piper** (red neuronal VITS, MIT) | Voz natural, voces femeninas en español, corre local en CPU | Unos 34 MB de motor y 63 MB de voz; 1 a 1,4 s por frase |
| Kokoro-82M (Apache 2.0) | Muy natural | Más pesado (más de 80 MB) y pocas voces en español |
| Voces del sistema (Edge "Natural") | Muy naturales, sin peso | No son open source y funcionan en línea: rompen la ADR 001 |

## Decisión
- **Piper**, con la voz **es_MX "claude"** (calidad alta, Apache 2.0, femenina, tono medido de unos
  190 Hz). Español latinoamericano, más cercano al de Colombia que las voces de España.
- **Motor:** piper-tts-web (MIT) con onnxruntime-web (WebAssembly) y piper_phonemize (eSpeak-ng, para pasar
  el texto a fonemas). Van dentro de la extensión, porque una extensión MV3 no puede cargar código de internet.
- **Instalación:** la voz se descarga una vez desde Hugging Face en la misma página que el modelo de lenguaje,
  y queda en el almacenamiento privado de la extensión. Esa página tiene un botón "Escuchar la voz".
- **Respaldo:** mientras la voz no esté descargada, o si falla, Minerva habla con meSpeak.
- **Un solo hilo:** las páginas de la extensión no están aisladas (`crossOriginIsolated`), así que
  onnxruntime se colgaba esperando varios hilos. Se fija en 1 hilo.

## Consecuencias
- La extensión pesa unos 34 MB más y hay 63 MB más de descarga inicial.
- Cada frase tarda 1 a 1,4 s en prepararse antes de sonar.
- En `npm run dev`, Vite no debe pre-empaquetar onnxruntime-web (ver `wxt.config.ts`): si lo hace, el motor
  no encuentra sus archivos y Minerva vuelve a la voz robótica.
- Se mantiene meSpeak (5 MB) solo como respaldo.
