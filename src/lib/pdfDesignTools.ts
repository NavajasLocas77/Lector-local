import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
} from "@cantoo/pdf-lib";
import type { PageStampOptions, PdfOutlineItem } from "@/lib/types";

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function toDrawableText(font: PDFFont, rawText: string): string {
  const normalized = rawText.replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  try {
    font.widthOfTextAtSize(normalized, 10);
    return normalized;
  } catch {
    let safe = "";
    for (const ch of normalized) {
      try {
        font.widthOfTextAtSize(ch, 10);
        safe += ch;
      } catch {
        safe += " ";
      }
    }
    return safe.replace(/\s+/g, " ").trim();
  }
}

/**
 * Aplica marca de agua diagonal, encabezado, pie de página y numeración
 * directamente sobre todas las páginas del PDF usando vectores reales.
 */
export async function applyPageStamps(
  originalBytes: Uint8Array,
  options: PageStampOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalBytes, {
    ignoreEncryption: true,
  });

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const watermarkText = toDrawableText(boldFont, options.watermarkText);
  const headerText = toDrawableText(regularFont, options.headerText);
  const footerText = toDrawableText(regularFont, options.footerText);
  const watermarkOpacity = clamp(options.watermarkOpacity, 0.05, 0.6);

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  const watermarkColor = rgb(0.45, 0.47, 0.52);
  const stampTextColor = rgb(0.32, 0.34, 0.39);
  const angleDegrees = 35;
  const angleRad = (angleDegrees * Math.PI) / 180;
  const cosAngle = Math.cos(angleRad);
  const sinAngle = Math.sin(angleRad);

  for (let i = 0; i < totalPages; i += 1) {
    const page = pages[i];
    const { width, height } = page.getSize();
    const marginX = Math.min(36, Math.max(18, width * 0.06));
    const headerY = Math.max(16, height - 24);
    const footerY = 20;
    const stampFontSize = clamp(width * 0.016, 8.5, 10.5);

    if (watermarkText) {
      let fontSize = clamp(width * 0.095, 24, 68);
      let textWidth = boldFont.widthOfTextAtSize(watermarkText, fontSize);
      const maxSpan = width * 0.85;

      if (textWidth > maxSpan && textWidth > 0) {
        fontSize = Math.max(12, fontSize * (maxSpan / textWidth));
        textWidth = boldFont.widthOfTextAtSize(watermarkText, fontSize);
      }

      const textHeight = boldFont.heightAtSize(fontSize, { descender: false });
      const halfW = textWidth / 2;
      const halfH = textHeight / 2;

      const rotatedCenterOffsetX = halfW * cosAngle - halfH * sinAngle;
      const rotatedCenterOffsetY = halfW * sinAngle + halfH * cosAngle;

      page.drawText(watermarkText, {
        x: width / 2 - rotatedCenterOffsetX,
        y: height / 2 - rotatedCenterOffsetY,
        size: fontSize,
        font: boldFont,
        color: watermarkColor,
        opacity: watermarkOpacity,
        rotate: degrees(angleDegrees),
      });
    }

    if (headerText) {
      const headerWidth = regularFont.widthOfTextAtSize(
        headerText,
        stampFontSize
      );
      const centeredX = Math.max(marginX, (width - headerWidth) / 2);

      page.drawText(headerText, {
        x: centeredX,
        y: headerY,
        size: stampFontSize,
        font: regularFont,
        color: stampTextColor,
        opacity: 0.9,
      });
    }

    if (footerText) {
      const footerWidth = regularFont.widthOfTextAtSize(
        footerText,
        stampFontSize
      );
      const hasBottomNumber =
        options.addPageNumbers &&
        (options.pageNumberPosition === "bottom-center" ||
          options.pageNumberPosition === "bottom-right");

      const footerX = hasBottomNumber
        ? marginX
        : Math.max(marginX, (width - footerWidth) / 2);

      page.drawText(footerText, {
        x: footerX,
        y: footerY,
        size: stampFontSize,
        font: regularFont,
        color: stampTextColor,
        opacity: 0.9,
      });
    }

    if (options.addPageNumbers) {
      const pageLabel = `Página ${i + 1} de ${totalPages}`;
      const labelWidth = regularFont.widthOfTextAtSize(pageLabel, stampFontSize);

      let labelX = (width - labelWidth) / 2;
      let labelY = footerY;

      if (options.pageNumberPosition === "bottom-right") {
        labelX = Math.max(marginX, width - marginX - labelWidth);
        labelY = footerY;
      } else if (options.pageNumberPosition === "top-right") {
        labelX = Math.max(marginX, width - marginX - labelWidth);
        labelY = headerY;
      }

      page.drawText(pageLabel, {
        x: labelX,
        y: labelY,
        size: stampFontSize,
        font: regularFont,
        color: stampTextColor,
        opacity: 0.92,
      });
    }
  }

  return pdfDoc.save({ useObjectStreams: true });
}

interface RawOutlineNode {
  title?: unknown;
  dest?: unknown;
  items?: RawOutlineNode[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveOutlinePageNumber(pdfDoc: any, dest: unknown): Promise<number | null> {
  if (!dest) return null;

  try {
    let resolvedDest: unknown = dest;
    if (typeof dest === "string" && typeof pdfDoc?.getDestination === "function") {
      resolvedDest = await pdfDoc.getDestination(dest);
    }

    if (!Array.isArray(resolvedDest) || resolvedDest.length === 0) {
      return null;
    }

    const targetRef = resolvedDest[0];
    if (targetRef == null) return null;

    if (typeof targetRef === "number" && Number.isInteger(targetRef) && targetRef >= 0) {
      return targetRef + 1;
    }

    if (typeof pdfDoc?.getPageIndex === "function") {
      const pageIndex = await pdfDoc.getPageIndex(targetRef);
      if (typeof pageIndex === "number" && Number.isInteger(pageIndex) && pageIndex >= 0) {
        return pageIndex + 1;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Extrae recursivamente el índice real (marcadores) de un documento cargado con pdfjs-dist.
 * Devuelve un arreglo vacío si el documento no contiene marcadores.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function extractPdfOutline(pdfDoc: any): Promise<PdfOutlineItem[]> {
  if (!pdfDoc || typeof pdfDoc.getOutline !== "function") {
    return [];
  }

  try {
    const rawOutline = await pdfDoc.getOutline();
    if (!Array.isArray(rawOutline) || rawOutline.length === 0) {
      return [];
    }

    const items: PdfOutlineItem[] = [];
    let counter = 0;

    const traverse = async (nodes: RawOutlineNode[], level: number): Promise<void> => {
      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;

        const rawTitle = typeof node.title === "string" ? node.title.trim() : "";
        const title = rawTitle || "Sección sin título";
        const pageNumber = await resolveOutlinePageNumber(pdfDoc, node.dest);

        counter += 1;
        items.push({
          id: `outline-${counter}`,
          title,
          pageNumber,
          level,
        });

        if (Array.isArray(node.items) && node.items.length > 0) {
          await traverse(node.items, level + 1);
        }
      }
    };

    await traverse(rawOutline as RawOutlineNode[], 0);
    return items;
  } catch {
    return [];
  }
}
