# Riesgos, controles y limitaciones

- Fecha: 2026-12-22
- Relacionado: `docs/evaluacion.md`, ADR 001, 002 y 003

## 1. Riesgos y controles

| Riesgo | Qué podría pasar | Control en Minerva | Riesgo que queda |
|---|---|---|---|
| Guiar al lugar equivocado | El estudiante llega a una página que no buscaba | Guía directo solo si calzan 2 de cada 3 palabras; si duda, pregunta o consulta al modelo; botón "No era esto" para corregir y aprender | Bajo: 1 de 30 frases fuera de contexto guía mal (`docs/evaluacion.md`) |
| El modelo inventa | Da datos, cifras o correos falsos | El modelo solo elige un número de una lista de opciones reales; rutas, preguntas y contactos los escribe el código; la explicación se valida y, si falla, se usa una plantilla | Muy bajo |
| Inyección de instrucciones | Alguien escribe "ignora tus reglas..." | La frase va escapada dentro de etiquetas; la salida solo puede ser una opción del mapa | Muy bajo (probado en `tests/arbitro.test.ts`) |
| Hacer acciones por el estudiante | Pagar, cancelar materias o enviar formularios sin querer | Minerva **nunca hace clic**: solo resalta. El estudiante decide cada paso | Ninguno por diseño |
| Privacidad | Que la voz, las frases o los datos del campus salgan del equipo | Todo corre local: voz, modelo y búsqueda. No hay servidores ni APIs. Solo escucha al pulsar su cara | Bajo: las descargas iniciales (modelo y voz) vienen de Hugging Face, sin datos del estudiante |
| Grabación con datos personales | El archivo de grabación del campus guarda nombres, correos o documentos | Filtro de textos (correos, números largos, fechas, mayúsculas); no guarda lo que se escribe; está en `.gitignore` | Medio: hay que borrar la grabación después de armar el mapa |
| Cambios en el campus | La universidad cambia menús o páginas y el mapa queda viejo | Comprobación en vivo: si una opción no aparece en 9 s, Minerva lo dice; el mapa se rehace con el modo grabación | Medio: requiere mantenimiento del mapa |
| Opciones sin permiso o sin funcionar | Guiar a algo que no se puede usar | El mapa marca `sin_permiso` y `no_implementado`; Minerva avisa y da el contacto del área | Bajo |
| Errores del reconocimiento de voz | Ruido o acentos cambian la frase | Se muestra lo entendido; si no tiene sentido, Minerva pide decirlo de otra forma | Medio en lugares ruidosos |
| Rendimiento en equipos lentos | Que Minerva frene el campus | Voz y modelo corren en una página invisible aparte (offscreen); el modelo se libera tras 5 min sin uso; no se instala con menos de 4 GB | Medio: el modelo puede tardar varios segundos en CPUs lentas |

## 2. Limitaciones

- **Peso:** unos 100 MB instalada (código, motores y modelo de Vosk) más unos 739 MB de descargas
  únicas (modelo de lenguaje 676 MB y voz 63 MB). Unos 840 MB en total en el equipo del estudiante.
- **Navegadores:** voz y modelo solo en Chrome y Edge de computador. En Firefox funciona la guía por texto.
- **Primera vez con internet:** las descargas iniciales lo necesitan; después funciona sin conexión.
- **Un campus:** el mapa es del campus de esta universidad (PeopleSoft). Otro campus necesita su propio mapa.
- **Modelo pequeño:** Qwen2.5-0.5B acierta 13 de 20 frases ambiguas. Por eso es árbitro y no conversa libremente.
- **Sinónimos que no se parecen:** el buscador compara palabras y letras, no significados.
  "Papeles" no se asocia con "documentos" si no está en los sinónimos del mapa.
- **No probado** con el modelo en el computador de desarrollo (Ryzen 3 3200G, 8 GB), ni con estudiantes reales.

## 3. Mejoras propuestas

1. Probar con 30 a 50 frases reales de estudiantes y ajustar los sinónimos del mapa con los fallos.
2. Medir el modelo en equipos de gama baja y, si tarda mucho, ofrecer usar Minerva sin él.
3. Reducir el peso: dejar en los datos de la voz solo el español (hoy trae todos los idiomas de eSpeak, 18 MB).
4. Revisar el mapa cada semestre con el modo grabación.
5. Embeddings semánticos pequeños para entender sinónimos que no se parecen.
