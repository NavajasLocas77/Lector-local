# Plan de construcción en Next.js: Lector Local PDF

> **Estado:** Borrador pendiente de aprobación. **No se ha escrito código todavía.**
> **Diseño fuente:** Exportación de Google Stitch (`diseño.zip`) — 5 pantallas + sistema de diseño `lector_local_pdf_sistema_de_dise_o.md`.
> **Contexto previo:** [informe-editor-pdf.md](./informe-editor-pdf.md) · [plan-editor-pdf.md](./plan-editor-pdf.md)

---

## 1. Arquitectura propuesta (Next.js + Procesamiento 100 % local para PDFs)

- **Framework:** **Next.js (App Router) + TypeScript + Tailwind CSS** en una carpeta limpia (por ejemplo `d:\Curso antigravity\lector-local-pdf\`).
- **Separación clara entre cliente y servidor:**
  - **En tu navegador (100 % local y privado):** Apertura de PDFs, visor rápido, búsqueda instantánea, anotaciones incrustadas dentro del PDF, organización de páginas, compresión en 3 niveles, firma visual, autoguardado (OPFS + IndexedDB) y caché offline. **Tus PDFs no se suben a ningún servidor** para ninguna de estas funciones.
  - **En el servidor de Next.js (`/api/asistente`):** Solo la parte del **asistente de estudio con IA**, usando variables de entorno (`.env.local`, **nunca** guardando claves en el código ni en GitHub). Solo recibe el texto/pregunta que tú decidas enviarle explícitamente.

---

## 2. Fidelidad al diseño de Google Stitch (y pulido con `design-taste-frontend`)

Respetaremos exactamente el sistema de diseño exportado:

- **Colores:**
  - Índigo académico `#20398F` (claro) / `#B7C4FF` (oscuro).
  - Fondos neutros suaves: `#FBF8FF` / `#F4F2FB` (claro), `#121319` / `#1A1B21` (oscuro, sin negro puro) y `#F4ECD8` / `#EBE1C8` (sepia cálido para leer sin fatiga).
  - 5 colores pastel para subrayado, resaltado y notas: amarillo `#FEF08A`, verde `#BBF7D0`, azul `#BFDBFE`, rosa `#FBCFE8` y naranja `#FED7AA`.
  - Estados: éxito `#1B7A4B`, advertencia `#9A5B00`, error `#BA1A1A`.
- **Tipografías (cargadas con `next/font/google` para rendimiento óptimo):**
  - **Red Hat Display** para encabezados y títulos de modales.
  - **Commissioner** para interfaz y textos.
  - **Reddit Mono** (`tabular-nums`) para contadores de página, zoom y peso de archivos.
- **Estructura y proporciones:**
  - Barra superior delgada de `48px`.
  - Barra compacta de anotaciones debajo (con selector de mano/texto, resaltar, subrayar, nota adhesiva, dibujo libre, 5 muestras de color, borrador, deshacer/rehacer y botón **Firmar**).
  - Panel lateral izquierdo desplegable de `260px` en escritorio (se convierte en panel superpuesto en tableta y móvil).
  - Bordes redondeados (`8px` botones/inputs, `12px` tarjetas/miniaturas, `16px` modales y zona de carga, `9999px` chips y selectores de modo).
  - Transiciones discretas (`100ms` en controles, `220ms` al abrir paneles/modales, respetando *movimiento reducido*).
- **Pulido extra (criterio `design-taste-frontend`):**
  - Todos los datos mostrados en pantalla serán **reales** (cero pesos de archivo inventados o porcentajes falsos: al comprimir se calcula el peso real antes y después).
  - En móvil (`390px`–`430px`): botones táctiles cómodos, sin desbordamiento horizontal y respetando la barra inferior del diseño (`Páginas`, `← X / Y →`, `Buscar`).
  - Navegación con teclado (Esc para cerrar modales, flechas para cambiar de página, Ctrl/Cmd+F para buscar, Ctrl/Cmd+Z para deshacer) y foco visible.
  - Integración limpia del **Asistente** (no venía en Stitch): un botón discreto en la barra superior que abre un panel lateral derecho con los mismos colores y tipografías del diseño, sin recargar la pantalla de lectura.

---

## 3. Pantallas exactas a construir

1. **Inicio (sin archivo abierto):**
   - Zona grande para arrastrar/soltar PDF y botón **Abrir PDF**.
   - 3 accesos rápidos: **Unir PDFs**, **Comprimir PDF** y **Firmar PDF**.
   - Lista real de **Documentos recientes en este equipo** (guardados en OPFS + IndexedDB con nombre, peso, última vez leído y página exacta).
2. **Editor principal (escritorio):**
   - Barra superior (`48px`): botón panel lateral, nombre del archivo, **Abrir / Unir**, selector de página, controles de zoom, selector de modo lectura (claro / sepia / oscuro), chip **Guardado local · Offline**, botón **Asistente** y botón principal **Exportar / Descargar PDF**.
   - Barra de anotaciones completa.
   - Panel izquierdo con pestañas **Páginas** (miniaturas arrastrables, rotar, extraer/dividir, eliminar, **Añadir otro PDF**) y **Buscar** (búsqueda instantánea progresiva con fragmentos resaltados).
   - Visor central virtualizado (dibuja solo las páginas visibles + margen para aguantar libros de 600–900+ páginas).
3. **Editor adaptable (móvil y tableta):**
   - Barra superior compacta (panel, nombre, modo lectura, **Exportar**).
   - Barra de anotaciones deslizable y cómoda al tacto.
   - Barra inferior fija (`Páginas`, `← X / Y →`, `Buscar`).
   - Cajones deslizables para Páginas, Buscar y Asistente.
4. **Modal "Comprimir PDF":**
   - 3 tarjetas reales: **Sin pérdida**, **Equilibrado (Recomendada)** y **Máxima compresión** (con aviso claro de que el texto deja de ser seleccionable).
   - Barra visual y cálculo real de tamaño antes → después y porcentaje de ahorro.
5. **Modal "Firmar documento":**
   - 3 pestañas: **Dibujar**, **Subir imagen PNG** y **Escribir texto**.
   - Sección **Mis firmas guardadas** (persistidas localmente en IndexedDB para reusar con un clic).
   - Aviso honesto: *Firma visual (no incluye certificado criptográfico)*.
6. **Panel lateral "Asistente" (con servidor Next.js):**
   - Permite preguntar dudas sobre la página actual o un fragmento seleccionado (sin subir el archivo PDF completo).
   - Funciona con la clave configurada en `.env.local` (incluiremos `.env.example` documentado y `.gitignore` protegiendo `.env.local`).
   - Si no hay clave configurada, muestra un mensaje claro en español explicando cómo activarlo, sin romper el resto del editor.

---

## 4. Plan de construcción paso a paso

### Fase 1: Proyecto Next.js + Sistema de diseño + Pantallas base
- Crear la app Next.js (App Router, TypeScript, Tailwind CSS) y configurar `Red Hat Display`, `Commissioner`, `Reddit Mono` y todos los tokens de color (claro, oscuro, sepia y pastel) del sistema de diseño.
- Configurar soporte PWA básico y archivos locales de `pdfjs-dist` (`cmaps`, `standard_fonts`, `wasm`) en `public/pdfjs/` para uso sin internet.
- Construir la estructura visual fiel a Stitch para **Inicio**, **Editor escritorio**, **Editor móvil** y los **modales**.

### Fase 2: Visor veloz, búsqueda instantánea y guardado local
- Integrar `pdfjs-dist` en Web Worker con virtualización real (libera memoria gráfica al salir de pantalla) y capa de texto seleccionable alineada con HiDPI de Windows.
- Integrar **MiniSearch** en un Web Worker para indexación progresiva y búsqueda instantánea sin congelar la pestaña.
- Guardar el binario del PDF en **OPFS** y los metadatos/recientes/última página/índice de búsqueda en **IndexedDB** (`idb`).

### Fase 3: Anotaciones reales incrustadas dentro del PDF
- Implementar resaltado, subrayado, nota adhesiva y dibujo libre con los 5 colores pastel, borrador y deshacer/rehacer.
- Usar el motor aprobado (`@embedpdf/pdfium` o editor integrado de `PDF.js`) para guardar las anotaciones **dentro del archivo PDF estándar** (no solo encima de la pantalla).

### Fase 4: Organización visual de páginas
- Miniaturas bajo demanda con `IntersectionObserver`.
- Unir varios PDFs, reordenar arrastrando, rotar, eliminar y dividir/extraer rangos usando `@cantoo/pdf-lib`.
- Aviso claro si el documento original tiene marcadores (`/Outlines`) que no se copian automáticamente al dividir.

### Fase 5: Compresión real en 3 niveles y firma visual
- **Sin pérdida:** `qpdf-wasm` (~1.2 MB, Apache-2.0) en Web Worker.
- **Equilibrado:** Recompresión de imágenes JPEG internas (`/DCTDecode`) con Canvas API + `qpdf-wasm` manteniendo texto seleccionable.
- **Máxima compresión:** Renderizado por página a JPEG más liviano (con advertencia explícita).
- **Firma visual:** `signature_pad` + subida de PNG + firma de texto en cursiva, guardadas en IndexedDB y estampadas en la página con `@cantoo/pdf-lib`.

### Fase 6: Asistente con ruta de servidor (`/api/asistente`)
- Crear el endpoint en el servidor de Next.js leyendo la clave desde variables de entorno (`.env.local`) y archivo `.env.example` sin claves reales.
- Conectar el panel lateral **Asistente** para explicar o resumir el texto seleccionado o la página actual.

### Fase 7: Verificación completa (escritorio, móvil y producción)
- Ejecutar `npm run build` sin errores.
- Probar en navegador real tanto en **escritorio (Windows)** como en **móvil (390px)** verificando: visor con archivo real, búsqueda, anotaciones exportadas y abiertas en otro lector, organizar páginas, compresión real, firma visual, modo claro/sepia/oscuro y comportamiento sin internet.

---

## 5. Preguntas rápidas antes de empezar (para no suponer)

1. **Proveedor de IA del asistente:** ¿Qué servicio quieres usar en `/api/asistente` (por ejemplo **Gemini API**, **OpenAI** u otro) para dejar listas las variables de entorno correctas? *(No te pediré pegar la clave en el chat: la pondrás tú en `.env.local`.)*
2. **Motor de anotaciones:**
   - **Opción A (`@embedpdf/pdfium`):** permite crear, **editar y borrar** anotaciones que ya venían en PDFs externos.
   - **Opción B (editor de `PDF.js`):** más liviana, solo permite agregar anotaciones nuevas (no editar ni borrar notas viejas).
3. **Ubicación del proyecto:** ¿Lo creamos en `d:\Curso antigravity\lector-local-pdf\` o directo en `d:\Curso antigravity\`?
4. **¿Apruebas este plan para empezar con la Fase 1?**
