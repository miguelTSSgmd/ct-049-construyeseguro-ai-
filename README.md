<p align="center"><img src="https://raw.githubusercontent.com/AECODE-ConstruThon/correo-assets/main/encabezado-construthon.jpg" alt="ConstruThon: un edificio dibujado con letras y símbolos de código" width="100%"></p>

# Nombre de tu proyecto

> **ConstruThon 2026** · Equipo **CT-___** · _ConstruyeSeguro AI_
> ConstruyeSeguro AI entrega prediagnósticos tempranos, recomendaciones y presupuestos referenciales a partir de bocetos básicos para quienes construyen o amplían vivienda en Perú y Colombia.


## 1. Problema e impacto — criterio A (25 puntos)

- **El problema real:** En zonas urbanas y periurbanas de **Perú y Colombia**, una gran parte de la vivienda y las ampliaciones se realizan mediante autoconstrucción sin revisión técnica previa ni estimaciones claras de costo. Esto afecta directamente a familias y propietarios que levantan o modifican sus viviendas sin herramientas accesibles, exponiéndolos a distribuciones deficientes, sobrecostos imprevistos y riesgos estructurales antes de consultar a un especialista.
- **Para quién es:** Propietarios y familias que planifican construir o ampliar una vivienda básica, así como técnicos o maestros de obra que necesitan contrastar una idea inicial de distribución y costo antes de avanzar.
- **Qué cambia con ella:** Antes, la persona improvisaba medidas en papel o dependía de cálculos mentales sin claridad sobre posibles fallas básicas o presupuesto aproximado hasta que el gasto ya estaba en marcha. Con **ConstruyeSeguro AI**, arma un boceto básico en la aplicación web y obtiene en minutos alertas tempranas, recomendaciones de ajuste y un estimado referencial para decidir con mayor criterio antes de construir.

## 2. Cómo probar la solución — criterio B (25 puntos)

- **Enlace o canal de prueba:** `https://c0b6-38-25-95-110.ngrok-free.app/`
- **Acceso:** Acceso abierto de prueba sin credenciales.
- **Caso de uso principal, paso a paso:**
  1. Selecciona el país de referencia (**Perú** o **Colombia**) y define los ambientes básicos con sus medidas en el editor web en **Vue.js**.
  2. Ejecuta la validación del boceto para que el backend en **Express** calcule áreas y presupuesto referencial, y consulte a los modelos Gemini (`gemini-4-hydrogen` / `gemini-3.1-flash-lite`).
  3. Revisa en pantalla las alertas tempranas sobre distribución o dimensiones, las recomendaciones concretas de ajuste, el presupuesto referencial aproximado y la guía de siguientes pasos.
- **Qué hace la solución con la información:** No se limita a mostrar datos: **avisa** sobre posibles puntos críticos del boceto, **recomienda** ajustes prácticos en el diseño o alcance, y **guía una decisión** concreta (modificar el plano, planificar por etapas o solicitar revisión profesional) antes de comprometer recursos.
- **Ejecución local (opcional):**
  - Frontend (**Vue.js**): instalar dependencias con `npm install` y ejecutar en desarrollo con `npm run dev` (configurando `server.allowedHosts` en `vite.config.js` si se expone mediante túnel externo).
  - Backend (**Express**): instalar dependencias con `npm install`, configurar las variables de `.env.example` (principalmente la clave de API de Gemini y puerto del servidor) e iniciar el servicio con `npm run start` o `node index.js`.

## 3. Uso de IA — criterio C (15 puntos)

| Herramienta o modelo | Para qué se usa | Dónde corre |
|---|---|---|
| **gemini-4-hydrogen, gemini-3.1-flash-lite** | Analizar los datos estructurados del boceto de plano básico, generar observaciones tempranas sobre distribución/criterios esenciales y redactar recomendaciones accionables junto con la lectura del presupuesto aproximado | **Parte de la solución** (invocado desde el backend en **Express** vía API) |
| **gemini-4-hydrogen** | Apoyo en el desarrollo del prototipo (diseño de interfaz en **Vue.js**, endpoints/lógica en **Express**, pruebas y estructuración técnica del proyecto) | **Apoyo para construirla** (entorno de desarrollo) |

- **Flujos de automatización o agentes:**
  1. **Extracción y estructuración del boceto:** Captura los ambientes, medidas, proporciones y ubicación básica (**Perú** o **Colombia**) dibujados por el usuario en el editor en **Vue.js** y los convierte en un formato estructurado.
  2. **Evaluación de criterios básicos y presupuesto referencial:** Aplica reglas base sobre dimensiones y distribución junto con ratios referenciales en **Express** para calcular áreas y un estimado económico aproximado.
  3. **Análisis y síntesis con el modelo:** Envía los datos estructurados del boceto y el estimado preliminar a los modelos configurados (`gemini-4-hydrogen` / `gemini-3.1-flash-lite`) para generar alertas tempranas comprensibles, recomendaciones concretas de ajuste y una guía de siguientes pasos antes de construir.
- **Cómo se verifica el resultado:**
  * **Origen trazable de cada dato:** Las áreas, dimensiones y el presupuesto aproximado provienen directamente de las medidas dibujadas por el usuario y de reglas/ratios explícitos del sistema; las observaciones y recomendaciones se generan a partir de esa estructura verificable, no de suposiciones libres.
  * **Comprobación directa en pantalla:** La persona contrasta cada alerta y cada partida referencial con su propio boceto visible en el editor, revisa los supuestos aplicados y puede modificar ambientes o medidas para recalcular y verificar el impacto al instante.
- **Quién decide al final:** La herramienta funciona como un **copiloto de prediagnóstico temprano** que fortalece el criterio humano, sin sustituir la decisión de la persona ni el trabajo de un especialista:
  * **Control en la persona:** El usuario (propietario, técnico o proyectista) evalúa las alertas y el presupuesto aproximado frente a su contexto real, y decide si ajusta el boceto en la plataforma, planifica la obra por etapas o detiene el avance para revisar el diseño.
  * **Respaldo al criterio profesional:** Los avisos y el presupuesto tienen carácter orientativo sobre un plano básico; cualquier definición estructural, aprobación normativa (**RNE** en Perú o **NSR-10** en Colombia) o ejecución en obra queda bajo responsabilidad de la persona y de los profesionales habilitados correspondientes.

## 4. Viabilidad — criterio D (10 puntos)

- **Costo de operación:** Basado en las tarifas vigentes de la API de Google (nivel Standard: `$0.25 / $1.50` por 1M tokens en `gemini-3.1-flash-lite` y `$1.50 / $7.50` en `gemini-4-hydrogen`), asumiendo un promedio de **~3,000 tokens de entrada y ~1,000 tokens de salida por validación** y **5 validaciones mensuales por usuario** sobre una arquitectura **Vue.js + Express**:
  * **Por validación:** entre **~$0.0023 USD** (`gemini-3.1-flash-lite`) y **~$0.012 USD** (`gemini-4-hydrogen`).
  * **Por 1 usuario/mes (5 validaciones):** entre **~$0.011 USD** y **~$0.060 USD** en consumo de IA.
  * **Por 100 usuarios/mes (500 validaciones):** entre **~$1.13 USD** y **~$6.00 USD** en IA, más un estimado de **~$5 a $15 USD/mes** de alojamiento ligero para el frontend en **Vue.js** y el servidor **Express**, situando el costo operativo total para 100 usuarios activos en torno a **~$6 – $21 USD/mes** (con costo `$0` en IA durante pruebas iniciales dentro del nivel gratuito de la API).
- **Límites:** La plataforma trabaja sobre **bocetos básicos** y entrega un **presupuesto referencial aproximado**. No realiza análisis estructural ni evaluación sísmica, no sustituye estudios de suelo ni revisión de especialistas, no otorga conformidad ni aprobación legal bajo **RNE (Perú)** o **NSR-10 (Colombia)**, y no entrega cotizaciones cerradas ni precios de mercado en tiempo real. Puede arrojar alertas imprecisas si el boceto tiene medidas omitidas o ambiguas, o si el usuario asume que un prediagnóstico equivale a ingeniería definitiva.
- **Datos necesarios:** Para escalar con mayor precisión en **Perú y Colombia** necesita: parámetros estructurados del boceto (ambientes, medidas, distribución), criterios base de referencia por país/zona, y tablas de ratios de costos aproximados por partida o metro cuadrado en moneda local (**PEN** / **COP**). Provendrían de bases de referencia de costos constructivos locales actualizadas periódicamente, reglas de prevalidación revisadas por criterios técnicos y retroalimentación de pruebas reales.
- **Qué falta para un piloto:**
  1. **Ajustar parámetros locales y de costos:** Calibrar los supuestos del presupuesto referencial (en PEN y COP) y las alertas básicas del boceto para escenarios frecuentes de vivienda y ampliación.
  2. **Validar casos borde y calidad de salida:** Probar el flujo completo con distintos tipos de bocetos, revisar el comportamiento de la validación y del estimado ante entradas incompletas o atípicas, y estabilizar el despliegue.
  3. **Correr un piloto acotado con usuarios objetivo:** Probar la herramienta con propietarios, maestros de obra o técnicos en Perú y Colombia, midiendo qué tan claros son los avisos, recomendaciones y estimados para tomar decisiones iniciales.

## 5. Componentes reutilizados y licencias

| Componente | Origen y licencia | ¿Existía antes del 5 de diciembre? |
|---|---|---|
| **Vue.js** | [vuejs.org](https://vuejs.org/) — Licencia **MIT** | **Sí** |
| **Express** | [expressjs.com](https://expressjs.com/) — Licencia **MIT** | **Sí** |
| **SDK oficial de Google Gen AI** | [github.com/googleapis/js-genai](https://github.com/googleapis/js-genai) — Licencia **Apache-2.0** | **Sí** |
| **Editor de bocetos de plano, motor de prevalidación básica y calculadora de presupuesto referencial** | Desarrollo propio del equipo para este hackathon | **No** |

## 6. Equipo

| Nombre | Rol |
|---|---|
| **Miguel Quispe** (Ingeniero de Sistemas) | Diseño e implementación completa de la solución en **Vue.js** y **Express**, construcción del editor de bocetos, motor de prevalidación básica, estimador de presupuesto referencial, integración con los modelos Gemini y despliegue/pruebas. |
| **Sergio medina** (Ingeniería civil y normativa Colombia) | Conceptualización inicial del problema, aporte de criterio de ingeniería civil para encuadrar la prevalidación básica y el estimado referencial, y orientación sobre las referencias normativas y el contexto constructivo en Colombia (NSR-10). |

## 7. Demo 
https://c0b6-38-25-95-110.ngrok-free.app/