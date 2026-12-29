# Plan paso a paso: Editor de PDF gratuito universitario (Etapa 1)

> **Estado:** Borrador pendiente de aprobación. **No se ha creado ni modificado código todavía.**
> **Contexto previo:** [informe-editor-pdf.md](./informe-editor-pdf.md)

---

## 1. Objetivo de la primera versión (v1)

Construir una aplicación instalable en **Windows (PC/laptop)** —y usable también en otros dispositivos— que funcione **100 % en tu propio equipo**, sin subir archivos a ningún servidor, sin cuentas, sin marcas de agua y con costo **$0**.

En esta primera versión se incluyen las **4 funciones clave de uso diario**:
1. **Visor veloz y búsqueda instantánea** (preparado para libros de 600–900+ páginas).
2. **Anotaciones reales guardadas *dentro* del PDF** (resaltado, subrayado, notas y dibujo libre compatibles con otros lectores).
3. **Organización visual de páginas** (unir, dividir, reordenar, rotar y eliminar con miniaturas).
4. **Compresión y firma visual** (niveles claros de compresión y firma dibujada/imagen reutilizable).

---

## 2. Hallazgos técnicos clave (investigados antes de diseñar)

Gracias a la investigación técnica en paralelo, evitamos varios errores comunes antes de empezar:

- **Anotaciones reales que sí se ven en otros lectores:** Muchas herramientas solo "dibujan encima" del visor; al descargar el PDF, las notas desaparecen o no se pueden editar. Además, librerías simples como `pdf-lib` no generan la apariencia visual interna (`/AP`) que exigen muchos lectores e impresoras para mostrar subrayados y resaltados.
  - *Solución recomendada:* Usar un motor completo compilado para el navegador (como **PDFium en WebAssembly**, licencia permisiva MIT / Apache 2.0) o empezar con el editor nativo de `PDF.js` si en la v1 solo hace falta crear marcas nuevas (y pasar a PDFium cuando necesitemos editar/borrar anotaciones viejas ya guardadas).
  - *Alternativa descartada para v1:* `mupdf` y `ghostscript` en navegador usan licencia AGPL-3.0 (obligarían a abrir el código fuente o pagar licencia comercial) y pesan mucho más (`~10–25 MB`).
- **Compresión real sin servidor (con honestidad):** Reescribir el PDF con una librería básica **casi no reduce** archivos pesados llenos de fotos o escaneos.
  - *Solución realista en 3 niveles:*
    1. **Sin pérdida (estructural):** Limpia objetos sobrantes y empaqueta la estructura interna con `qpdf-wasm` (~1.2 MB, licencia Apache-2.0). Ideal después de unir o dividir archivos.
    2. **Equilibrado (reduce fotos manteniendo texto seleccionable):** Recomprime las imágenes JPEG internas desde el navegador y luego optimiza con `qpdf-wasm`.
    3. **Máxima compresión (solo escaneos):** Convierte cada página en imagen JPEG más liviana, **advirtiendo antes** que el texto dejará de ser seleccionable.
- **Firma visual vs. firma digital con certificado:**
  - En la v1 usaremos **firma visual** (dibujar la firma, subir imagen PNG o escribirla en estilo cursiva y estamparla en el PDF), indicando claramente en pantalla que **no** es una firma digital con certificado criptográfico.
  - Una firma con certificado (`.p12`/`.pfx`) queda como opción futura porque requiere certificados emitidos por entidades confiables para no mostrar alertas de "identidad desconocida" en otros lectores.
- **Libros grandes (600–900+ páginas) sin congelar la computadora:**
  - Solo se dibujan en pantalla las páginas visibles más 2–3 de margen arriba y abajo. Al salir de vista, se libera la memoria gráfica de inmediato.
  - La búsqueda corre en segundo plano (Web Worker) usando un índice progresivo (**MiniSearch**), así puedes buscar desde el primer segundo sin esperar a que termine de leer todo el libro.
- **Almacenamiento seguro sin perder apuntes:**
  - El archivo PDF binario se guarda en el espacio privado de archivos del navegador (**OPFS**), que soporta archivos grandes con mucha velocidad.
  - Tus metadatos, última página leída, notas e índice de búsqueda se guardan en **IndexedDB** para no reindexar el libro cada vez que lo abres.
  - Se evita `localStorage` para datos pesados (solo admite ~5 MB).
- **Instalable y sin internet en Windows (PWA):**
  - Con `vite-plugin-pwa`, incluyendo explícitamente en la caché local los archivos `.mjs`, `.wasm` y `.bcmap` de `PDF.js` (y subiendo el límite de caché a 5 MB) para que el programa funcione 100 % offline desde el primer uso.
- **Limitación conocida al organizar páginas:**
  - Al unir o dividir con `@cantoo/pdf-lib`, la calidad visual se mantiene intacta, pero los **marcadores/índices internos (`/Outlines`)** no se copian automáticamente. En la v1 lo advertiremos claramente al usuario cuando divida un archivo con índice; más adelante se puede añadir reconstrucción automática si hace falta.

---

## 3. Tecnologías propuestas (todas gratuitas y de código abierto)

- **Base de la app:** React + TypeScript + Vite (rápida, moderna y muy cómoda para evolucionar con IA).
- **App instalable offline (PWA):** `vite-plugin-pwa` (Workbox).
- **Visor y capa de texto:** `pdfjs-dist` (con worker propio y archivos `.wasm`, `cmaps` y fuentes locales para funcionar sin internet).
- **Búsqueda instantánea:** `MiniSearch` corriendo en segundo plano.
- **Unir / dividir / rotar / firma visual / recompresión de imágenes:** `@cantoo/pdf-lib` (fork mantenido y compatible de `pdf-lib`, licencia MIT).
- **Optimización y compresión estructural sin pérdida:** `qpdf-wasm` (~1.2 MB, Apache-2.0, en segundo plano).
- **Dibujo de firma visual:** `signature_pad`.
- **Anotaciones reales incrustadas:** Opción A (**recomendada si quieres editar y borrar notas ya guardadas en PDFs externos desde el inicio**): `@embedpdf/pdfium` (MIT / Apache 2.0). Opción B (más liviana para arrancar): editor integrado de `PDF.js` (`AnnotationEditorLayer` + `saveDocument()`), sabiendo que en v1 no edita notas viejas.
- **Almacenamiento local:** OPFS (archivos PDF) + IndexedDB con `idb` (metadatos, índice de búsqueda y autoguardado).

---

## 4. Plan de construcción paso a paso (por fases)

Cada fase termina con una prueba concreta que puedes verificar tú mismo en Windows antes de pasar a la siguiente.

### Fase 1: Base del proyecto y app instalable offline
- Crear la estructura del proyecto (React + TypeScript + Vite).
- Configurar el empaquetado como app instalable en Windows (`vite-plugin-pwa`) asegurando que los archivos internos del lector queden guardados para uso sin internet.
- Armar la interfaz limpia y cómoda (barra superior sencilla, panel lateral para miniaturas/búsqueda y área central de lectura, con modo claro/oscuro).
- *Cómo se comprobará:* Abrir en Edge/Chrome en Windows, instalarla como app, desconectar internet y comprobar que abre sin errores.

### Fase 2: Visor veloz y búsqueda instantánea
- Integrar el visor dibujando solo las páginas visibles + margen, liberando memoria al desplazarse y cancelando tareas atrasadas al hacer zoom rápido.
- Agregar capa de texto seleccionable (alineada con el escalado de pantalla de Windows).
- Implementar búsqueda instantánea progresiva en segundo plano (sin congelar la app) guardando el índice localmente.
- Integrar autoguardado local (OPFS + IndexedDB) para recordar el último archivo y la página exacta donde quedaste.
- *Cómo se comprobará:* Abrir un libro largo (500+ páginas), desplazarse rápido, buscar palabras, cerrar y volver a abrir sin perder la página ni esperar reindexación.

### Fase 3: Anotaciones reales guardadas dentro del PDF
- Integrar resaltado, subrayado, notas adhesivas y dibujo libre usando el motor elegido (Opción A o B).
- Garantizar que las coordenadas funcionen correctamente con zoom, pantallas de alta resolución en Windows y páginas rotadas.
- Guardar los cambios **dentro del archivo PDF estándar** (no solo encima de la pantalla).
- *Cómo se comprobará:* Subrayar, dejar una nota y dibujar en un PDF, descargarlo y abrirlo en otro lector (Edge, Chrome o visor de Windows) para confirmar que todo aparece en su lugar.

### Fase 4: Organización visual de páginas
- Mostrar panel de miniaturas bajo demanda (sin saturar la memoria).
- Permitir unir varios PDFs, dividir/extraer rangos, reordenar arrastrando, rotar y eliminar páginas.
- Avisar con claridad si el archivo original tiene marcadores/índices que podrían no conservarse al dividirlo.
- *Cómo se comprobará:* Unir 2 archivos, reordenar y rotar páginas, exportar y abrir el resultado verificando orden, nitidez y peso.

### Fase 5: Compresión en 3 niveles y firma visual
- Agregar los 3 modos de compresión (Sin pérdida con `qpdf-wasm`, Equilibrado recomprimiendo fotos internas sin dañar el texto, y Máxima compresión para escaneos con advertencia clara).
- Mostrar antes de guardar cuánto pesaba el archivo y cuánto pesa ahora.
- Integrar firma visual reutilizable (dibujada, imagen PNG o texto) guardada localmente para reusarla en segundos, con aviso claro de que es firma visual.
- *Cómo se comprobará:* Comprimir un PDF con fotos viendo la reducción real y que el texto siga siendo seleccionable en el modo equilibrado; firmar un documento, descargarlo y abrirlo en otro lector.

### Fase 6: Pruebas finales y pulido
- Probar todo sin conexión a internet en Windows (Edge y Chrome).
- Revisar consumo de memoria, fluidez con archivos grandes y manejo de errores claros en español (por ejemplo, si el archivo está protegido con contraseña o no hay espacio en disco).
- Dejar lista una guía corta de uso y mantenimiento.

---

## 5. Decisiones que necesito que apruebes antes de empezar

1. **¿Anotaciones con Opción A o B?**
   - **Opción A (`@embedpdf/pdfium`):** Permite crear, **editar y borrar** anotaciones que ya venían en PDFs de profesores o compañeros. Más completa, pero agrega algunos MB de descarga inicial (que luego quedan guardados offline).
   - **Opción B (editor de `PDF.js`):** Más liviana para empezar, pero solo permite agregar anotaciones nuevas (no editar ni borrar notas viejas que ya traía el archivo).
2. **¿Te parece bien la estructura por 6 fases** empezando solo por estas 4 funciones clave (y dejando OCR local, resumen en Markdown e IA opcional para una Etapa 2)?
3. **¿Empezamos con una carpeta nueva dentro de `d:\Curso antigravity` (por ejemplo `pdf-libre/`)** o directamente en la raíz?
