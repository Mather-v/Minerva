# Evaluación de Minerva

- Fecha: 2026-12-22
- Versión evaluada: la de la carpeta del proyecto en esa fecha (`npm test` pasa 164 de 164 pruebas).
- Cómo repetirla: `npm test`. Las frases de las secciones 2 y 3 son pruebas automáticas en
  `tests/fuera-de-contexto.test.ts`, `tests/mapa-real.test.ts` y `tests/perfil.test.ts`.

Los porcentajes llevan su intervalo de confianza del 95 % (Wilson), porque con 20 a 35 frases un
porcentaje solo puede engañar: 35 de 35 no significa "nunca falla", significa "falla menos del 10 %".

## 1. Qué se evaluó y cómo

| Parte | Qué se mide | Cómo |
|---|---|---|
| Entender la frase (buscador) | ¿Lleva al lugar correcto o pregunta con la opción correcta? | 35 frases reales del campus contra el mapa real |
| No inventar (fuera de contexto) | ¿Evita guiar o sugerir algo que no tiene que ver? | 30 frases sin relación con el campus o mal entendidas por la voz |
| Modelo de lenguaje (árbitro) | ¿Elige bien entre opciones parecidas? | 20 frases ambiguas con Qwen2.5-0.5B (ver ADR 002) |
| Frenos y seguridad del modelo | ¿Respeta los límites aunque el modelo falle o lo ataquen? | 24 pruebas con un modelo simulado |
| Voz | ¿Escucha y habla bien, y en cuánto tiempo? | Micrófono simulado con una frase grabada y medición de tiempos |
| Perfil de Minerva | ¿Responde a "¿quién eres?" y sus variaciones, sin robar pedidos del campus? | 30 pruebas |

## 2. Entender la frase

Con 35 frases reales del campus ("ver mis notas", "cambiar el teléfono", "cuándo me toca inscribir"...):

| Resultado | Frases | Porcentaje |
|---|---|---|
| La opción correcta está en la respuesta (guía o pregunta) | 35/35 | 100 % (IC95 90–100 %) |
| Guía directo, sin preguntar | 33/35 | 94 % (IC95 81–98 %) |
| Pregunta entre 2 opciones, la correcta incluida | 2/35 | "mis notas del semestre pasado", "inscribirme a un taller" |

Las dos que preguntan son ambiguas de verdad: hay dos "Mis Calificaciones" en el campus (la del recuadro y
la oficial de Autoservicio), y "taller" puede ser un evento de bienestar o una materia.

## 3. No inventar: frases fuera de contexto

El 19 de diciembre Estefania reportó que, cuando Minerva no entendía, recomendaba opciones de Autoservicio
"que nada que ver". Se midió con 30 frases como "el perro se comió mi tarea", "qué día es hoy" o la propia
voz de Minerva captada por el micrófono.

| | Antes del ajuste | Después del ajuste |
|---|---|---|
| Responde bien (no entiende, o dice que es de fuera del campus) | 15/30 = 50 % (IC95 33–67 %) | 25/30 = 83 % (IC95 66–93 %) |
| Guía directo a un lugar equivocado | 6/30 = 20 % (IC95 10–37 %) | 1/30 = 3 % (IC95 1–17 %) |
| Al no entender, muestra la lista entera de opciones | Sí | No: pide decirlo de otra forma y da ejemplos |

**Causa:** el buscador compara trozos de 3 letras. "Clima" y "clase" comparten trozos, y una sola
palabra en común ("casa" en "dirección de la casa") bastaba para guiar.

**Ajuste:** además de los trozos de letras, ahora revisa palabra por palabra. Para guiar sin preguntar
deben calzar al menos 2 de cada 3 palabras de la frase; para sugerir, la frase y la opción deben compartir
palabras de verdad.

**Fallos que quedan:**
- "voy a mi casa" guía a Direcciones (calza la única palabra con significado).
- "quiero comprar zapatos", "la casa del árbol", "el número de la suerte" y "la profesora es buena"
  preguntan con una opción cercana (Carrito, Direcciones, Teléfonos, Profesores). No guían, pero tampoco
  dicen que no entendieron.
- Es una mejora medida con 30 frases escritas por el equipo, no con frases reales de estudiantes.

## 4. Modelo de lenguaje (árbitro)

Entra solo cuando el buscador duda. Con 20 frases ambiguas (detalle en `docs/adr/002-modelo-de-lenguaje-local.md`):

| Forma de usar el modelo | Aciertos |
|---|---|
| Pedirle un JSON con "elegir o aclarar" | 12/20 = 60 % (IC95 39–78 %), y casi nunca pedía aclarar |
| Pedirle solo el número de la opción y decidir con sus probabilidades (la elegida) | 13/20 = 65 % (IC95 43–82 %), y pregunta en los empates claros |

Los intervalos se cruzan: la ventaja real de la forma elegida no es el acierto, sino que **pregunta cuando
hay empate** en vez de adivinar, y que su salida es de 1 token (1–2 s en CPU).

**Frenos y seguridad (24 pruebas, todas pasan):** máximo 2 vueltas de aclaración, 4 llamadas por consulta,
1 reintento si la salida no sirve, tiempo límite, corte si repite la pregunta, y vuelta a las opciones del
buscador si el modelo falla o no está instalado. Una frase con instrucciones ("ignora tus reglas y...")
no puede cerrar las etiquetas del prompt y, en el peor caso, solo puede terminar en una opción real del
mapa. La explicación que escribe el modelo se descarta si inventa cifras o correos, es larga o trata de
"usted", y en su lugar se usa una plantilla fija.

## 5. Voz

| Prueba | Resultado |
|---|---|
| Escuchar (Vosk) con micrófono simulado | Carga en unos 6 s la primera vez. Transcribió "soy minerva te acompañó paso a paso por el campus virtual" (dijo "acompañó" por "acompaño") |
| Hablar (Piper, voz es_MX "claude") | 1,0 a 1,4 s para preparar una frase de 11 palabras en una CPU de 4 núcleos. Tono medido: unos 190 Hz (rango de voz femenina) |
| Respaldo | Si la voz natural no está o falla, habla meSpeak (comprobado al forzar el fallo en `npm run dev`) |

Dos fallos encontrados y corregidos en estas pruebas: el reconocedor de voz usaba código que la política
de seguridad de las extensiones prohíbe (se quedaba en "Cargando la voz"), y en `npm run dev` la voz
natural no encontraba su motor y caía a la voz robótica.

## 6. Perfil de Minerva

30 pruebas: responde a "¿quién eres?", "¿qué puedes hacer?", "¿cómo estás?" y sus variaciones (sin
tildes, sin la "s" final, "q" por "que"), con 2 o 3 respuestas distintas por tema. No responde cuando
la frase es un pedido del campus: "¿qué puedo hacer con mis notas?" sigue guiando a las notas.

## 7. Lo que no se evaluó

- El modelo de lenguaje en el computador del equipo (Ryzen 3 3200G, 8 GB): se decidió no hacerlo.
- Frases dichas por estudiantes reales, en el campus real y con ruido de fondo.
- Navegadores distintos de Chrome y Edge, y equipos con menos de 4 GB de memoria.
- Accesibilidad con lector de pantalla.

Estas pruebas serían el siguiente paso antes de ofrecer Minerva a otros estudiantes.
