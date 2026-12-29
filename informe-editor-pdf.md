# Informe: Problemas, valoraciones, precios y propuesta para editor de PDF gratuito universitario

> **Estado del proyecto:** Investigación guardada para mantener el contexto. **No se ha iniciado el desarrollo** ni se ha escrito código todavía.

---

## 1. Los 5 problemas principales de los editores de PDF actuales

1. **Cobros sorpresa, suscripciones ocultas y trabas para cancelar**
   - Muchos servicios web promocionan descargas "gratuitas" o cobros simbólicos de **$0.99 a $3 USD** que, en realidad, activan suscripciones automáticas de **~$45 a $50 USD/mes** (o planes de **$50 a más de $200 USD**), con botones de cancelación escondidos y reembolsos negados.
   - En editores de escritorio comerciales, una demanda federal en EE. UU. documentó que planes vendidos como "anuales con pago mensual" escondían una multa del **50 % de los meses restantes** si se cancelaba después de 14 días. En marzo de 2026 se acordó una sanción de **$150 millones USD** ($75 M en multa y $75 M en compensación) para exigir mayor transparencia, aunque la penalización del 50 % sigue existiendo.
   - *Fuentes:* [FTC (2024)](https://www.ftc.gov/news-events/news/press-releases/2024/06/ftc-takes-action-against-adobe-executives-hiding-fees-preventing-consumers-easily-cancelling), [Departamento de Justicia de EE. UU. (2026)](https://www.justice.gov/opa/pr/adobe-agrees-150-million-settlement-and-injunction-resolve-alleged-violations-restore-online), [Reseñas de usuarios en Trustpilot](https://ie.trustpilot.com/review/pdfeditor.org), [Hilo de quejas en Reddit](https://www.reddit.com/r/pdf/comments/1r7ldb0/scammers_files_editor/), [Análisis de cobros y cancelación](https://pdfeditify.com/blog/pdf-guru-review-cancel-alternative), [Reseñas de consumidores](https://www.productreview.com.au/listings/pdf-guru).

2. **Muros de pago tardíos, marcas de agua y límites muy bajos en planes "gratuitos"**
   - Es muy común que las herramientas "gratuitas" te dejen subir y editar todo el documento, y recién al final —cuando quieres descargar— te pidan pagar, crear una cuenta o te estampen marcas de agua grandes.
   - También suelen limitar el uso a **2 o 3 tareas por día** (o 3 por hora), topes de tamaño de **10 MB a 50 MB** (o **200 páginas**), y bloquean funciones clave como reconocimiento de texto (OCR), firmas o edición por lotes.
   - *Fuentes:* [Foro sobre muros de pago](https://www.reddit.com/r/pdf/comments/1s6s1uk/i_got_tired_of_pdf_paywalls_and_daily_limits_so_i/), [Comparativa de editores gratuitos](https://editpdfs.app/blog/best-free-pdf-editors-compared), [Análisis de planes gratuitos](https://eddocu.com/blog/best-free-pdf-editors), [Comparativa de límites](https://www.oneclickpdf.net/compare), [Foro de usuarios](https://www.reddit.com/r/pdf/comments/1wjy233/fuck_paywalled_pdf_editors_heres_the_actually/).

3. **Lentitud, alto consumo de memoria y drenaje de batería con archivos grandes**
   - Aunque los editores comerciales más populares promedian calificaciones altas (**4.4 a 4.6 estrellas**), las quejas por lentitud son constantes. Estudiantes con libros de texto de **600 a más de 900 páginas**, guías escaneadas o documentos con muchos gráficos reportan trabas al hacer zoom o desplazarse, demoras al abrir archivos y consumo alto de batería en laptops y tabletas.
   - *Fuentes:* [Categoría de editores PDF en G2](https://www.g2.com/categories/pdf-editor), [Reseñas en Capterra](https://www.capterra.com/p/249044/Foxit-PDF-Editor/reviews/), [Foro sobre lentitud en PDF](https://www.reddit.com/r/software/comments/qqsirj/a_layman_wonders_why_do_pdfs_lag_but_complex/), [Foro sobre batería en tabletas](https://www.reddit.com/r/Surface/comments/nlhk9e/pdf_annotating_app_with_least_battery_drain/).

4. **Edición de texto frágil y fallos graves al leer documentos escaneados (OCR)**
   - Como un PDF guarda la posición exacta de cada letra (y no fluye como un procesador de texto), cambiar una frase suele desordenar líneas, columnas, tablas o reemplazar la tipografía original por otra con distinto ancho.
   - En apuntes y lecturas universitarias escaneadas, muchos lectores automáticos de texto (OCR) confunden letras parecidas (por ejemplo `"rn"` por `"m"` o `"l"` por `"1"`), dañan fórmulas y notas al pie, y en artículos académicos de dos o más columnas mezclan el orden de lectura de lado a lado.
   - *Fuentes:* [Foro sobre edición de texto](https://www.reddit.com/r/software/comments/1s9wsg1/what_is_the_best_pdf_editor/), [Errores comunes de texto a PDF](https://texttopdf.net/blog/common-text-to-pdf-problems-and-how-to-fix-them), [Errores comunes de OCR en escaneos](https://paperlyft.com/articles/ocr-errors-scanned-pdfs), [Guía técnica sobre texto ilegible tras OCR](https://kb.foxit.com/s/articles/How-to-resolve-the-issue-of-some-text-becoming-garbled-after-OCR-Recognize-Text-processing-of-scanned-documents), [Foro sobre PDFs académicos](https://www.reddit.com/r/software/comments/ta575t/any_good_pdf_editors_primarily_for_note_taking_in/).

5. **Pérdida de apuntes, mala sincronización y riesgos de privacidad**
   - Quienes estudian entre computadora, tableta y teléfono sufren conflictos de sincronización que borran horas de anotaciones, o descubren que sus subrayados no se guardan dentro del PDF sino en un formato cerrado que desaparece al abrir el archivo en otro programa. Además, muchos subrayados quedan anclados a la posición visual y no al texto, por lo que si el archivo cambia, las notas quedan flotando fuera de lugar.
   - Por otro lado, la mayoría de los editores en la nube obliga a **subir tus archivos a servidores externos** (prometiendo borrarlos en **1 a 24 horas**), exponiendo documentos personales, trámites o trabajos académicos.
   - *Fuentes:* [Foro sobre pérdida de anotaciones](https://www.reddit.com/r/StarNoteApp/comments/1y88pvs/sync_issues_destructive_pdf_annotations_are_lost/), [Foro sobre apps de notas PDF](https://www.reddit.com/r/NoteTaking/comments/1m3q13x/looking_for_android_notetaking_app_with_pdf/), [Foro sobre frustraciones con PDF](https://www.reddit.com/r/pdf/comments/107lhes/what_do_you_most_hate_about_pdfs_and_what/), [Comparativa de privacidad](https://editpdfs.app/blog/best-free-pdf-editors-compared), [Información sobre procesamiento local](https://privatepdf.io/).

---

## 2. Qué valoran más las personas y funciones que comparten los mejores editores

### Lo más valorado
- **Facilidad de uso y poca curva de aprendizaje:** Es el factor principal de elección. Las soluciones mejor calificadas logran entre **91 % y 94 % en facilidad de uso** y **94 % a 95 % en cumplimiento de requisitos**. *Fuentes:* [Tendencias de editores PDF](https://blog.pdffiller.com/pdf-editing-software-trends/), [Guía de mejores editores](https://learn.g2.com/best-pdf-editor), [G2](https://www.g2.com/categories/pdf-editor).
- **Tareas rápidas y cotidianas:** Según estadísticas de uso real en una plataforma masiva, las tres acciones más usadas son: **comprimir archivos (34 %)**, **firmar electrónicamente (19 %)** y **convertir PDF a texto editable (16 %)**. *Fuente:* [Estadísticas de uso PDF](https://smallpdf.com/pdf-statistics).
- **Uso en cualquier dispositivo:** Cerca del **57 %** del mercado está en la nube y el **36 %** de las sesiones de edición ya ocurre desde el celular. *Fuentes:* [Reporte de mercado PDF](https://www.businessresearchinsights.com/market-reports/pdf-software-market-118390), [Tendencias PDF 2025](https://pdfa.org/pdf-trends-in-2025-according-to-ai/).
- **OCR inteligente:** La demanda de reconocimiento de texto apoyado en IA creció un **41 %**, alcanzando precisiones de **98 % a 99.7 %** en los motores modernos. *Fuentes:* [Tendencias PDF](https://blog.pdffiller.com/pdf-editing-software-trends/), [Análisis de OCR](https://www.digiparser.com/blog/pdf-ocr-software).
- **Firmas digitales:** El **58 %** de las organizaciones ya adopta firmas digitales y cerca del **49 %** de las herramientas actuales las incluye de fábrica. *Fuentes:* [Tendencias PDF](https://blog.pdffiller.com/pdf-editing-software-trends/), [Reporte de mercado PDF](https://www.businessresearchinsights.com/market-reports/pdf-software-market-118390).

### Funciones esenciales que tienen en común los mejores editores
1. **Anotaciones fluidas para estudio:** Resaltar, subrayar, tachar, notas adhesivas, dibujo libre y exportación de notas sin perder compatibilidad. *Fuentes:* [Herramientas para estudiantes](https://otio.ai/blog/best-pdf-annotation-tools-researchers-college-students), [Guía de anotaciones](https://www.remnote.com/blog/best-pdf-annotation-tools), [PDF para estudiantes](https://www.ireadpdf.com/blog/best-pdf-tools-for-students).
2. **Organización visual de páginas:** Unir, dividir, extraer, rotar, reordenar arrastrando miniaturas y crear marcadores/índices. *Fuentes:* [Organizadores de PDF](https://gitnux.org/best/pdf-organizer-software/), [Lista de editores en Capterra](https://www.capterra.com/pdf-editor-software/shortlist/).
3. **Búsqueda rápida de texto completo** en cientos de páginas sin congelarse. *Fuentes:* [Organizadores de PDF](https://gitnux.org/best/pdf-organizer-software/), [Evaluación de editores](https://www.pcmag.com/picks/the-best-pdf-editor).
4. **OCR multilingüe** para volver buscables y editables apuntes o libros escaneados. *Fuentes:* [Guía técnica de OCR](https://www.adobe.com/acrobat/guides/what-is-ocr.html), [Análisis de OCR](https://www.digiparser.com/blog/pdf-ocr-software).
5. **Formularios** (detectar y rellenar campos sin descuadrar el diseño). *Fuentes:* [Guía de mejores editores](https://learn.g2.com/best-pdf-editor), [Evaluación de editores](https://www.pcmag.com/picks/the-best-pdf-editor).
6. **Firmas electrónicas reutilizables.** *Fuentes:* [Guía de mejores editores](https://learn.g2.com/best-pdf-editor), [Tendencias PDF](https://blog.pdffiller.com/pdf-editing-software-trends/).
7. **Conversión y compresión** sin dañar demasiado la calidad visual. *Fuentes:* [Estadísticas de uso PDF](https://smallpdf.com/pdf-statistics), [Guía de mejores editores](https://learn.g2.com/best-pdf-editor).
8. **Edición directa y seguridad básica** (contraseñas, permisos y tachado permanente de datos sensibles). *Fuentes:* [Guía de mejores editores](https://learn.g2.com/best-pdf-editor), [G2](https://www.g2.com/categories/pdf-editor).

---

## 3. Cuánto dinero le cuesta a cada persona usar estos servicios (USD)

| Tipo de plan | Costo mensual aprox. | Costo anual aprox. | Costo en una carrera de 5 años |
| :--- | :---: | :---: | :---: |
| **Opciones gratuitas con límites** (con topes diarios o marcas de agua) | $0 | $0 | $0 |
| **Pase temporal de 7 días** (web/puntual) | ~$3.00–$7.95 / semana | — | Según uso ocasional |
| **Plan económico anual** (web o escritorio básico) | ~$4.17–$7.50 | ~$49.99–$89.99 | ~$250–$450 |
| **Plan web o multiplataforma mes a mes** | ~$7.50–$15.00 | ~$90–$180 | ~$450–$900 |
| **Plan estudiantil con descuento** (requiere correo `.edu`) | ~$4.17–$4.67 | ~$49.99–$55.99 | ~$250–$280 |
| **Plan estándar de escritorio profesional (anual)** | ~$10.83–$15.00 | ~$129.99–$180.00 | ~$650–$900 |
| **Suite avanzada en la nube (OCR + firma + IA)** | ~$13.33–$29.99+ | ~$159.99–$359.88+ | ~$800–$1,800+ |
| **Pago único / licencia perpetua** (sin nube ni nuevas versiones) | ~$1.94–$5.83 (amortizado a 3 años) | — | ~$70–$210 (una compra) |

- **Detalle extra sobre IA y paquetes estudiantiles:** Cuando un asistente de IA se cobra aparte, suele sumar **~$69 USD/año** (~$5.75/mes). Y si un estudiante elige un paquete completo que incluye el editor avanzado junto con otras apps, paga **~$19.99 USD/mes el primer año** (~$239.88/año) y más al renovar.
- **Fuentes de precios:** [Plan gratuito de escritorio](https://www.pdfgear.com/), [Explicación de plan web 1](https://pdfeditify.com/blog/smallpdf-pricing-explained), [Tarifas plan web 2](https://www.ilovepdf.com/pricing), [Tarifas plan web 3](https://www.sejda.com/desktop), [Reseña de precios multiplataforma](https://techpresso.co/reviews/updf-review), [Precios plataforma colaborativa](https://www.kamiapp.com/pricing/), [Planes de escritorio profesional 1](https://www.adobe.com/acrobat/plans.html), [Desglose de precios 1](https://pdfeditify.com/blog/adobe-acrobat-pricing-explained), [Precios en Capterra](https://www.capterra.com/p/255423/UPDF/pricing/), [Tarifas escritorio](https://pdfexpert.com/pricing), [Desglose de precios 2](https://pdfeditify.com/blog/pdf-expert-pricing-explained), [Planes escritorio 2](https://www.foxit.com/pdf-editor/pricing/), [Licencia perpetua comparada](https://www.pdnob.com/pdf-tips/nitro-pdf-perpetual-license.html), [Marketplace empresarial](https://www.stack18.com/marketplace/software/foxit-pdf-editor), [Plan estudiantil 1](https://www.foxit.com/edu/), [Plan estudiantil 2](https://www.adobe.com/education/students/acrobat.html).

---

## 4. Qué sistema construiría yo para resolver todo esto

Para tu uso diario en la universidad —gratuito, rápido, cómodo, privado y hecho a medida con ayuda de IA— la propuesta es una **aplicación web progresiva (PWA) que funciona 100 % en tu propio equipo (sin subir archivos a ningún servidor)**:

- **Costo $0 real, sin cuentas ni suscripciones:** Al procesar todo dentro de tu propio navegador/computadora, no se pagan servidores, bases de datos ni límites diarios.
- **Privacidad total:** Tus apuntes, contratos, recibos y trabajos nunca salen de tu dispositivo.
- **Instalable y usable sin internet:** Se instala como un programa normal en Windows (y también funciona en otros dispositivos) sin necesidad de Wi-Fi en clase.
- **Rápida con libros grandes (600–900+ páginas):** Solo dibuja en pantalla la página que estás viendo (y prepara una antes y una después), evitando que el programa se congele o consuma toda la memoria y batería.
- **Anotaciones estándar guardadas *dentro* del PDF:** Tus subrayados, notas y dibujos se incrustan con el estándar PDF para que no se pierdan y se vean en cualquier otro lector o plataforma universitaria.
- **Plan por etapas:**
  1. **Etapa 1 (uso diario inmediato):** Visor veloz, búsqueda instantánea, resaltado/subrayado/notas, dibujo libre, unir/dividir/reordenar/rotar páginas con miniaturas, comprimir y firmar.
  2. **Etapa 2 (estudio inteligente):** OCR local multilingüe (sin internet y respetando columnas de artículos), exportación de tus subrayados a un resumen en texto/Markdown y modo lectura cómoda (oscuro/sepia).
  3. **Etapa 3 (mejoras avanzadas opcionales):** Formularios interactivos, conversión de PDF a texto/Word simple y herramientas opcionales de IA para resumir lecturas (siempre usando una clave propia en variables de entorno, nunca escrita en el código).
- **Guardado seguro de progreso:** Autoguardado local continuo para no perder apuntes si se cierra la pestaña.

---

## 5. Decisiones iniciales del usuario (contexto)

- **Dispositivo principal:** PC / laptop con Windows (manteniendo también compatibilidad cómoda si se usa en otros dispositivos).
- **Prioridad para la primera versión:** Empezar probando con las **primeras cuatro funciones principales** del flujo diario (visor y búsqueda, anotaciones/subrayado/notas/dibujo, organización de páginas, y compresión/firma).
- **Próximo paso (pendiente de solicitud):** Definir y aprobar el plan técnico detallado antes de escribir cualquier línea de código.
