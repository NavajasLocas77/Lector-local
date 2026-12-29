import {
  LineCapStyle,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "@cantoo/pdf-lib";
import {
  HIGHLIGHT_COLORS,
  getHighlightBorderHex,
  getHighlightHex,
  type HighlightColorId,
  type NormalizedRect,
  type PdfAnnotation,
} from "@/lib/types";

interface RgbComponents {
  r: number;
  g: number;
  b: number;
}

interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function hexToRgbComponents(hex: string, fallback: RgbComponents = { r: 0.07, g: 0.09, b: 0.15 }): RgbComponents {
  const cleaned = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16) / 255;
    const g = parseInt(cleaned[1] + cleaned[1], 16) / 255;
    const b = parseInt(cleaned[2] + cleaned[2], 16) / 255;
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16) / 255;
    const g = parseInt(cleaned.slice(2, 4), 16) / 255;
    const b = parseInt(cleaned.slice(4, 6), 16) / 255;
    return { r, g, b };
  }
  return fallback;
}

function toPdfColor(components: RgbComponents) {
  return rgb(components.r, components.g, components.b);
}

/**
 * Convierte un rectángulo normalizado (0..1 desde arriba-izquierda)
 * al espacio de coordenadas PDF (0..width, 0..height desde abajo-izquierda).
 */
function normRectToPdf(
  normX: number,
  normY: number,
  normW: number,
  normH: number,
  pageWidth: number,
  pageHeight: number
): PdfRect {
  const x = normX * pageWidth;
  const y = pageHeight - (normY + normH) * pageHeight;
  const width = normW * pageWidth;
  const height = normH * pageHeight;
  return { x, y, width, height };
}

/**
 * Convierte un texto a una representación segura para fuentes estándar WinAnsi,
 * conservando acentos y eñes, y reemplazando únicamente glifos no soportados.
 */
function sanitizeForStandardFont(text: string, font: PDFFont): string {
  try {
    font.encodeText(text);
    return text;
  } catch {
    let safe = "";
    for (const char of text) {
      try {
        font.encodeText(char);
        safe += char;
      } catch {
        safe += "?";
      }
    }
    return safe;
  }
}

/**
 * Divide un texto en líneas ajustadas al ancho máximo usando las métricas reales de la fuente.
 */
function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safeText = sanitizeForStandardFont(text, font);
  const paragraphs = safeText.split(/\r?\n/);
  const lines: string[] = [];
  const effectiveMaxWidth = Math.max(fontSize, maxWidth);

  for (const paragraph of paragraphs) {
    if (paragraph.trim().length === 0) {
      lines.push("");
      continue;
    }

    const words = paragraph.split(/\s+/).filter(Boolean);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= effectiveMaxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
        currentLine = "";
      }

      if (font.widthOfTextAtSize(word, fontSize) <= effectiveMaxWidth) {
        currentLine = word;
      } else {
        // Parte palabras más largas que el ancho disponible carácter a carácter
        let chunk = "";
        for (const char of word) {
          const nextChunk = chunk + char;
          if (chunk && font.widthOfTextAtSize(nextChunk, fontSize) > effectiveMaxWidth) {
            lines.push(chunk);
            chunk = char;
          } else {
            chunk = nextChunk;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [""];
}

function decodeDataUrl(dataUrl: string): { mimeType: string; bytes: Uint8Array } | null {
  try {
    const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/i.exec(dataUrl.trim());
    const mimeType = (match?.[1] ?? "").toLowerCase();
    const base64Payload = match ? match[2] : dataUrl.trim();
    const binary = atob(base64Payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { mimeType, bytes };
  } catch {
    return null;
  }
}

function isPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function selectStandardFont(
  bold: boolean | undefined,
  italic: boolean | undefined,
  fonts: {
    regular: PDFFont;
    bold: PDFFont;
    oblique: PDFFont;
    boldOblique: PDFFont;
  }
): PDFFont {
  if (bold && italic) return fonts.boldOblique;
  if (bold) return fonts.bold;
  if (italic) return fonts.oblique;
  return fonts.regular;
}

async function embedDataUrlImage(pdfDoc: PDFDocument, dataUrl: string): Promise<PDFImage | null> {
  const decoded = decodeDataUrl(dataUrl);
  if (!decoded || decoded.bytes.length === 0) return null;

  const { mimeType, bytes } = decoded;
  const preferJpg = mimeType === "image/jpeg" || mimeType === "image/jpg";
  const preferPng = mimeType === "image/png" || (!preferJpg && isPngSignature(bytes));

  try {
    if (preferPng) {
      return await pdfDoc.embedPng(bytes);
    }
    return await pdfDoc.embedJpg(bytes);
  } catch {
    try {
      return preferPng ? await pdfDoc.embedJpg(bytes) : await pdfDoc.embedPng(bytes);
    } catch {
      return null;
    }
  }
}

/**
 * Construye QuadPoints en Acrobat Order:
 * [xTL, yTL, xTR, yTR, xBL, yBL, xBR, yBR]
 * y registra el objeto /Annots correspondiente en la página.
 */
function addTextMarkupAnnotation(
  pdfDoc: PDFDocument,
  page: PDFPage,
  subtype: "Highlight" | "Underline",
  pdfRects: PdfRect[],
  colorComponents: RgbComponents,
  contents?: string
): void {
  if (pdfRects.length === 0) return;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const quadPoints: number[] = [];

  for (const r of pdfRects) {
    const x1 = r.x;
    const y1 = r.y;
    const x2 = r.x + r.width;
    const y2 = r.y + r.height;

    if (x1 < minX) minX = x1;
    if (y1 < minY) minY = y1;
    if (x2 > maxX) maxX = x2;
    if (y2 > maxY) maxY = y2;

    // Acrobat Order: Top-Left, Top-Right, Bottom-Left, Bottom-Right
    quadPoints.push(x1, y2, x2, y2, x1, y1, x2, y1);
  }

  const context = pdfDoc.context;
  const annotEntries: Record<string, PDFObject> = {
    Type: PDFName.of("Annot"),
    Subtype: PDFName.of(subtype),
    Rect: context.obj([minX, minY, maxX, maxY]),
    QuadPoints: context.obj(quadPoints),
    C: context.obj([colorComponents.r, colorComponents.g, colorComponents.b]),
    F: PDFNumber.of(4),
    P: page.ref,
  };

  if (contents && contents.trim().length > 0) {
    annotEntries.Contents = PDFHexString.fromText(contents.trim());
  }

  const annotRef = context.register(context.obj(annotEntries));
  page.node.addAnnot(annotRef);
}

function toPdfRects(rects: NormalizedRect[], pageWidth: number, pageHeight: number): PdfRect[] {
  return rects
    .filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && r.w > 0 && r.h > 0)
    .map((r) => normRectToPdf(r.x, r.y, r.w, r.h, pageWidth, pageHeight));
}

function drawNoteMarker(
  page: PDFPage,
  x: number,
  y: number,
  size: number,
  fill: RgbComponents,
  border: RgbComponents
): void {
  const fillColor = toPdfColor(fill);
  const borderColor = toPdfColor(border);

  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    color: fillColor,
    borderColor,
    borderWidth: 1,
    opacity: 0.95,
  });

  // Pequeñas líneas interiores para sugerir ícono de nota
  const inset = size * 0.22;
  const lineStartX = x + inset;
  const lineEndX = x + size - inset;
  page.drawLine({
    start: { x: lineStartX, y: y + size * 0.65 },
    end: { x: lineEndX, y: y + size * 0.65 },
    thickness: 0.9,
    color: borderColor,
  });
  page.drawLine({
    start: { x: lineStartX, y: y + size * 0.45 },
    end: { x: lineEndX, y: y + size * 0.45 },
    thickness: 0.9,
    color: borderColor,
  });
  page.drawLine({
    start: { x: lineStartX, y: y + size * 0.25 },
    end: { x: x + size * 0.62, y: y + size * 0.25 },
    thickness: 0.9,
    color: borderColor,
  });
}

function getColorLabel(id: HighlightColorId): string {
  return HIGHLIGHT_COLORS.find((c) => c.id === id)?.label ?? "Amarillo";
}

/**
 * Aplica todas las anotaciones sobre los bytes originales del PDF en el navegador,
 * combinando gráficos vectoriales visibles en cualquier visor con objetos `/Annots` reales
 * compatibles con Adobe Acrobat, Chrome y Edge.
 */
export async function applyAnnotationsToPdf(
  originalBytes: Uint8Array,
  annotations: PdfAnnotation[]
): Promise<Uint8Array> {
  if (annotations.length === 0) {
    return originalBytes;
  }

  const pdfDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const helveticaOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const helveticaBoldOblique = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);
  const fontSet = {
    regular: helvetica,
    bold: helveticaBold,
    oblique: helveticaOblique,
    boldOblique: helveticaBoldOblique,
  };
  const pages = pdfDoc.getPages();

  // Agrupar anotaciones por número de página (1-based)
  const byPage = new Map<number, PdfAnnotation[]>();
  for (const annotation of annotations) {
    if (annotation.pageNumber < 1 || annotation.pageNumber > pages.length) {
      continue;
    }
    const list = byPage.get(annotation.pageNumber);
    if (list) {
      list.push(annotation);
    } else {
      byPage.set(annotation.pageNumber, [annotation]);
    }
  }

  for (const [pageNumber, pageAnnotations] of byPage.entries()) {
    const page = pages[pageNumber - 1];
    if (!page) continue;

    const { width: pageWidth, height: pageHeight } = page.getSize();

    for (const ann of pageAnnotations) {
      switch (ann.kind) {
        case "highlight": {
          const pdfRects = toPdfRects(ann.rects, pageWidth, pageHeight);
          if (pdfRects.length === 0) break;

          const fillComponents = hexToRgbComponents(getHighlightHex(ann.color));
          const fillColor = toPdfColor(fillComponents);

          for (const rect of pdfRects) {
            page.drawRectangle({
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
              color: fillColor,
              opacity: 0.38,
              borderWidth: 0,
            });
          }

          addTextMarkupAnnotation(
            pdfDoc,
            page,
            "Highlight",
            pdfRects,
            fillComponents,
            ann.text
          );
          break;
        }

        case "underline": {
          const pdfRects = toPdfRects(ann.rects, pageWidth, pageHeight);
          if (pdfRects.length === 0) break;

          const borderComponents = hexToRgbComponents(getHighlightBorderHex(ann.color));
          const borderColor = toPdfColor(borderComponents);

          for (const rect of pdfRects) {
            const thickness = clamp(rect.height * 0.11, 1, 2.2);
            const lineY = rect.y + thickness * 0.5;
            page.drawLine({
              start: { x: rect.x, y: lineY },
              end: { x: rect.x + rect.width, y: lineY },
              thickness,
              color: borderColor,
              lineCap: LineCapStyle.Butt,
            });
          }

          addTextMarkupAnnotation(
            pdfDoc,
            page,
            "Underline",
            pdfRects,
            borderComponents,
            ann.text
          );
          break;
        }

        case "note": {
          const markerSize = 15;
          const rawX = clamp(ann.x, 0, 1) * pageWidth;
          const rawTopY = pageHeight - clamp(ann.y, 0, 1) * pageHeight;
          const markerX = clamp(rawX, 2, Math.max(2, pageWidth - markerSize - 2));
          const markerY = clamp(
            rawTopY - markerSize,
            2,
            Math.max(2, pageHeight - markerSize - 2)
          );

          const fillComponents = hexToRgbComponents(getHighlightHex(ann.color));
          const borderComponents = hexToRgbComponents(getHighlightBorderHex(ann.color));

          drawNoteMarker(page, markerX, markerY, markerSize, fillComponents, borderComponents);

          const context = pdfDoc.context;
          const annotRef = context.register(
            context.obj({
              Type: PDFName.of("Annot"),
              Subtype: PDFName.of("Text"),
              Name: PDFName.of("Note"),
              Rect: context.obj([
                markerX,
                markerY,
                markerX + markerSize,
                markerY + markerSize,
              ]),
              C: context.obj([borderComponents.r, borderComponents.g, borderComponents.b]),
              F: PDFNumber.of(4),
              Contents: PDFHexString.fromText(ann.content ?? ""),
              P: page.ref,
            })
          );
          page.node.addAnnot(annotRef);
          break;
        }

        case "text": {
          const pdfX = clamp(ann.x, 0, 1) * pageWidth;
          const topY = pageHeight - clamp(ann.y, 0, 1) * pageHeight;
          const boxWidth = Math.max(24, ann.w * pageWidth);
          const fontSize = clamp(ann.fontSize || 12, 6, 96);
          const lineHeight = fontSize * 1.25;
          const font = selectStandardFont(ann.bold, ann.italic, fontSet);
          const lines = wrapText(ann.content ?? "", font, fontSize, boxWidth);

          if (ann.whitePatch) {
            const pad = 3;
            const totalTextHeight = Math.max(lineHeight, lines.length * lineHeight);
            const patchHeight = totalTextHeight + pad * 2;
            page.drawRectangle({
              x: pdfX - pad,
              y: topY - patchHeight + pad,
              width: boxWidth + pad * 2,
              height: patchHeight,
              color: rgb(1, 1, 1),
              opacity: 1,
              borderWidth: 0,
            });
          }

          const textColor = toPdfColor(hexToRgbComponents(ann.textColor || "#111827"));
          const align = ann.align ?? "left";
          for (let i = 0; i < lines.length; i += 1) {
            const line = lines[i];
            if (!line) continue;
            const baselineY = topY - fontSize - i * lineHeight;
            let drawX = pdfX;
            if (align === "center" || align === "right") {
              const lineWidth = font.widthOfTextAtSize(line, fontSize);
              if (align === "center") {
                drawX = pdfX + Math.max(0, (boxWidth - lineWidth) / 2);
              } else {
                drawX = pdfX + Math.max(0, boxWidth - lineWidth);
              }
            }
            page.drawText(line, {
              x: drawX,
              y: baselineY,
              size: fontSize,
              font,
              color: textColor,
            });
          }
          break;
        }

        case "shape": {
          const borderColor = toPdfColor(hexToRgbComponents(getHighlightBorderHex(ann.color)));
          const strokeWidth = clamp((ann.strokeWidth || 2) * (pageWidth / 792), 0.75, 16);

          if (ann.shapeKind === "rect" || ann.shapeKind === "circle") {
            const rx = clamp(Math.min(ann.x, ann.x + ann.w), 0, 1);
            const ry = clamp(Math.min(ann.y, ann.y + ann.h), 0, 1);
            const rw = clamp(Math.abs(ann.w), 0, 1 - rx);
            const rh = clamp(Math.abs(ann.h), 0, 1 - ry);
            const box = normRectToPdf(rx, ry, rw, rh, pageWidth, pageHeight);
            if (box.width <= 0 || box.height <= 0) break;

            if (ann.shapeKind === "rect") {
              page.drawRectangle({
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height,
                borderColor,
                borderWidth: strokeWidth,
              });
            } else {
              page.drawEllipse({
                x: box.x + box.width / 2,
                y: box.y + box.height / 2,
                xScale: box.width / 2,
                yScale: box.height / 2,
                borderColor,
                borderWidth: strokeWidth,
              });
            }
          } else {
            const startX = clamp(ann.x, 0, 1) * pageWidth;
            const startY = pageHeight - clamp(ann.y, 0, 1) * pageHeight;
            const endX = clamp(ann.x + ann.w, 0, 1) * pageWidth;
            const endY = pageHeight - clamp(ann.y + ann.h, 0, 1) * pageHeight;
            const dx = endX - startX;
            const dy = endY - startY;
            const length = Math.hypot(dx, dy);
            if (length <= 0.5) break;

            page.drawLine({
              start: { x: startX, y: startY },
              end: { x: endX, y: endY },
              thickness: strokeWidth,
              color: borderColor,
              lineCap: LineCapStyle.Round,
            });

            if (ann.shapeKind === "arrow") {
              const angle = Math.atan2(dy, dx);
              const headLength = clamp(length * 0.25, 8, Math.max(12, strokeWidth * 5));
              const headSpread = Math.PI / 6;

              page.drawLine({
                start: { x: endX, y: endY },
                end: {
                  x: endX - headLength * Math.cos(angle - headSpread),
                  y: endY - headLength * Math.sin(angle - headSpread),
                },
                thickness: strokeWidth,
                color: borderColor,
                lineCap: LineCapStyle.Round,
              });
              page.drawLine({
                start: { x: endX, y: endY },
                end: {
                  x: endX - headLength * Math.cos(angle + headSpread),
                  y: endY - headLength * Math.sin(angle + headSpread),
                },
                thickness: strokeWidth,
                color: borderColor,
                lineCap: LineCapStyle.Round,
              });
            }
          }
          break;
        }

        case "image": {
          const rx = clamp(ann.x, 0, 1);
          const ry = clamp(ann.y, 0, 1);
          const rw = clamp(ann.w, 0, 1 - rx);
          const rh = clamp(ann.h, 0, 1 - ry);
          const box = normRectToPdf(rx, ry, rw, rh, pageWidth, pageHeight);
          if (box.width <= 0 || box.height <= 0) break;

          const embeddedImage = await embedDataUrlImage(pdfDoc, ann.dataUrl);
          if (!embeddedImage) break;

          const scaled = embeddedImage.scaleToFit(box.width, box.height);
          page.drawImage(embeddedImage, {
            x: box.x + (box.width - scaled.width) / 2,
            y: box.y + (box.height - scaled.height) / 2,
            width: scaled.width,
            height: scaled.height,
          });
          break;
        }

        case "draw": {
          if (ann.points.length === 0) break;

          const strokeColor = toPdfColor(hexToRgbComponents(getHighlightBorderHex(ann.color)));
          const thickness = clamp((ann.strokeWidth || 2) * (pageWidth / 792), 0.75, 16);

          if (ann.points.length === 1) {
            const pt = ann.points[0];
            page.drawCircle({
              x: clamp(pt.x, 0, 1) * pageWidth,
              y: pageHeight - clamp(pt.y, 0, 1) * pageHeight,
              size: thickness / 2,
              color: strokeColor,
              borderWidth: 0,
            });
            break;
          }

          for (let i = 0; i < ann.points.length - 1; i += 1) {
            const p1 = ann.points[i];
            const p2 = ann.points[i + 1];
            const startX = clamp(p1.x, 0, 1) * pageWidth;
            const startY = pageHeight - clamp(p1.y, 0, 1) * pageHeight;
            const endX = clamp(p2.x, 0, 1) * pageWidth;
            const endY = pageHeight - clamp(p2.y, 0, 1) * pageHeight;

            if (startX === endX && startY === endY) continue;

            page.drawLine({
              start: { x: startX, y: startY },
              end: { x: endX, y: endY },
              thickness,
              color: strokeColor,
              lineCap: LineCapStyle.Round,
            });
          }
          break;
        }

        case "signature": {
          const box = normRectToPdf(ann.x, ann.y, ann.w, ann.h, pageWidth, pageHeight);
          if (box.width <= 0 || box.height <= 0) break;

          if (ann.sigType === "type") {
            const rawText = ann.data.trim();
            if (!rawText) break;

            const safeText = sanitizeForStandardFont(rawText, helveticaOblique);
            let fontSize = clamp(box.height * 0.56, 8, 48);
            const maxTextWidth = box.width * 0.92;
            const measuredWidth = helveticaOblique.widthOfTextAtSize(safeText, fontSize);
            if (measuredWidth > maxTextWidth && measuredWidth > 0) {
              fontSize = Math.max(6, fontSize * (maxTextWidth / measuredWidth));
            }

            const finalWidth = helveticaOblique.widthOfTextAtSize(safeText, fontSize);
            const textX = box.x + (box.width - finalWidth) / 2;
            const textY = box.y + (box.height - fontSize * 0.72) / 2;

            page.drawText(safeText, {
              x: textX,
              y: textY,
              size: fontSize,
              font: helveticaOblique,
              color: rgb(0.08, 0.11, 0.18),
            });
          } else {
            const embeddedImage = await embedDataUrlImage(pdfDoc, ann.data);
            if (!embeddedImage) break;

            const scaled = embeddedImage.scaleToFit(box.width, box.height);
            page.drawImage(embeddedImage, {
              x: box.x + (box.width - scaled.width) / 2,
              y: box.y + (box.height - scaled.height) / 2,
              width: scaled.width,
              height: scaled.height,
            });
          }
          break;
        }
      }
    }
  }

  return await pdfDoc.save({ useObjectStreams: true });
}

type ExportableAnnotation = Extract<
  PdfAnnotation,
  { kind: "highlight" | "underline" | "note" | "text" }
>;

function isExportableAnnotation(ann: PdfAnnotation): ann is ExportableAnnotation {
  return (
    ann.kind === "highlight" ||
    ann.kind === "underline" ||
    ann.kind === "note" ||
    ann.kind === "text"
  );
}

/**
 * Genera un documento Markdown limpio en español para estudiantes (compatible con Obsidian/Notion),
 * agrupando por página todos los resaltados, subrayados, notas adhesivas y cuadros de texto.
 */
export function exportAnnotationsToMarkdown(
  fileName: string,
  annotations: PdfAnnotation[]
): string {
  const cleanTitle = fileName.replace(/\.pdf$/i, "").trim() || "Documento PDF";
  const exportable = annotations.filter(isExportableAnnotation);
  const dateLabel = new Date().toLocaleDateString("es-ES", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (exportable.length === 0) {
    return [
      `# Apuntes de lectura: ${cleanTitle}`,
      "",
      `- **Archivo:** \`${fileName}\``,
      `- **Fecha de exportación:** ${dateLabel}`,
      "",
      "> No hay resaltados, subrayados, notas ni cuadros de texto para exportar todavía.",
      "",
    ].join("\n");
  }

  const byPage = new Map<number, ExportableAnnotation[]>();
  for (const item of exportable) {
    const group = byPage.get(item.pageNumber);
    if (group) {
      group.push(item);
    } else {
      byPage.set(item.pageNumber, [item]);
    }
  }

  const sortedPages = Array.from(byPage.keys()).sort((a, b) => a - b);

  const lines: string[] = [
    `# Apuntes de lectura: ${cleanTitle}`,
    "",
    `- **Archivo:** \`${fileName}\``,
    `- **Fecha de exportación:** ${dateLabel}`,
    `- **Total de anotaciones:** ${exportable.length}`,
    `- **Páginas anotadas:** ${sortedPages.length}`,
    "",
  ];

  for (const pageNumber of sortedPages) {
    const items = byPage.get(pageNumber) ?? [];
    lines.push(`## Página ${pageNumber}`, "");

    for (const item of items) {
      switch (item.kind) {
        case "highlight": {
          const color = getColorLabel(item.color);
          const snippet = item.text?.trim();
          if (snippet) {
            lines.push(`- **Resaltado (${color}):**`);
            for (const quoteLine of snippet.split(/\r?\n/)) {
              lines.push(`  > ${quoteLine}`);
            }
          } else {
            lines.push(`- **Resaltado (${color}):** *(área marcada sin texto)*`);
          }
          break;
        }

        case "underline": {
          const color = getColorLabel(item.color);
          const snippet = item.text?.trim();
          if (snippet) {
            lines.push(`- **Subrayado (${color}):** ${snippet}`);
          } else {
            lines.push(`- **Subrayado (${color}):** *(fragmento subrayado)*`);
          }
          break;
        }

        case "note": {
          const color = getColorLabel(item.color);
          const content = item.content.trim() || "(nota vacía)";
          const formatted = content.replace(/\r?\n+/g, " ");
          lines.push(`- **Nota (${color}):** ${formatted}`);
          break;
        }

        case "text": {
          const content = item.content.trim() || "(cuadro de texto vacío)";
          const formatted = content.replace(/\r?\n+/g, " ");
          lines.push(`- **Texto añadido:** ${formatted}`);
          break;
        }
      }
    }

    lines.push("");
  }

  return lines.join("\n");
}
