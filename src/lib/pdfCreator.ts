import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "@cantoo/pdf-lib";
import type { DocBlock } from "@/lib/types";

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 56;
const CONTENT_WIDTH = A4_WIDTH - PAGE_MARGIN * 2;
const TOP_Y = A4_HEIGHT - PAGE_MARGIN;
const BOTTOM_LIMIT = PAGE_MARGIN + 18;
const FOOTER_Y = 28;
const FOOTER_FONT_SIZE = 9;
const BULLET_INDENT = 16;
const BULLET_MARKER_OFFSET = 4;

const INK_COLOR = rgb(0.102, 0.106, 0.129); // #1a1b21
const MUTED_COLOR = rgb(0.459, 0.463, 0.514); // #757683

interface FontSet {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

/**
 * Reemplaza glifos fuera de WinAnsi para evitar errores al medir o dibujar texto
 * con fuentes estándar de PDF, conservando tildes, eñes y viñetas comunes.
 */
function sanitizeForStandardFont(text: string, font: PDFFont): string {
  try {
    font.encodeText(text);
    return text;
  } catch {
    let safe = "";
    for (const char of text) {
      if (char === "\t") {
        safe += "  ";
        continue;
      }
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
 * Divide un texto en líneas ajustadas a `maxWidth` respetando saltos manuales
 * y partiendo palabras largas si superan el ancho disponible.
 */
function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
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
        let chunk = "";
        for (const char of word) {
          const nextChunk = chunk + char;
          if (
            chunk &&
            font.widthOfTextAtSize(nextChunk, fontSize) > effectiveMaxWidth
          ) {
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

function resolveBlockFont(block: DocBlock, fonts: FontSet): PDFFont {
  const isHeading = block.kind === "h1" || block.kind === "h2";
  const isBold = isHeading || Boolean(block.bold);
  const isItalic = Boolean(block.italic);

  if (isBold && isItalic) return fonts.boldItalic;
  if (isBold) return fonts.bold;
  if (isItalic) return fonts.italic;
  return fonts.regular;
}

function getBlockMetrics(block: DocBlock): {
  fontSize: number;
  lineHeight: number;
  spaceBefore: number;
  spaceAfter: number;
} {
  switch (block.kind) {
    case "h1":
      return {
        fontSize: 20,
        lineHeight: 26,
        spaceBefore: 8,
        spaceAfter: 10,
      };
    case "h2":
      return {
        fontSize: 14,
        lineHeight: 19,
        spaceBefore: 6,
        spaceAfter: 7,
      };
    case "bullet":
      return {
        fontSize: 11,
        lineHeight: 16.5,
        spaceBefore: 0,
        spaceAfter: 5,
      };
    case "p":
    default:
      return {
        fontSize: 11,
        lineHeight: 16.5,
        spaceBefore: 0,
        spaceAfter: 8,
      };
  }
}

/**
 * Crea un documento PDF A4 desde cero a partir de bloques de texto enriquecido
 * con ajuste automático de líneas, saltos de página y numeración al pie.
 */
export async function createPdfFromBlocks(
  title: string,
  blocks: DocBlock[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();

  const cleanTitle = title.trim().replace(/\.pdf$/i, "");
  if (cleanTitle) {
    pdfDoc.setTitle(cleanTitle);
  }
  pdfDoc.setCreator("Lector Local PDF");

  const fonts: FontSet = {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    italic: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
  };

  let currentPage: PDFPage = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  let cursorY = TOP_Y;

  const startNewPage = () => {
    currentPage = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    cursorY = TOP_Y;
  };

  for (const block of blocks) {
    const metrics = getBlockMetrics(block);
    const font = resolveBlockFont(block, fonts);
    const isBullet = block.kind === "bullet";
    const trimmed = block.text.trim();

    if (!trimmed) {
      if (block.kind === "p" && cursorY < TOP_Y) {
        const blankStep = metrics.lineHeight * 0.75;
        if (cursorY - blankStep >= BOTTOM_LIMIT) {
          cursorY -= blankStep;
        }
      }
      continue;
    }

    const isAtPageTop = Math.abs(cursorY - TOP_Y) < 0.5;
    if (!isAtPageTop && metrics.spaceBefore > 0) {
      if (cursorY - metrics.spaceBefore - metrics.lineHeight < BOTTOM_LIMIT) {
        startNewPage();
      } else {
        cursorY -= metrics.spaceBefore;
      }
    }

    const maxTextWidth = isBullet
      ? CONTENT_WIDTH - BULLET_INDENT
      : CONTENT_WIDTH;
    const lines = wrapText(block.text, font, metrics.fontSize, maxTextWidth);
    const xPos = isBullet ? PAGE_MARGIN + BULLET_INDENT : PAGE_MARGIN;

    lines.forEach((line, lineIndex) => {
      if (cursorY - metrics.lineHeight < BOTTOM_LIMIT) {
        startNewPage();
      }

      const baselineY = cursorY - metrics.fontSize;

      if (isBullet && lineIndex === 0) {
        currentPage.drawText("•", {
          x: PAGE_MARGIN + BULLET_MARKER_OFFSET,
          y: baselineY,
          size: metrics.fontSize,
          font: fonts.bold,
          color: INK_COLOR,
        });
      }

      if (line.length > 0) {
        currentPage.drawText(line, {
          x: xPos,
          y: baselineY,
          size: metrics.fontSize,
          font,
          color: INK_COLOR,
        });
      }

      cursorY -= metrics.lineHeight;
    });

    cursorY -= metrics.spaceAfter;
  }

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  pages.forEach((page, index) => {
    const label = `${index + 1} / ${totalPages}`;
    const labelWidth = fonts.regular.widthOfTextAtSize(label, FOOTER_FONT_SIZE);
    page.drawText(label, {
      x: (A4_WIDTH - labelWidth) / 2,
      y: FOOTER_Y,
      size: FOOTER_FONT_SIZE,
      font: fonts.regular,
      color: MUTED_COLOR,
    });
  });

  return pdfDoc.save({ useObjectStreams: true });
}

type EncryptablePdfDocument = PDFDocument & {
  encrypt?: (options: {
    userPassword?: string;
    ownerPassword?: string;
    permissions?: {
      printing?: boolean | "lowResolution" | "highResolution";
      modifying?: boolean;
      copying?: boolean;
    };
  }) => void;
};

/**
 * Protege un PDF existente con contraseña de usuario y restricciones de edición
 * de forma local usando `@cantoo/pdf-lib`.
 */
export async function protectPdfWithPassword(
  originalBytes: Uint8Array,
  userPassword: string
): Promise<Uint8Array> {
  if (!originalBytes || originalBytes.byteLength === 0) {
    throw new Error("No se encontró contenido válido en el documento PDF.");
  }

  if (!userPassword || userPassword.length === 0) {
    throw new Error("Debes ingresar una contraseña para proteger el PDF.");
  }

  const pdfDoc = await PDFDocument.load(originalBytes, {
    ignoreEncryption: true,
  });

  const encryptableDoc = pdfDoc as EncryptablePdfDocument;
  if (typeof encryptableDoc.encrypt !== "function") {
    throw new Error(
      "La versión instalada de @cantoo/pdf-lib no incluye soporte para cifrar documentos PDF con contraseña."
    );
  }

  encryptableDoc.encrypt({
    userPassword,
    ownerPassword: userPassword,
    permissions: {
      printing: "highResolution",
      modifying: false,
      copying: true,
    },
  });

  return pdfDoc.save({ useObjectStreams: true });
}
