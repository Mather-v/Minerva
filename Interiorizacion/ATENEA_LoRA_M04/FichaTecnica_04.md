# MISIÓN ATENEA 04 · DECISIÓN, EVALUACIÓN COMPARATIVA Y FICHA DEL ADAPTADOR LoRA
**Instituto Universitario Horizonte (IUH) | Especialización de Qwen/Qwen2.5-0.5B-Instruct en Lectura Fácil**

---

## 1. Memorando de Decisión y Preparación de Datos

### 1.1 Clasificación de la Necesidad y Línea Base Medida

* **Naturaleza del problema (Comportamiento y estilo, no conocimiento):** El acceso a hechos normativos verificables ya fue resuelto por la capa RAG (Misión 03). El requerimiento actual consiste en transformar el registro comunicativo del modelo (de lenguaje administrativo denso a lectura fácil en español), lo que constituye un problema de comportamiento y formato.
* **Justificación experimental desde la línea base:** En el laboratorio se midió el modelo base `Qwen/Qwen2.5-0.5B-Instruct` (494M parámetros, 1.98 GB en `float32`) sobre los 12 textos de prueba. En *Zero-shot* alcanzó apenas 8.33 % de cumplimiento de estilo (21.50 palabras/frase, 91.67 % de frases largas y legibilidad Szigriszt de 37.80). En *Few-shot* (3 ejemplos) mejoró a 50.00 % de cumplimiento (12.39 palabras/frase, Szigriszt 43.45), pero degradó la conservación de datos a 83.33 % (ej. en `S01` alteró *'quince días hábiles'* a *'diez días hábiles'*). Esto justifica evaluar un adaptador LoRA ligero para internalizar las reglas de estilo sin depender de ejemplos extensos en cada prompt.
* **Riesgos identificados y vigilancia:** El principal riesgo del ajuste fino en lectura fácil es sacrificar exactitud fáctica (omitir plazos o inventar condiciones al simplificar) y sobreajustar con un corpus pequeño (32 ejemplos). Se vigila mediante:
  1. Conjunto de validación separado (8 ejemplos).
  2. Métricas automáticas de conservación/adición de datos.
  3. Revisión humana obligatoria.

### 1.2 Guía de Estilo Verificable, Particiones y Auditoría de Datos

* **Guía de estilo y verificación:**
  * (a) Trato directo de *'tú'* al estudiante.
  * (b) Frases cortas de una sola idea (`<= 15` palabras/frase, verificable automáticamente).
  * (c) Vocabulario común sin jerga administrativa (indicador `jerga = 0` e índice `Szigriszt >= 60`).
  * (d) Fidelidad estricta de cifras, plazos y nombres de documentos sin agregar información nueva (verificable por extracción de entidades y revisión humana).
* **Particiones y auditoría de contaminación (32 / 8 / 12):** El corpus institucional (hash `1f1c8eda990dca4a`) se dividió en 32 ejemplos de entrenamiento (longitud media 172 tokens; 36 tokens de respuesta con pérdida enmascarando el prompt con `-100`), 8 de validación para seleccionar hiperparámetros y 12 de prueba intactos (`S01–S12`). La auditoría de 4-gramas confirmó 0 duplicados exactos entre *train* y *test*, y 0 textos de prueba con solapamiento `> 0.30` (máximo `0.15` en `S04` y `0.13` en `S10`).
* **Revisión crítica de defectos en el dataset:** Al auditar las parejas original/fácil se detectó un tamaño muestral reducido (32 ejemplos ficticios) con alta variabilidad en la longitud de salida y casos donde la simplificación extrema comprime cláusulas condicionales o fechas de corte; por ello se fijó `max_len=256` y se mantuvo la evaluación humana como filtro final.

---

## 2. Configuración del Entrenamiento, Curvas y Experimento Controlado

Se entrenó el adaptador principal (`lora_r8_atencion`) en CPU (`torch 2.14.1+cpu`, `peft 0.22.0`) con `r=8`, `alpha=16`, `dropout=0.05`, módulos de atención `['q_proj', 'k_proj', 'v_proj', 'o_proj']`, `lr=2e-4`, `batch=4`, 3 épocas y `semilla=42`. Esto representa 1,081,344 parámetros entrenables de 495,114,112 (0.218 %), generando un archivo de adaptador de 4.4 MB.

| Experimento | r | alpha | Épocas | Params Entrenables | Val Loss Ini -> Fin | Cumple Estilo | Tiempo y Lectura Técnica |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`lora_r8_atencion`** (Base elegida) | 8 | 16 | 3 | 1,081,344 (0.218 %) | `1.488 -> 1.193` (Ép1: `1.267` \| Ép2: `1.213`) | 83.3 % | 900 s. Descenso monotónico de *train* (`1.588->0.914`) y *val*; mejor época = 3 sin sobreajuste. |
| **`lora_r4`** (Variante controlada) | 4 | 8 | 3 | 540,672 (0.109 %) | `1.488 -> 1.228` (Ép1: `1.313` \| Ép2: `1.242`) | — (evaluado en val) | 865 s. Reducir `r` a la mitad empeora `val_loss` (`+0.035`) con ahorro mínimo de tiempo (`-3.9 %`). |

**Lectura honesta de las curvas:** En `lora_r8_atencion` la pérdida de entrenamiento descendió de `1.588` (época 1) a `0.985` (época 2) y `0.914` (época 3), acompañada por una reducción continua en validación (`1.488 -> 1.267 -> 1.213 -> 1.193`). Aunque no se observa sobreajuste en la curva, con solo 32 ejemplos de entrenamiento y 8 de validación una caída de pérdida no garantiza fidelidad semántica, lo que exige contrastar métricas automáticas y revisión humana en *test*.

---

## 3. Informe Comparativo sobre los Doce Textos de Prueba (S01–S12)

| Condición | Palabras / Frase | % Frases Largas | Legibilidad Szigriszt | Jerga | Conserva Datos (%) | Agrega Datos (%) | Cumple Estilo (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **A · Base zero-shot** | 21.50 | 91.67 % | 37.80 | 0.42 | 100.00 % | 0.00 % | 8.33 % |
| **B · Base few-shot** | 12.39 | 16.67 % | 43.45 | 0.25 | 83.33 % | 8.33 % | 50.00 % |
| **C · Adaptado (LoRA r=8)** | **9.83** | **0.00 %** | **63.91** | **0.25** | **91.67 %** | **8.33 %** | **83.33 %** |
| **Referencia humana** | 11.58 | 25.00 % | 67.05 | 0.00 | 100.00 % | 0.00 % | 83.33 % |

**Balance texto por texto frente a Base few-shot (12 textos):** El modelo adaptado LoRA **GANA** en 4 textos (`S01` [3 vs 2], `S03` [3 vs 2], `S07` [3 vs 2], `S08` [3 vs 1]), **EMPATA** en 7 textos (`S02`, `S04`, `S05`, `S06`, `S09`, `S10`, `S11`) y **PIERDE** en 1 texto (`S12` [1 vs 2]). En métricas globales alcanza 83.33 % de cumplimiento (igualando la referencia humana) y elimina por completo las frases largas (0.00 %).

### 3.1 Auditoría y Revisión Humana (Escala 0–2: Simplicidad, Fidelidad y Naturalidad)

La revisión humana de las salidas del modelo adaptado arroja promedios de **Simplicidad: 1.92 / 2.00 | Fidelidad: 1.42 / 2.00 | Naturalidad: 1.75 / 2.00**, revelando fallos críticos que las métricas automáticas pasaron por alto (puntaje automático `3/3` en `S01`, `S02` y `S03`):

| Texto | Automático | Simplic. | Fidelidad | Natural. | Hallazgo de Revisión Humana |
| :---: | :---: | :---: | :---: | :---: | :--- |
| **S01** | Gana (3 vs 2) | 2 | 1 | 1 | Conserva 15 días hábiles, pero *'no se les hará cargo'* distorsiona *'no serán tramitadas'*. |
| **S02** | Empate (3 vs 3) | 2 | 0 | 1 | **Fallo grave:** omite plazo (*'semana siguiente'*) e inventa *'se les paga'*. |
| **S03** | Gana (3 vs 2) | 2 | 1 | 2 | Omite *'con corte a fecha de expedición'* y agrega *'se expone solo al estudiante'*. |
| **S04** | Empate (3 vs 3) | 2 | 2 | 2 | Simplifica pasos de soporte técnico conservando datos sin inventar. |
| **S05** | Empate (3 vs 3) | 2 | 2 | 2 | Frases cortas y claras sobre préstamo y horarios de biblioteca. |
| **S06** | Empate (3 vs 3) | 2 | 2 | 2 | Mantiene fechas del calendario académico con trato directo de tú. |
| **S07** | Gana (3 vs 2) | 2 | 2 | 2 | Elimina jerga sobre asistencia manteniendo el porcentaje requerido. |
| **S08** | Gana (3 vs 1) | 2 | 2 | 2 | Explica protección de datos personales con claridad y fidelidad. |
| **S09** | Empate (2 vs 2) | 2 |