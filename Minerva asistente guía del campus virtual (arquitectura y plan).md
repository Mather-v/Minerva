# Minerva: asistente guía del campus virtual

Dec 5, 2026 ·

> **Estado al 22 de diciembre de 2026.** Este es el plan inicial (5 de diciembre). Lo construido cambió en algunos puntos, y esas decisiones están en `docs/adr/`:
> - **Modelo de lenguaje:** se agregó Qwen2.5-0.5B local como árbitro cuando el buscador duda (ADR 002).
> - **Voz:** para hablar se usa Piper, una voz neuronal; meSpeak quedó solo como respaldo (ADR 003).
> - **Avatar:** no tiene boca. Las expresiones salen de los ojos, la cara sigue el puntero y es el botón para hablar.
> - **Mapa:** `data/campus.json` se armó con el modo grabación sobre el campus real (PeopleSoft).
> - **Evaluación y riesgos:** en `docs/evaluacion.md` y `docs/riesgos-y-limitaciones.md`.

## Cómo usar este documento

Este documento es el plano del proyecto antes de escribir código. Propone una arquitectura, explica cada decisión y deja marcadas las que tomas tú.

- **Cada sección explica el porqué**, no solo el qué. Si un término no te queda claro, búscalo en el Glosario o déjame un comentario sobre la palabra.
- **Las decisiones marcadas con «Tu decisión»** no están cerradas. Te doy mi recomendación y mis razones, pero quiero que la discutas, la cuestiones o propongas otra.
- **Nada se construye hasta que validemos el plan juntas.** Tampoco toco el campus real ni uso tus credenciales sin tu permiso explícito.

Una idea guía todo el diseño: **el asistente señala, tú haces clic**. Minerva nunca navega por ti. Esto simplifica mucho la parte legal, técnica y de seguridad, como verás más abajo.

## Visión y requisitos

Minerva es un copiloto de navegación: entiende lo que quieres hacer (por voz o texto) y te marca, paso a paso, el siguiente enlace o botón a pulsar hasta llegar a tu objetivo.

**Ejemplo guía.** Dices «necesito el certificado de estudio». Minerva resalta *Gestión de trámites*; haces clic. En la página nueva resalta *Certificados*; haces clic. Luego resalta *Certificados de estudio* y te avisa de que llegaste.

### Requisitos funcionales

| Id | Requisito | Cómo lo cubrimos |
| --- | --- | --- |
| RF1 | Entrada por voz y por texto | Botón de micrófono con ondas y caja de texto |
| RF2 | Entender palabras ambiguas o informales | Búsqueda semántica con embeddings, y un LLM para los casos difíciles |
| RF3 | Elegir la intención más cercana | Ranking por similitud y pregunta de aclaración si hay empate |
| RF4 | Resaltar el siguiente elemento clicable | Overlay que dibuja un borde sobre enlaces de texto o botones |
| RF5 | Seguir al usuario entre páginas | Estado de la ruta guardado y detección de la página actual |
| RF6 | Avisar si una opción no existe o no tienes permiso | Nodos marcados como no disponibles en el mapa |
| RF7 | Avatar con ojos y boca que «habla» | Avatar SVG animado sincronizado con la voz |
| RF8 | Dictado de voz por parte del asistente al resaltar con color cada opcion | No se, el asistente interpreta la informacion y la trasmite en forma de voz |
| RF9 | Opcion de mutear al asistente | Boton de mutear al asistente |
| RF10 | El asistente se presenta o pregunta como puede ayudar, dice hola de manera predeterminada | Anadir opciones de presentacion predeterminada |

### Requisitos no funcionales

- **Rendimiento:** no ralentizar el campus. Meta inicial: menos de 50 KB de JavaScript cargado al abrir la página y nada de trabajo pesado en el hilo principal.
- **Responsive:** usable en móvil, tablet y escritorio.
- **Privacidad:** no guardar ni enviar contraseñas ni datos personales del campus.
- **Accesibilidad:** el resaltado debe verse bien en modo claro y oscuro, y leerse con lector de pantalla.
- **Robustez:** si el campus cambia su HTML, Minerva debe fallar con elegancia («no encuentro esa opción aquí») en lugar de resaltar algo equivocado.

## Glosario en lenguaje claro

Estos son los conceptos que vas a encontrar en todo el proyecto. Vuelve aquí cuando lo necesites.

| Concepto | Qué es, en una frase | Analogía |  |
| --- | --- | --- | --- |
| DOM | La estructura de la página en memoria: cada enlace, botón y texto es un nodo de un árbol | El plano de un edificio, habitación por habitación |  |
| Selector | Una "dirección" que identifica un elemento del DOM (por ejemplo, el enlace cuyo texto es "Certificados") | La dirección postal de una puerta |  |
| Extensión de navegador | Un pequeño programa que el navegador instala y que puede añadir cosas a las páginas que visitas | Unas gafas que le pones al navegador |  |
| Content script | La parte de la extensión que corre dentro de la página del campus y puede leer y marcar sus elementos | La mano de las gafas que señala cosas |  |
| Scraping | Leer páginas web con un programa para extraer su estructura o contenido | Fotocopiar el directorio de un edificio |  |
| Grafo | Un conjunto de nodos (páginas, opciones) unidos por aristas (clics) | Un mapa de metro: estaciones y líneas |  |
| Embedding | Una lista de números que representa el significado de un texto; textos parecidos quedan cerca | Coordenadas GPS del significado |  |
| Similitud coseno | La medida de qué tan cerca están dos embeddings | La distancia entre dos puntos del mapa |  |
| RAG | Buscar primero información relevante y dársela al modelo de lenguaje para que responda con ella | Un examen a libro abierto |  |
| LLM | Modelo de lenguaje grande (como Claude) que entiende y genera texto | Un experto muy leído al que consultas |  |
| Intención | Lo que el usuario realmente quiere lograr, aunque lo diga de muchas formas | "Necesito el papel de que estudio aquí" = certificado de estudio |  |
| STT | Speech-to-Text: convertir voz en texto | Un taquígrafo |  |
| TTS | Text-to-Speech: convertir texto en voz | Un locutor |  |
| Visemas | Formas de la boca asociadas a sonidos, usadas para animar al hablar | Las bocas de los dibujos animados |  |
| Hilo principal | El único "carril" donde el navegador pinta la página y responde a clics; si lo ocupas, la página se traba | Una caja registradora con una sola fila |  |
| Web Worker | Un carril aparte para hacer cálculos sin trabar la página | Abrir una segunda caja |  |

## Integración con el campus

**Recomendación: una extensión de navegador (Chrome y Edge, Manifest V3) como producto, y un clon local del campus solo como entorno de pruebas.** La extensión trabaja sobre el campus real, con tu sesión ya iniciada, sin pedir credenciales y sin que la universidad tenga que instalar nada.

### Las cuatro opciones

| Opción | Cómo funciona | A favor | En contra | Veredicto |
| --- | --- | --- | --- | --- |
| Extensión de navegador | Un content script se carga en las páginas del campus, lee el DOM y dibuja el resaltado encima | Funciona sobre el sitio real y tu sesión; no necesita permiso técnico del campus; se distribuye fácil | Cada usuario la instala; si el campus cambia su HTML hay que ajustar selectores | **Producto principal** |
| Script inyectado (bookmarklet o userscript con Tampermonkey) | Un trozo de JavaScript que pegas o activas a mano en la página | Rapidísimo para prototipar | Se pierde al cambiar de página; difícil de distribuir; poco control de permisos | **Solo para experimentos de la fase 1** |
| Clon del campus con scraper | Copias la estructura del campus a tu propio sitio y pones el asistente ahí | Control total; ideal para probar sin tocar el original | Los usuarios no harían sus trámites ahí; se desactualiza; riesgo legal si copias contenido | **Solo como maqueta de pruebas, con estructura y sin datos reales** |
| Integración oficial (plugin del LMS) | La universidad instala Minerva como plugin dentro del campus (por ejemplo, un bloque de Moodle) | La mejor experiencia; sin instalar nada el usuario | Requiere aprobación y acceso de la universidad | **Meta a largo plazo, si la universidad se interesa** |

### Por qué la extensión

- **Se salta el problema de permisos del sitio.** Una extensión corre en tu navegador, con tus permisos. El campus no puede "bloquear asistentes" que solo leen la página que tú ya ves.
- **El patrón "señalar, no hacer clic" la mantiene segura.** Minerva no envía formularios ni navega sola, solo dibuja un borde.
- **Aísla el diseño.** El avatar y el resaltado viven dentro de un *Shadow DOM*, una burbuja de estilos que evita que el CSS del campus rompa el de Minerva y viceversa.
- **Tiene dos superficies posibles:** un widget flotante dentro de la página o el [panel lateral de Chrome](https://developer.chrome.com/docs/extensions/reference/api/sidePanel), disponible desde Chrome 114. El panel lateral no ocupa espacio del campus, pero en móvil no existe.

### La trampa del móvil

Chrome en Android no soporta extensiones. Para el requisito de responsive hay tres caminos: Edge en Android (su soporte de extensiones existe pero aún es limitado), Safari en iPhone con una extensión aparte, o la integración oficial a futuro. **Tu decisión:** ¿el móvil es prioridad para la primera versión o lo dejamos para después?

## Legal, permisos y ética

**Conclusión: la extensión que solo resalta es de bajo riesgo; el scraper es lo delicado y solo lo haremos con permiso, sobre la estructura de menús y nunca sobre datos personales.** Esto es orientación técnica, no asesoría legal. Antes de publicar, conviene confirmarlo con la oficina de TI o jurídica de la universidad.

### Normas a tener en cuenta (Colombia)

| Norma | Qué dice, en corto | Cómo nos afecta |
| --- | --- | --- |
| [Ley 1581 de 2012](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981) (protección de datos personales) | Tratar datos personales exige autorización del titular y una finalidad clara | Minerva no debe leer, guardar ni enviar notas, documentos, nombres ni códigos de estudiantes |
| Ley 1273 de 2009 (delitos informáticos), artículo 269A | Castiga el acceso a un sistema informático sin autorización o por fuera de lo acordado | Un scraper que entra de forma automatizada podría ir "más allá de lo acordado" si los términos de uso lo prohíben |
| Ley 23 de 1982 (derechos de autor) | Protege obras y contenidos | No copiamos contenidos del campus (textos, materiales, logos) a un clon público |
| Términos de uso y reglamento del campus | Cada universidad define qué se permite | Hay que leerlos: muchos prohíben la automatización o compartir accesos |

### Reglas que propongo para el proyecto

1. **Leer, no actuar.** Minerva no hace clics, no envía formularios y no descarga nada por ti.
2. **Cero credenciales.** Nunca pedimos ni guardamos usuario o contraseña. La extensión usa la sesión que tú ya abriste.
3. **Solo estructura.** El mapa guarda nombres de menús, URLs sin parámetros personales y selectores. Nada de contenido de cursos ni datos tuyos.
4. **Mapeo con permiso y a mano primero.** En vez de un robot recorriendo todo el campus, empezamos con un "modo grabación": tú navegas normalmente y la extensión anota la ruta. Es más lento, pero es tu propia navegación.
5. **Si hay scraper, que sea educado.** Solo con autorización escrita, respetando `robots.txt`, a baja velocidad (por ejemplo, una página cada pocos segundos) y fuera de horas pico.
6. **Pedir permiso a la universidad antes de publicar.** Una carta corta a TI explicando qué hace Minerva suele abrir puertas, incluso a la integración oficial.

**Tu decisión:** ¿quieres que redactemos juntas esa carta a TI como parte de la fase 0?

## Arquitectura general

**Minerva tiene seis piezas dentro de tu navegador y solo dos fuera: el campus real y un backend mínimo para el LLM.** El mapa del campus es la pieza central (resaltada).

&#91;embedded content: Arquitectura de Minerva · 8 piezas\]

### Recorrido de una petición

1. Dices "necesito el certificado de estudio". La pieza de voz lo convierte en texto y lo pasa al widget.
2. El widget envía la frase al service worker, el "director de orquesta" de la extensión.
3. El worker de intención compara la frase con los nodos del mapa y devuelve `certificados-estudio`. Solo si duda, el service worker consulta al LLM a través del backend.
4. Con el grafo, el service worker calcula la ruta desde la página actual: Gestión de trámites, Certificados, Certificados de estudio.
5. El content script busca "Gestión de trámites" en la página y dibuja el borde. El avatar te lo dice en voz alta.
6. Tú haces clic. Al cargar la nueva página, el content script avisa en qué nodo estás y se resalta el siguiente paso, hasta llegar.

Si haces clic en otra cosa, Minerva recalcula la ruta desde donde estés, como un GPS.

## Mapa de navegación como grafo

**El corazón de Minerva no es la IA, es el mapa.** La IA solo decide *a dónde* quieres ir; el grafo dice *por dónde* se llega. Si el mapa es bueno, el asistente funciona aunque la IA sea sencilla.

### Cómo se modela

- **Nodo = una opción o página** del campus: "Gestión de trámites", "Certificados", "Certificados de estudio".
- **Arista = un clic** que lleva de un nodo a otro.
- **Nodo objetivo = una meta útil** para el usuario (descargar un certificado, ver notas, subir una tarea). Solo estos se buscan con IA.
- Como el menú es casi un árbol, la ruta se encuentra con una búsqueda en anchura (BFS) desde la página actual. Es un algoritmo clásico, rápido y sin IA.

### Ejemplo de un nodo (formato JSON)

```json
{
  "id": "certificados-estudio",
  "label": "Certificados de estudio",
  "sinonimos": ["constancia de estudio", "papel de que estudio aquí"],
  "descripcion": "Descargar el certificado que acredita que eres estudiante activo",
  "padre": "certificados",
  "url_patron": "/tramites/certificados/*",
  "localizador": { "texto": "Certificados de estudio", "rol": "link", "css_respaldo": "a[href*='estudio']" },
  "es_objetivo": true,
  "estado": "disponible"
}
```

### Decisiones de diseño del mapa

| Problema del campus | Solución en el grafo |
| --- | --- |
| Muchas opciones son texto clicable, no botones | El `localizador` busca por texto visible y rol accesible (enlace, botón), no por apariencia |
| El HTML puede cambiar | Varios localizadores en orden: texto exacto, luego texto aproximado, luego selector CSS de respaldo |
| Opciones sin permiso o sin funcionalidad | Campo `estado`: disponible, sin permiso, no implementado. Minerva avisa en lugar de guiar a un callejón sin salida |
| La misma opción se alcanza por varios caminos | Se guardan todas las aristas; BFS elige la ruta más corta |
| Menús desplegables ocultos | Un nodo puede pedir primero "abre este menú" como paso intermedio |

### Cómo se construye el mapa

1. **Modo grabación** (recomendado para empezar): navegas con la extensión activa y esta anota cada clic como arista.
2. **Edición a mano** del JSON para añadir sinónimos y descripciones. Aquí tu conocimiento del campus vale oro.
3. **Scraper autorizado** (opcional): recorre los menús y propone nodos que tú revisas.

El mapa se guarda como un archivo JSON versionado en el repositorio. Para un campus de unos cientos de opciones no hace falta una base de datos de grafos como Neo4j.

## Comprensión de intención

**Recomendación: un enfoque híbrido en cascada.** Primero lo barato y rápido (embeddings, en tu navegador); solo si hay duda, un LLM que elige entre opciones reales del mapa. Así cumplimos "palabras ambiguas" y "la intención más cercana" sin pagar un LLM en cada consulta.

### Por qué no usar solo un LLM

- **Puede inventar opciones** que no existen en el campus (alucinar). Con el mapa, solo puede elegir entre nodos reales.
- **Latencia y costo:** cada consulta a un LLM tarda alrededor de un segundo y cuesta dinero. Los embeddings locales tardan milisegundos y son gratis.
- **Privacidad:** lo que se queda en el navegador no viaja a ningún servidor.

### La cascada, paso a paso

1. **Normalizar el texto:** minúsculas, quitar tildes y palabras vacías ("quiero", "necesito", "el"). Corrige errores comunes.
2. **Coincidencia aproximada (fuzzy):** si escribes "certifcado", lo empareja con "certificado" por parecido de letras. Sirve para errores de tipeo.
3. **Embeddings y similitud coseno:** convertimos tu frase en un vector y la comparamos con los vectores de todos los nodos objetivo (nombre, sinónimos y descripción). Esto entiende *significado*: "constancia de que estoy matriculada" queda cerca de "Certificados de estudio" aunque no comparta palabras.
4. **Decidir con umbrales:**
   - Puntaje alto y clara ventaja sobre el segundo: vamos directo.
   - Puntajes parecidos entre 2 o 3 opciones: preguntamos "¿te refieres a A o a B?".
   - Puntaje bajo: pasamos al LLM.
5. **LLM como árbitro (esto es el RAG):** le damos tu frase y los 5 nodos más parecidos, con sus descripciones. Le pedimos que devuelva el `id` de uno, o que formule una pregunta de aclaración. Nunca puede devolver algo fuera de esa lista.

### Opciones de modelos

| Pieza | Opción recomendada | Alternativa | Comentario |
| --- | --- | --- | --- |
| Embeddings | Modelo multilingüe pequeño (familia e5 o MiniLM) corriendo en el navegador con Transformers.js | API de embeddings en la nube | Los vectores de los nodos se calculan una vez, al construir la extensión; solo tu frase se calcula en vivo |
| Dónde corre | Web Worker, cargado solo al abrir Minerva | Servidor propio | Así no se traba la página |
| LLM árbitro | Un modelo rápido y económico (por ejemplo, Claude Haiku) | Modelo local pequeño | La clave de la API va en un backend propio, nunca dentro de la extensión |
| Base vectorial | Un arreglo en memoria | pgvector, Pinecone | Con cientos de nodos, comparar todos tarda menos de 1 ms; una base vectorial sería exceso |

### Cómo sabremos si funciona

Crearemos un **set de evaluación**: unas 100 frases reales ("el papel de notas", "dónde subo el taller") con su nodo correcto. Cada cambio se mide contra ese set con una métrica simple: porcentaje de aciertos en el primer intento. Este hábito es lo que separa un prototipo de un producto de IA serio.

**Tu decisión:** ¿te animas a escribir tú las primeras 30 frases de prueba? Nadie conoce mejor que tú cómo hablan los estudiantes.

## Voz: STT y TTS

**Recomendación: empezar con las APIs de voz que ya trae el navegador (Web Speech API), gratis y sin servidor, y dejar preparada una "interfaz de voz" para cambiar a un servicio en la nube si la calidad no alcanza.** Ese enchufe intercambiable es un patrón de arquitectura clave: el resto de Minerva no sabe quién transcribe.

### Entrada de voz (STT)

| Opción | Costo | Calidad en español | Privacidad | Peso en la página |
| --- | --- | --- | --- | --- |
| Web Speech API `SpeechRecognition` (Chrome, Edge) | Gratis | Buena | Por defecto el audio va a servidores del navegador; Chrome está incorporando [reconocimiento en el dispositivo](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally) (`processLocally`), aún experimental | Mínimo |
| Whisper en el navegador (Transformers.js) | Gratis | Buena con modelos medianos | Total, nada sale del equipo | Alto: descarga de decenas a cientos de MB y uso intenso de CPU |
| STT en la nube (por ejemplo, Whisper por API, Deepgram, Google) | Pago por minuto | Muy buena | El audio va al proveedor | Mínimo, pero necesita backend |

### Salida de voz (TTS)

| Opción | Costo | Naturalidad | Ayuda a mover la boca |
| --- | --- | --- | --- |
| Web Speech API `speechSynthesis` | Gratis | Varía según el sistema; a veces robótica | Da eventos por palabra (`onboundary`), suficiente para una boca simple |
| TTS en la nube con visemas (por ejemplo, Azure Speech) | Pago por carácter | Muy natural | Envía la forma de boca exacta en cada instante |
| TTS en la nube que devuelve audio (ElevenLabs, OpenAI y otros) | Pago por carácter | Muy natural | Medimos el volumen del audio y abrimos la boca según él |

### Un detalle que muchos descubren tarde

Si el micrófono se pide desde el content script, el navegador muestra el permiso **a nombre del campus**, no de Minerva, y la universidad podría bloquearlo con sus políticas. La solución es capturar la voz desde una página propia de la extensión (el panel lateral o un *offscreen document*) y enviar solo el texto al content script.

**Tu decisión:** para la primera versión, ¿priorizamos costo cero (Web Speech) o una voz más natural pagando un servicio?

## Interfaz: resaltado, avatar y botón de voz

**Las tres piezas visuales se construyen con SVG, CSS y un poco de JavaScript, sin librerías pesadas.** Todo vive dentro de un Shadow DOM para no chocar con los estilos del campus.

### 1. El resaltado del siguiente paso

- **No tocamos el elemento del campus.** En vez de cambiarle el borde (lo que puede romper su diseño), dibujamos un marco flotante encima, en la posición exacta del enlace o botón (`getBoundingClientRect`).
- **Funciona igual para texto clicable y recuadros:** el marco se adapta al tamaño del elemento, sea un enlace de una línea o una tarjeta.
- **Lo hacemos visible sin molestar:** borde de 3 px con un color de alto contraste, una pulsación suave, y desplazamiento automático hasta el elemento si está fuera de pantalla.
- **Lo mantenemos en su sitio** si la página cambia de tamaño o hace scroll, con `ResizeObserver` y eventos de scroll limitados a un cuadro de animación.
- **Accesible:** respeta `prefers-reduced-motion` (sin pulsación para quien lo pida) y anuncia el paso con texto para lectores de pantalla.

### 2. El avatar con ojos y boca

Un SVG pequeño con una cara amable y cuatro estados:

| Estado | Ojos | Boca |
| --- | --- | --- |
| En reposo | Parpadean cada pocos segundos, a intervalos aleatorios | Sonrisa suave |
| Escuchando | Más abiertos, miran hacia el micrófono | Cerrada |
| Pensando | Miran hacia arriba | Línea recta, con tres puntos animados |
| Hablando | Normales | Cambia entre 4 o 5 formas (cerrada, entreabierta, abierta, "o", "e") |

La boca se mueve con lo que nos dé la voz: con `speechSynthesis` alternamos formas en cada palabra; con un TTS que entrega audio, abrimos más la boca cuanto más fuerte suena. Si más adelante quieres animaciones más ricas, herramientas como Rive permiten diseñarlas con máquinas de estados visuales.

### 3. El botón redondo con ondas

- Un círculo con el icono del micrófono. Al pulsarlo, empieza a escuchar.
- **Las ondas reaccionan a tu voz real:** usamos la Web Audio API (`AnalyserNode`) para medir el volumen del micrófono unas 60 veces por segundo, y con ese valor dibujamos anillos alrededor del círculo que crecen y se desvanecen.
- Las ondas se dibujan en un `canvas` o con variables CSS animadas por `transform`, que la tarjeta gráfica procesa sin trabar la página.
- Cuando dejas de hablar, las ondas se calman y el avatar pasa a "pensando".

**Tu decisión:** ¿quieres diseñar tú la cara del avatar (en Figma o en papel) y yo te enseño a convertirla en SVG animado?

## Rendimiento y diseño responsive

**Regla de oro: Minerva no cuesta nada hasta que la abres.** Al cargar el campus solo se inyecta un botón diminuto; el avatar, la voz y el modelo de embeddings se cargan cuando el usuario los pide.

### Presupuesto de rendimiento

| Medida | Meta | Cómo la logramos |
| --- | --- | --- |
| JavaScript al cargar la página | Menos de 50 KB | Carga diferida (lazy loading) de todo lo demás |
| Tiempo para mostrar el botón | Menos de 100 ms | Content script mínimo con `run_at: document_idle` |
| Bloqueos del hilo principal | Ninguna tarea de más de 50 ms | Embeddings en un Web Worker |
| Resaltar el siguiente paso | Menos de 200 ms tras cargar la página | Búsqueda del elemento por texto, con `MutationObserver` si el campus carga contenido tarde |
| Modelo de embeddings | Se descarga una vez | Guardado en la caché de la extensión |

### Prácticas clave

- **Observar, no sondear.** Usamos `MutationObserver` e `IntersectionObserver` para reaccionar a cambios, en lugar de revisar la página cada cierto tiempo.
- **Animar solo `transform` y `opacity`.** Son las propiedades que la tarjeta gráfica mueve sin recalcular la página.
- **Pausar cuando no se ve.** Si la pestaña está oculta, se detienen las animaciones y el micrófono.
- **Medir siempre.** Lighthouse y el panel Performance de Chrome DevTools, con y sin Minerva, para comprobar la diferencia.

### Responsive

- **Escritorio:** widget flotante en la esquina inferior derecha, que se puede mover; o panel lateral si lo prefieres.
- **Tablet y móvil:** el widget se convierte en una hoja inferior (bottom sheet) que ocupa el ancho de la pantalla y se pliega a solo el botón de voz.
- **El avatar escala** con unidades relativas (`rem`, `clamp()`) y el botón de voz mide al menos 48 px para dedos.
- **Container queries** de CSS: el widget se adapta al espacio que tiene, no solo al tamaño de la pantalla.
- Recordatorio: en móvil la limitación real son las extensiones, no el CSS (ver Integración con el campus).

## Estructura de carpetas

**Un monorepo: un solo repositorio con varios paquetes que comparten tipos y herramientas.** Cada carpeta tiene una sola responsabilidad, así puedes aprender y probar cada pieza por separado. Lenguaje propuesto: TypeScript (JavaScript con tipos, que atrapa errores antes de ejecutar).

```text
minerva/
├── docs/                     # Este plan, decisiones (ADR) y guías de aprendizaje
│   └── adr/                  # Un archivo por decisión: qué elegimos y por qué
├── apps/
│   ├── extension/            # La extensión de navegador (producto)
│   │   ├── manifest.json
│   │   ├── content/          # Corre dentro del campus: detecta página y resalta
│   │   ├── ui/               # Widget: avatar, botón de voz, chat (Shadow DOM)
│   │   ├── background/       # Service worker: estado de la ruta, mensajes
│   │   ├── offscreen/        # Captura de micrófono y voz
│   │   └── workers/          # Web Worker de embeddings
│   ├── api/                  # Backend pequeño: guarda la clave del LLM y llama al árbitro
│   └── campus-mock/          # Maqueta del campus para pruebas (solo estructura)
├── packages/
│   ├── nav-graph/            # Modelo del grafo, BFS, validación del JSON
│   ├── intent/               # Normalización, fuzzy, embeddings, umbrales
│   ├── voice/                # Interfaz de voz con adaptadores (Web Speech, nube)
│   └── shared/               # Tipos y utilidades comunes
├── data/
│   ├── graph/campus.json     # El mapa de navegación
│   └── eval/frases.jsonl     # Set de evaluación de intenciones
├── tools/
│   ├── recorder/             # Modo grabación para construir el mapa
│   ├── scraper/              # Solo si hay autorización
│   └── build-embeddings/     # Precalcula los vectores de los nodos
└── tests/                    # Pruebas de extremo a extremo con Playwright contra campus-mock
```

### Herramientas propuestas

| Para qué | Herramienta | Por qué |
| --- | --- | --- |
| Construir la extensión | WXT (sobre Vite) | Resuelve el manifiesto, la recarga en caliente y la compatibilidad Chrome, Edge y Firefox |
| Gestionar el monorepo | pnpm workspaces | Rápido y simple |
| Pruebas unitarias | Vitest | Se integra con Vite |
| Pruebas de navegador | Playwright | Simula a un usuario real sobre la maqueta |
| Backend | Hono o Express en Node | Pequeño, fácil de leer |

La carpeta `docs/adr/` es un hábito profesional: cada decisión importante queda escrita con su contexto. Dentro de seis meses sabrás por qué elegiste algo.

## Plan por fases

**Construimos de adentro hacia afuera: primero el resaltado sobre una maqueta, luego la IA, luego la voz, y solo al final el campus real.** Cada fase deja algo que funciona y que puedes mostrar, y no avanzamos sin pasar su puerta.

&#91;embedded content: Plan por fases · 6 fases y 5 puertas\]

No pongo fechas todavía: dependen de tus horas por semana (pregunta 8). Como referencia, con unas 8 horas semanales cada fase suele tomar entre 2 y 3 semanas.

**Cómo participas en cada fase:** tú escribes el código de al menos una pieza, yo reviso y explico; al cerrar la fase haces una demo corta y escribes en `docs/` lo que aprendiste.

## Decisiones pendientes y preguntas para ti

Estas respuestas cierran la fase 0. Puedes responder aquí mismo, con un comentario, o en el chat.

| # | Pregunta | Mi recomendación | Por qué importa |
| --- | --- | --- | --- |
| 1 | ¿Qué plataforma usa el campus: Moodle, Blackboard, Canvas, Brightspace o un desarrollo propio de la universidad? | Averiguarlo antes de todo (suele verse en el pie de página o en la URL) | Si es Moodle o Canvas, su HTML es predecible y hay documentación pública; también abre la puerta a un plugin oficial |
| 2 | ¿Minerva es solo para ti o para otros estudiantes? | Empezar para ti y abrirla después | Cambia el nivel de legal, soporte y privacidad |
| 3 | ¿El móvil entra en la primera versión? | No; primero escritorio | En móvil casi no hay extensiones |
| 4 | ¿Voz gratis (Web Speech) o voz natural pagada? | Gratis al inicio, con enchufe para cambiar | Define si necesitamos backend desde el día uno |
| 5 | ¿Tenemos presupuesto mensual para APIs? | Menos de 5 USD al mes basta para el árbitro LLM en pruebas | Define qué servicios en la nube son viables |
| 6 | ¿Me autorizas a mirar el campus contigo en el modo grabación, con tu sesión y tú al mando? | Sí, en la fase 1, sin guardar datos personales | Es como construimos el mapa real |
| 7 | ¿Escribimos la carta a TI de la universidad? | Sí, antes de publicar | Reduce el riesgo legal y puede dar acceso oficial |
| 8 | ¿Cuántas horas por semana le dedicarás y hay una fecha límite (por ejemplo, una entrega académica)? | Ajustamos las fases a tu ritmo | Define el alcance de cada fase |
| 9 | ¿Qué tanto sabes hoy de HTML, CSS, JavaScript y Git? | Ser honestas aquí ahorra tiempo | Así ajusto la profundidad de las explicaciones |

## Fuentes

- [chrome.sidePanel API, Chrome for Developers](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
- [SpeechRecognition.processLocally, MDN](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally)
- [Ley 1581 de 2012, Función Pública](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)
