# FICHA TÉCNICA COMPARATIVA · DECISIÓN 01
**Selección de Arquitectura del Modelo para ATENEA | Instituto Universitario Horizonte (IUH) – Fase Piloto**

---

## 1. Necesidad

El Instituto Universitario Horizonte (IUH) recibe un alto volumen de correos electrónicos repetitivos sobre trámites académicos y tecnológicos (homologaciones, certificados de estudio, matrícula y acceso al portal), redactados de múltiples maneras por estudiantes y aspirantes. ATENEA debe automatizar la primera línea de orientación cumpliendo las condiciones operativas del piloto:

* **Idioma y dominio:** Comprensión y redacción natural en español sobre trámites del IUH, verificando la vigencia normativa de los documentos.
* **Control de calidad:** Capacidad estricta de abstención (reconocer cuando no dispone de información suficiente en lugar de inventar respuestas).
* **Infraestructura y presupuesto:** Recursos computacionales limitados (entorno tipo Colab), sin compra de hardware especializado ni compromisos financieros altos.
* **Privacidad y gobernanza:** Uso exclusivo de datos ficticios o anonimizados en esta fase, manteniendo control sobre el tratamiento de datos y licencias.

---

## 2. Evidencia Experimental (Resultados del Laboratorio)

A partir de las mediciones ejecutadas en el cuaderno del laboratorio con el modelo compacto local `google/flan-t5-small` (80M parámetros, `max_length=480`), se obtuvieron cuatro hallazgos empíricos que condicionan la decisión:

* **Fragmentación por tokenización en español:** Los tokenizadores entrenados mayoritariamente en inglés (SentencePiece/BPE) dividen las palabras en español con tildes y flexiones en múltiples sub-tokens (incrementando ~25 %–40 % el conteo frente al inglés), reduciendo la ventana efectiva para leer circulares vigentes.
* **Copia extractiva y bucles en modelo compacto:** Aunque `flan-t5-small` registró baja latencia (~1.5 s – 2.7 s), mostró fuertes limitaciones semánticas en español: ante instrucciones compuestas tendió a copiar literalmente los primeros caracteres del contexto (incluyendo normativa derogada de 2021) o a entrar en bucles de repetición bajo decodificación determinista (`do_sample=False`).
* **Efecto de la temperatura:** Fijar temperatura baja (`temperature = 0.0` / `do_sample = False`) eliminó la aleatoriedad y estabilizó respuestas ante paráfrasis, mientras que temperaturas altas (`> 0.7`) introdujeron variaciones léxicas riesgosas en textos normativos.
* **Costo vs. capacidad de abstención:** El costo monetario local es $0 USD, pero su capacidad para seguir reglas de abstención y formatos estructurados en español resulta insuficiente para un piloto real sin intervención constante.

---

## 3. Comparación Técnica de Alternativas

Se contrastan las dos alternativas viables para el piloto frente a las restricciones del IUH: **Opción A** (Modelo grande por API, p. ej., Gemini Flash / GPT-4o-mini) frente a **Opción C** (Modelo compacto local con pesos abiertos, p. ej., `flan-t5-small` / SLM < 3B). La **Opción B** (modelo intermedio 7B–14B) se descarta en esta etapa por requerir GPUs dedicadas (16–24 GB VRAM) y administración MLOps no permitidas en el piloto.

| Criterio | Opción A: Modelo Grande por API (Ej. Gemini Flash / GPT-4o-mini) | Opción C: Modelo Compacto Local (Ej. `flan-t5-small` / SLM < 3B) | Estado |
| :--- | :--- | :--- | :--- |
| **Calidad y abstención** | Alta comprensión contextual; distingue documentos vigentes vs. derogados y respeta reglas de abstención. | Baja a media; tiende a copia extractiva, truncamiento o bucles de repetición ante múltiples reglas. | Verificado (laboratorio) |
| **Dominio del español** | Fluido y nativo; interpreta paráfrasis coloquiales y terminología académica sin degradación. | Limitado en modelos < 1B entrenados en inglés; mayor fragmentación de sub-tokens en español. | Verificado (laboratorio) |
| **Infraestructura** | Nula en el IUH (inferencia en nube del proveedor); opera desde cliente ligero o Colab. | Requiere CPU/GPU local (RAM/VRAM limitada); latencia crece al ampliar el contexto. | Verificado (laboratorio) |
| **Costos del piloto** | Muy bajos o gratuitos vía capas Free Tier / pago por uso sin contratos fijos. | Costo de API $0 USD, pero demanda horas de ingeniería para ajustar prompts y cuantización. | Por verificar (volumen real) |
| **Privacidad y datos** | Datos viajan a servidores externos; viable en piloto con datos ficticios/anonimizados. | Control total *on-premise*; ningún dato sale de la red institucional. | Por verificar (términos API) |
| **Condiciones de uso** | Sujeto a límites de tasa (*rate limits*), disponibilidad del servicio y políticas del proveedor. | Autonomía total bajo licencias abiertas (Apache 2.0 / MIT), sin dependencia externa. | Por verificar (cuotas piloto) |

---

## 4. Selección Recomendada

Se recomienda adoptar la **Opción A** (Modelo grande/eficiente por API mediante capa gratuita o pago por uso bajo demanda, como Gemini Flash o equivalente) para ejecutar el primer piloto controlado de ATENEA, manteniendo la **Opción C** únicamente como línea base (*baseline*) de comparación en el cuaderno experimental.

---

## 5. Justificación Técnica

* **Cumplimiento inmediato en español y abstención:** La evidencia del laboratorio demostró que modelos compactos locales fallan al discriminar circulares vigentes frente a reglamentos derogados. Un modelo por API resuelve la comprensión de paráfrasis y el seguimiento estricto del Prompt Maestro sin entrenar desde cero.
* **Cero inversión en infraestructura y bajo costo variable:** Respeta la restricción de no adquirir servidores ni asumir compromisos financieros altos, operando dentro de cuotas gratuitas (*Free Tier*) o consumo marginal por token durante el piloto.
* **Privacidad controlada por diseño en el piloto:** Dado que en esta fase se emplea exclusivamente información ficticia o anonimizada, el procesamiento vía API externa no expone datos personales reales de estudiantes.

---

## 6. Riesgo Principal y Plan de Verificación

* **Limitación identificada (Privacidad y dependencia al escalar):** Aunque la Opción A es óptima para el piloto anonimizado, escalar a producción con datos reales de estudiantes implica riesgos de cumplimiento normativo (Ley 1581 de Protección de Datos en Colombia), variabilidad de costos ante picos de matrícula y dependencia de disponibilidad del proveedor.
* **Plan de verificación antes del cierre del piloto:**
  1. Auditar contractualmente que la API utilizada tenga desactivado el uso de prompts para entrenamiento (*Zero Data Retention*) antes de procesar datos reales.
  2. Registrar el consumo promedio de tokens por consulta en el cuaderno de pruebas para proyectar el costo mensual frente a un volumen de 1,000 correos semanales y evaluar una eventual arquitectura híbrida[cite: 6].