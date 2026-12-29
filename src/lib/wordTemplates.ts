/**
 * Tipos y utilidades puras para el editor Word Paginado Real (v0.4.0).
 * Cero dependencias externas.
 */

/** Factor de conversión exacto CSS/W3C: 96 px por pulgada / 2.54 cm por pulgada. */
export const PX_PER_CM = 96 / 2.54;

/** Convierte centímetros a píxeles CSS (96 DPI) redondeados al entero más cercano. */
export function cmToPx(cm: number): number {
  return Math.round(cm * PX_PER_CM);
}

export type PaperSizeId = "letter" | "a4" | "legal" | "a5" | "custom";

export type PageOrientation = "portrait" | "landscape";

export interface PaperSizeSpec {
  id: PaperSizeId;
  label: string;
  widthCm: number;
  heightCm: number;
  widthPx: number;
  heightPx: number;
}

const DEFAULT_CUSTOM_WIDTH_CM = 21.59;
const DEFAULT_CUSTOM_HEIGHT_CM = 27.94;
const MIN_CUSTOM_CM = 10;
const MAX_CUSTOM_CM = 60;

export const PAPER_SIZES: Record<PaperSizeId, PaperSizeSpec> = {
  letter: {
    id: "letter",
    label: "Carta (US Letter)",
    widthCm: 21.59,
    heightCm: 27.94,
    widthPx: cmToPx(21.59),
    heightPx: cmToPx(27.94),
  },
  a4: {
    id: "a4",
    label: "A4",
    widthCm: 21.0,
    heightCm: 29.7,
    widthPx: cmToPx(21.0),
    heightPx: cmToPx(29.7),
  },
  legal: {
    id: "legal",
    label: "Oficio (Legal)",
    widthCm: 21.59,
    heightCm: 35.56,
    widthPx: cmToPx(21.59),
    heightPx: cmToPx(35.56),
  },
  a5: {
    id: "a5",
    label: "A5",
    widthCm: 14.8,
    heightCm: 21.0,
    widthPx: cmToPx(14.8),
    heightPx: cmToPx(21.0),
  },
  custom: {
    id: "custom",
    label: "Personalizado",
    widthCm: DEFAULT_CUSTOM_WIDTH_CM,
    heightCm: DEFAULT_CUSTOM_HEIGHT_CM,
    widthPx: cmToPx(DEFAULT_CUSTOM_WIDTH_CM),
    heightPx: cmToPx(DEFAULT_CUSTOM_HEIGHT_CM),
  },
};

export type MarginPresetId = "normal" | "narrow" | "thesis";

export interface PageMarginsPx {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MarginPresetSpec {
  id: MarginPresetId;
  label: string;
  marginsPx: PageMarginsPx;
}

export const MARGIN_PRESETS: Record<MarginPresetId, MarginPresetSpec> = {
  normal: {
    id: "normal",
    label: "Normal / APA (2.54 cm)",
    marginsPx: { top: 96, right: 96, bottom: 96, left: 96 },
  },
  narrow: {
    id: "narrow",
    label: "Estrecho (1.27 cm)",
    marginsPx: { top: 48, right: 48, bottom: 48, left: 48 },
  },
  thesis: {
    id: "thesis",
    label: "Tesis (izq. 3.81 cm)",
    marginsPx: { top: 96, right: 96, bottom: 96, left: 144 },
  },
};

function clampCm(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_CUSTOM_CM, Math.max(MIN_CUSTOM_CM, value));
}

/**
 * Resuelve las dimensiones finales de página en cm y px según tamaño, orientación y medidas personalizadas.
 * Las dimensiones personalizadas se limitan entre 10 cm y 60 cm.
 */
export function resolvePageDimensions(
  sizeId: PaperSizeId,
  orientation: PageOrientation,
  customWidthCm: number,
  customHeightCm: number
): { widthPx: number; heightPx: number; widthCm: number; heightCm: number } {
  const baseWidthCm =
    sizeId === "custom"
      ? clampCm(customWidthCm, DEFAULT_CUSTOM_WIDTH_CM)
      : PAPER_SIZES[sizeId].widthCm;
  const baseHeightCm =
    sizeId === "custom"
      ? clampCm(customHeightCm, DEFAULT_CUSTOM_HEIGHT_CM)
      : PAPER_SIZES[sizeId].heightCm;

  const widthCm = orientation === "landscape" ? baseHeightCm : baseWidthCm;
  const heightCm = orientation === "landscape" ? baseWidthCm : baseHeightCm;

  return {
    widthCm,
    heightCm,
    widthPx: cmToPx(widthCm),
    heightPx: cmToPx(heightCm),
  };
}

export const PAGE_BREAK_HTML =
  '<div data-page-break="true" contenteditable="false"></div>';

export type WordTemplateId = "blank" | "apa7" | "essay" | "cornell";

export interface WordTemplateSpec {
  id: WordTemplateId;
  name: string;
  description: string;
  html: string;
}

export interface CoverPageInfo {
  title: string;
  subtitle?: string;
  author: string;
  institution: string;
  course: string;
  professor: string;
  date: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Construye una portada académica centrada escapando HTML de forma segura
 * y finalizando con un salto de página explícito.
 */
export function buildCoverPageHtml(info: CoverPageInfo): string {
  const title = escapeHtml(info.title.trim() || "Título del trabajo académico");
  const subtitle = info.subtitle?.trim() ? escapeHtml(info.subtitle.trim()) : "";
  const author = escapeHtml(info.author.trim() || "Nombre del estudiante");
  const institution = escapeHtml(info.institution.trim() || "Institución educativa");
  const course = escapeHtml(info.course.trim() || "Nombre de la asignatura");
  const professor = escapeHtml(info.professor.trim() || "Nombre del docente");
  const date = escapeHtml(info.date.trim() || "Fecha de entrega");

  const subtitleHtml = subtitle
    ? `<p style="text-align: center; font-size: 13pt; line-height: 2; margin: 0 0 24pt 0;">${subtitle}</p>`
    : "";

  return [
    '<div style="text-align: center; line-height: 2; padding-top: 72pt; padding-bottom: 24pt;">',
    `<p style="text-align: center; font-weight: 700; font-size: 14pt; line-height: 2; margin: 0 0 ${subtitle ? "6pt" : "24pt"} 0;">${title}</p>`,
    subtitleHtml,
    `<p style="text-align: center; margin: 0;">${author}</p>`,
    `<p style="text-align: center; margin: 0;">${institution}</p>`,
    `<p style="text-align: center; margin: 0;">${course}</p>`,
    `<p style="text-align: center; margin: 0;">${professor}</p>`,
    `<p style="text-align: center; margin: 0;">${date}</p>`,
    "</div>",
    PAGE_BREAK_HTML,
  ]
    .filter(Boolean)
    .join("");
}

const APA7_HTML = [
  buildCoverPageHtml({
    title: "Título del Trabajo Académico en Formato APA 7",
    author: "Nombre y Apellido del Estudiante",
    institution: "Facultad o Departamento, Universidad",
    course: "Código y Nombre de la Asignatura",
    professor: "Prof. Nombre del Docente",
    date: "Mes de 2026",
  }),
  '<h1 style="text-align: center; font-size: 14pt; font-weight: 700; margin: 0 0 12pt 0;">Título del Trabajo Académico en Formato APA 7</h1>',
  '<h2 style="font-size: 12pt; font-weight: 700; margin: 16pt 0 6pt 0;">Introducción</h2>',
  '<p style="text-indent: 1.27cm; line-height: 2; margin: 0 0 12pt 0;">Presenta el tema central, su relevancia académica y el objetivo principal del documento.</p>',
  '<h2 style="font-size: 12pt; font-weight: 700; margin: 16pt 0 6pt 0;">Desarrollo</h2>',
  '<p style="text-indent: 1.27cm; line-height: 2; margin: 0 0 12pt 0;">Expone los argumentos, evidencias, análisis teórico o resultados organizados de manera lógica y coherente.</p>',
  '<h2 style="font-size: 12pt; font-weight: 700; margin: 16pt 0 6pt 0;">Conclusiones</h2>',
  '<p style="text-indent: 1.27cm; line-height: 2; margin: 0 0 12pt 0;">Sintetiza los hallazgos principales, responde al objetivo planteado y propone líneas futuras de estudio.</p>',
  PAGE_BREAK_HTML,
  '<h2 style="text-align: center; font-size: 12pt; font-weight: 700; margin: 0 0 12pt 0;">Referencias</h2>',
  '<p style="padding-left: 1.27cm; text-indent: -1.27cm; line-height: 2; margin: 0 0 8pt 0;">Apellido, N. (Año). <em>Título del libro o artículo</em>. Editorial o Revista.</p>',
].join("");

const ESSAY_HTML = [
  '<div style="border-bottom: 1px solid #cbd5e1; padding-bottom: 8pt; margin-bottom: 16pt; font-size: 10.5pt; color: #334155;">',
  '<p style="margin: 0;"><strong>Autor:</strong> Nombre del Estudiante &nbsp;|&nbsp; <strong>Curso:</strong> Asignatura &nbsp;|&nbsp; <strong>Fecha:</strong> DD/MM/AAAA</p>',
  "</div>",
  '<h1 style="text-align: center; font-size: 16pt; font-weight: 700; margin: 0 0 14pt 0;">Título del Ensayo</h1>',
  '<h2 style="font-size: 12.5pt; font-weight: 700; margin: 14pt 0 6pt 0;">Tesis / Introducción</h2>',
  '<p style="line-height: 1.6; margin: 0 0 12pt 0;">Introduce el contexto del problema y formula de forma clara la tesis o postura principal que defenderás a lo largo del ensayo.</p>',
  '<h2 style="font-size: 12.5pt; font-weight: 700; margin: 14pt 0 6pt 0;">Argumentos</h2>',
  '<p style="line-height: 1.6; margin: 0 0 10pt 0;">Desarrolla tus ideas principales respaldadas con ejemplos, citas o razonamientos estructurados por párrafos.</p>',
  '<p style="line-height: 1.6; margin: 0 0 12pt 0;">Incluye un posible contraargumento y tu refutación para fortalecer la solidez del análisis.</p>',
  '<h2 style="font-size: 12.5pt; font-weight: 700; margin: 14pt 0 6pt 0;">Conclusión</h2>',
  '<p style="line-height: 1.6; margin: 0;">Reafirma la tesis a la luz de los argumentos expuestos y cierra con una reflexión final significativa.</p>',
].join("");

const CORNELL_HTML = [
  '<h1 style="font-size: 15pt; font-weight: 700; margin: 0 0 4pt 0;">Notas Cornell — Tema de Clase</h1>',
  '<p style="font-size: 10.5pt; color: #475569; margin: 0 0 14pt 0;"><strong>Asignatura:</strong> Nombre del curso &nbsp;|&nbsp; <strong>Fecha:</strong> DD/MM/AAAA</p>',
  '<table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 14pt;">',
  "<thead>",
  "<tr>",
  '<th style="width: 30%; border: 1px solid #94a3b8; background: #f8fafc; padding: 8pt; text-align: left; font-size: 11pt;">Palabras clave / Preguntas</th>',
  '<th style="width: 70%; border: 1px solid #94a3b8; background: #f8fafc; padding: 8pt; text-align: left; font-size: 11pt;">Apuntes de clase</th>',
  "</tr>",
  "</thead>",
  "<tbody>",
  "<tr>",
  '<td style="width: 30%; border: 1px solid #94a3b8; padding: 8pt; vertical-align: top;">',
  '<p style="margin: 0 0 8pt 0;"><strong>Concepto clave 1</strong></p>',
  '<p style="margin: 0 0 8pt 0;">¿Pregunta guía sobre el tema?</p>',
  '<p style="margin: 0;">Idea para repasar</p>',
  "</td>",
  '<td style="width: 70%; border: 1px solid #94a3b8; padding: 8pt; vertical-align: top;">',
  '<ul style="margin: 0; padding-left: 16pt; line-height: 1.55;">',
  "<li>Definición o explicación principal desarrollada durante la sesión.</li>",
  "<li>Ejemplos prácticos, fórmulas o datos relevantes mencionados en clase.</li>",
  "<li>Relaciones con temas anteriores y puntos destacados para examen.</li>",
  "</ul>",
  "</td>",
  "</tr>",
  "</tbody>",
  "</table>",
  '<div style="border: 1px solid #94a3b8; background: #f8fafc; padding: 10pt;">',
  '<h2 style="font-size: 11.5pt; font-weight: 700; margin: 0 0 6pt 0;">Resumen</h2>',
  '<p style="margin: 0; line-height: 1.55;">Síntesis breve en 2 o 3 frases con las ideas esenciales de la clase.</p>',
  "</div>",
].join("");

export const WORD_TEMPLATES: Record<WordTemplateId, WordTemplateSpec> = {
  blank: {
    id: "blank",
    name: "Hoja en blanco",
    description: "Documento vacío listo para redactar desde cero.",
    html: "",
  },
  apa7: {
    id: "apa7",
    name: "Informe APA 7",
    description:
      "Portada académica centrada, secciones base (Introducción, Desarrollo, Conclusiones) y página de Referencias.",
    html: APA7_HTML,
  },
  essay: {
    id: "essay",
    name: "Ensayo académico",
    description:
      "Encabezado compacto con título, tesis/introducción, argumentos y conclusión.",
    html: ESSAY_HTML,
  },
  cornell: {
    id: "cornell",
    name: "Notas Cornell",
    description:
      "Estructura en dos columnas (30% palabras clave/preguntas, 70% apuntes) y bloque de resumen.",
    html: CORNELL_HTML,
  },
};
