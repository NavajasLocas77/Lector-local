import type { PDFFont, PDFPage } from "@cantoo/pdf-lib";
import type { Paragraph as DocxParagraph, Table as DocxTable, TextRun as DocxTextRun } from "docx";

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const A4_MARGIN = 56;
const A4_CONTENT_WIDTH = A4_WIDTH - A4_MARGIN * 2;
const A4_TOP_Y = A4_HEIGHT - A4_MARGIN;
const A4_BOTTOM_LIMIT = A4_MARGIN + 20;
const A4_FOOTER_Y = 28;
const A4_FOOTER_FONT_SIZE = 9;

const SLIDE_WIDTH = 960;
const SLIDE_HEIGHT = 540;
const SLIDE_MARGIN_X = 64;
const SLIDE_TOP_Y = SLIDE_HEIGHT - 54;
const SLIDE_BOTTOM_LIMIT = 56;
const SLIDE_CONTENT_WIDTH = SLIDE_WIDTH - SLIDE_MARGIN_X * 2;

const COLOR_INK = { r: 0.102, g: 0.106, b: 0.129 }; // #1a1b21
const COLOR_MUTED = { r: 0.459, g: 0.463, b: 0.514 }; // #757683
const COLOR_ACCENT = { r: 0.145, g: 0.388, b: 0.922 }; // #2563eb
const COLOR_BORDER = { r: 0.82, g: 0.84, b: 0.87 }; // #d1d6de
const COLOR_HEADER_BG = { r: 0.945, g: 0.957, b: 0.976 }; // #f1f4f9

interface FontSet {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

interface TextStyleState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

interface StyledSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

type PdfBlockItem =
  | {
      type: "heading";
      level: 1 | 2 | 3;
      segments: StyledSegment[];
    }
  | {
      type: "paragraph";
      segments: StyledSegment[];
    }
  | {
      type: "listItem";
      ordered: boolean;
      index: number;
      segments: StyledSegment[];
    }
  | {
      type: "table";
      rows: Array<Array<{ isHeader: boolean; segments: StyledSegment[] }>>;
    };

export interface ConvertedSlide {
  id: string;
  title: string;
  body: string;
}

function cleanBaseTitle(fileName: string, extensionPattern: RegExp, fallback: string): string {
  const cleaned = fileName.replace(extensionPattern, "").trim();
  return cleaned || fallback;
}

/**
 * Reemplaza glifos fuera de WinAnsi para evitar errores al medir o dibujar texto
 * con fuentes estándar de PDF, conservando tildes, eñes y signos comunes.
 */
function sanitizeWinAnsi(text: string, font: PDFFont): string {
  const normalized = text
    .normalize("NFC")
    .replace(/\u00A0/g, " ")
    .replace(/\t/g, "  ");
  try {
    font.encodeText(normalized);
    return normalized;
  } catch {
    let safe = "";
    for (const char of normalized) {
      if (char === "\r" || char === "\n") {
        safe += char;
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

function resolveFont(style: Pick<TextStyleState, "bold" | "italic">, fonts: FontSet): PDFFont {
  if (style.bold && style.italic) return fonts.boldItalic;
  if (style.bold) return fonts.bold;
  if (style.italic) return fonts.italic;
  return fonts.regular;
}

function wrapPlainText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safeText = sanitizeWinAnsi(text, font);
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

function normalizeInlineText(text: string): string {
  return text.replace(/\u00A0/g, " ").replace(/[\r\n\t]+/g, " ");
}

function readInlineStyleOverrides(el: Element, base: TextStyleState): TextStyleState {
  const tag = el.tagName.toLowerCase();
  const next: TextStyleState = { ...base };

  if (tag === "b" || tag === "strong" || tag === "th") next.bold = true;
  if (tag === "i" || tag === "em") next.italic = true;
  if (tag === "u") next.underline = true;

  const styleAttr = el.getAttribute("style")?.toLowerCase() ?? "";
  if (styleAttr) {
    if (/font-weight\s*:\s*(bold|[6-9]\d\d)/.test(styleAttr)) {
      next.bold = true;
    }
    if (/font-style\s*:\s*italic/.test(styleAttr)) {
      next.italic = true;
    }
    if (/text-decoration[^;]*underline/.test(styleAttr)) {
      next.underline = true;
    }
  }

  return next;
}

function collectStyledSegments(
  node: Node,
  style: TextStyleState,
  target: StyledSegment[]
): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = normalizeInlineText(node.textContent ?? "");
    if (!raw) return;
    pushStyledSegment(target, { text: raw, ...style });
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === "script" || tag === "style" || tag === "noscript") {
    return;
  }

  if (tag === "br") {
    pushStyledSegment(target, { text: "\n", ...style });
    return;
  }

  const nextStyle = readInlineStyleOverrides(el, style);
  const isBlockDivider =
    tag === "p" || tag === "div" || tag === "li" || tag === "blockquote";

  if (isBlockDivider && target.length > 0) {
    const last = target[target.length - 1];
    if (!last.text.endsWith("\n")) {
      pushStyledSegment(target, { text: "\n", ...style });
    }
  }

  for (const child of Array.from(el.childNodes)) {
    collectStyledSegments(child, nextStyle, target);
  }
}

function pushStyledSegment(target: StyledSegment[], segment: StyledSegment): void {
  if (!segment.text) return;
  const prev = target[target.length - 1];
  if (
    prev &&
    prev.bold === segment.bold &&
    prev.italic === segment.italic &&
    prev.underline === segment.underline
  ) {
    prev.text += segment.text;
    return;
  }
  target.push(segment);
}

function trimSegments(segments: StyledSegment[]): StyledSegment[] {
  const result = segments.map((s) => ({ ...s }));

  while (result.length > 0) {
    result[0].text = result[0].text.replace(/^[ \t]+/, "");
    if (result[0].text.length === 0) {
      result.shift();
    } else {
      break;
    }
  }

  while (result.length > 0) {
    const last = result[result.length - 1];
    last.text = last.text.replace(/[ \t]+$/, "");
    if (last.text.length === 0) {
      result.pop();
    } else {
      break;
    }
  }

  return result;
}

function segmentsHaveContent(segments: StyledSegment[]): boolean {
  return segments.some((s) => s.text.trim().length > 0 || s.text.includes("\n"));
}

function parseHtmlDocument(html: string): Document {
  if (typeof DOMParser === "undefined") {
    throw new Error("Esta conversión requiere un entorno de navegador con DOMParser.");
  }
  return new DOMParser().parseFromString(html || "", "text/html");
}

function getDirectTableRows(tableEl: Element): Element[] {
  const rows: Element[] = [];
  for (const child of Array.from(tableEl.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === "tr") {
      rows.push(child);
    } else if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
      for (const sub of Array.from(child.children)) {
        if (sub.tagName.toLowerCase() === "tr") {
          rows.push(sub);
        }
      }
    }
  }
  return rows;
}

/**
 * 1. Convierte un archivo .docx local a HTML limpio usando mammoth.
 */
export async function docxFileToHtml(
  file: File
): Promise<{ title: string; html: string }> {
  const arrayBuffer = await file.arrayBuffer();
  const mammothModule = await import("mammoth");
  const mammoth =
    typeof mammothModule.convertToHtml === "function"
      ? mammothModule
      : (mammothModule as unknown as { default: typeof mammothModule }).default;

  const result = await mammoth.convertToHtml({ arrayBuffer });
  const rawHtml = (result?.value ?? "").trim();
  const safeHtml = rawHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .trim();

  return {
    title: cleanBaseTitle(file.name, /\.docx?$/i, "Documento Word"),
    html: safeHtml || "<p></p>",
  };
}

/**
 * 2. Convierte HTML (proveniente de WordSheetEditor) a bytes .docx reales usando `docx`.
 */
export async function htmlToDocxBytes(
  title: string,
  html: string
): Promise<Uint8Array> {
  const dom = parseHtmlDocument(html);
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    LevelFormat,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    UnderlineType,
    WidthType,
  } = await import("docx");

  const docChildren: Array<DocxParagraph | DocxTable> = [];
  let orderedListInstance = 0;

  const segmentsToRuns = (
    segments: StyledSegment[],
    options: { fontSizeHalfPoints?: number; forceBold?: boolean } = {}
  ): DocxTextRun[] => {
    const runs: DocxTextRun[] = [];
    const { fontSizeHalfPoints, forceBold = false } = options;

    for (const seg of segments) {
      const parts = seg.text.split("\n");
      parts.forEach((part, index) => {
        if (index > 0) {
          runs.push(new TextRun({ break: 1 }));
        }
        if (part.length > 0) {
          runs.push(
            new TextRun({
              text: part,
              bold: forceBold || seg.bold || undefined,
              italics: seg.italic || undefined,
              underline: seg.underline ? { type: UnderlineType.SINGLE } : undefined,
              size: fontSizeHalfPoints,
            })
          );
        }
      });
    }

    return runs;
  };

  const extractInlineSegments = (
    el: Element,
    initialStyle: TextStyleState = { bold: false, italic: false, underline: false }
  ): StyledSegment[] => {
    const segments: StyledSegment[] = [];
    for (const child of Array.from(el.childNodes)) {
      collectStyledSegments(child, initialStyle, segments);
    }
    return trimSegments(segments);
  };

  const hasBlockChildren = (el: Element): boolean => {
    return Array.from(el.children).some((child) => {
      const tag = child.tagName.toLowerCase();
      return (
        tag === "h1" ||
        tag === "h2" ||
        tag === "h3" ||
        tag === "h4" ||
        tag === "h5" ||
        tag === "h6" ||
        tag === "p" ||
        tag === "ul" ||
        tag === "ol" ||
        tag === "table" ||
        tag === "div" ||
        tag === "blockquote"
      );
    });
  };

  const processList = (listEl: Element, ordered: boolean, level: number) => {
    const instanceId = ordered ? ++orderedListInstance : 0;
    const clampedLevel = Math.min(Math.max(level, 0), 8);

    for (const child of Array.from(listEl.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") {
        processList(child, tag === "ol", clampedLevel + 1);
        continue;
      }
      if (tag !== "li") continue;

      const inlineSegs: StyledSegment[] = [];
      const nestedLists: Array<{ el: Element; ordered: boolean }> = [];

      for (const liChild of Array.from(child.childNodes)) {
        if (liChild.nodeType === Node.ELEMENT_NODE) {
          const liChildTag = (liChild as Element).tagName.toLowerCase();
          if (liChildTag === "ul" || liChildTag === "ol") {
            nestedLists.push({
              el: liChild as Element,
              ordered: liChildTag === "ol",
            });
            continue;
          }
        }
        collectStyledSegments(
          liChild,
          { bold: false, italic: false, underline: false },
          inlineSegs
        );
      }

      const trimmed = trimSegments(inlineSegs);
      const runs = segmentsToRuns(trimmed, { fontSizeHalfPoints: 22 });

      if (ordered) {
        docChildren.push(
          new Paragraph({
            numbering: {
              reference: "ordered-list",
              level: clampedLevel,
              instance: instanceId,
            },
            spacing: { after: 80 },
            children: runs.length > 0 ? runs : [new TextRun("")],
          })
        );
      } else {
        docChildren.push(
          new Paragraph({
            bullet: { level: clampedLevel },
            spacing: { after: 80 },
            children: runs.length > 0 ? runs : [new TextRun("")],
          })
        );
      }

      for (const nested of nestedLists) {
        processList(nested.el, nested.ordered, clampedLevel + 1);
      }
    }
  };

  const processTable = (tableEl: Element) => {
    const trElements = getDirectTableRows(tableEl);
    if (trElements.length === 0) return;

    const borderSpec = {
      style: BorderStyle.SINGLE,
      size: 4,
      color: "D1D5DB",
    };

    const docxRows = trElements
      .map((tr) => {
        const cellElements = Array.from(tr.children).filter((c) => {
          const t = c.tagName.toLowerCase();
          return t === "td" || t === "th";
        });
        if (cellElements.length === 0) return null;

        const docxCells = cellElements.map((cellEl) => {
          const isHeader = cellEl.tagName.toLowerCase() === "th";
          const segments = extractInlineSegments(cellEl, {
            bold: isHeader,
            italic: false,
            underline: false,
          });
          const runs = segmentsToRuns(segments, {
            fontSizeHalfPoints: 20,
            forceBold: isHeader,
          });

          return new TableCell({
            shading: isHeader
              ? { fill: "F1F5F9", type: ShadingType.CLEAR, color: "auto" }
              : undefined,
            margins: { top: 100, bottom: 100, left: 120, right: 120 },
            borders: {
              top: borderSpec,
              bottom: borderSpec,
              left: borderSpec,
              right: borderSpec,
            },
            children: [
              new Paragraph({
                spacing: { after: 0 },
                children: runs.length > 0 ? runs : [new TextRun("")],
              }),
            ],
          });
        });

        return new TableRow({
          tableHeader: cellElements.every(
            (c) => c.tagName.toLowerCase() === "th"
          ),
          children: docxCells,
        });
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (docxRows.length === 0) return;

    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: docxRows,
      })
    );
    docChildren.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
  };

  const processNode = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = normalizeInlineText(node.textContent ?? "").trim();
      if (!text) return;
      docChildren.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text, size: 22 })],
        })
      );
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (tag === "script" || tag === "style" || tag === "noscript") return;

    if (tag === "h1") {
      const runs = segmentsToRuns(extractInlineSegments(el), {
        fontSizeHalfPoints: 32,
        forceBold: true,
      });
      docChildren.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
          children: runs.length > 0 ? runs : [new TextRun("")],
        })
      );
      return;
    }

    if (tag === "h2") {
      const runs = segmentsToRuns(extractInlineSegments(el), {
        fontSizeHalfPoints: 26,
        forceBold: true,
      });
      docChildren.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 180, after: 90 },
          children: runs.length > 0 ? runs : [new TextRun("")],
        })
      );
      return;
    }

    if (tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") {
      const runs = segmentsToRuns(extractInlineSegments(el), {
        fontSizeHalfPoints: 24,
        forceBold: true,
      });
      docChildren.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 140, after: 70 },
          children: runs.length > 0 ? runs : [new TextRun("")],
        })
      );
      return;
    }

    if (tag === "ul") {
      processList(el, false, 0);
      return;
    }

    if (tag === "ol") {
      processList(el, true, 0);
      return;
    }

    if (tag === "table") {
      processTable(el);
      return;
    }

    if (tag === "br") {
      docChildren.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      return;
    }

    if ((tag === "div" || tag === "section" || tag === "article" || tag === "blockquote") && hasBlockChildren(el)) {
      for (const child of Array.from(el.childNodes)) {
        processNode(child);
      }
      return;
    }

    const segments = extractInlineSegments(el);
    const runs = segmentsToRuns(segments, { fontSizeHalfPoints: 22 });
    docChildren.push(
      new Paragraph({
        spacing: { after: 120 },
        children: runs,
      })
    );
  };

  for (const child of Array.from(dom.body.childNodes)) {
    processNode(child);
  }

  if (docChildren.length === 0) {
    docChildren.push(new Paragraph(""));
  }

  const cleanTitle = cleanBaseTitle(title, /\.docx?$/i, "Documento");

  const doc = new Document({
    title: cleanTitle,
    creator: "Lector Local PDF",
    numbering: {
      config: [
        {
          reference: "ordered-list",
          levels: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => ({
            level: lvl,
            format: LevelFormat.DECIMAL,
            text: `%${lvl + 1}.`,
            alignment: AlignmentType.START,
            style: {
              paragraph: {
                indent: { left: 720 * (lvl + 1), hanging: 360 },
              },
            },
          })),
        },
      ],
    },
    sections: [
      {
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Envuelve segmentos con estilos mixtos (negrita, cursiva, subrayado) en líneas
 * respetando saltos manuales `\n` y el ancho máximo `maxWidth`.
 */
function wrapStyledSegments(
  segments: StyledSegment[],
  fonts: FontSet,
  fontSize: number,
  maxWidth: number
): StyledSegment[][] {
  const effectiveMaxWidth = Math.max(fontSize, maxWidth);
  const lines: StyledSegment[][] = [];
  let currentLine: StyledSegment[] = [];
  let currentWidth = 0;

  const flushLine = () => {
    lines.push(currentLine);
    currentLine = [];
    currentWidth = 0;
  };

  const appendToLine = (seg: StyledSegment, width: number) => {
    pushStyledSegment(currentLine, seg);
    currentWidth += width;
  };

  for (const rawSegment of segments) {
    const font = resolveFont(rawSegment, fonts);
    const safeText = sanitizeWinAnsi(rawSegment.text, font);
    const hardParts = safeText.split("\n");

    hardParts.forEach((part, partIndex) => {
      if (partIndex > 0) {
        flushLine();
      }
      if (!part) return;

      const tokens = part.match(/\S+|\s+/g) ?? [];
      for (const token of tokens) {
        const isWhitespace = /^\s+$/.test(token);
        if (isWhitespace && currentLine.length === 0) {
          continue;
        }

        const tokenWidth = font.widthOfTextAtSize(token, fontSize);
        if (currentWidth + tokenWidth <= effectiveMaxWidth) {
          appendToLine(
            {
              text: token,
              bold: rawSegment.bold,
              italic: rawSegment.italic,
              underline: rawSegment.underline,
            },
            tokenWidth
          );
          continue;
        }

        if (isWhitespace) {
          flushLine();
          continue;
        }

        if (currentLine.length > 0) {
          flushLine();
        }

        if (tokenWidth <= effectiveMaxWidth) {
          appendToLine(
            {
              text: token,
              bold: rawSegment.bold,
              italic: rawSegment.italic,
              underline: rawSegment.underline,
            },
            tokenWidth
          );
        } else {
          let chunk = "";
          for (const char of token) {
            const candidate = chunk + char;
            if (
              chunk &&
              font.widthOfTextAtSize(candidate, fontSize) > effectiveMaxWidth
            ) {
              appendToLine(
                {
                  text: chunk,
                  bold: rawSegment.bold,
                  italic: rawSegment.italic,
                  underline: rawSegment.underline,
                },
                font.widthOfTextAtSize(chunk, fontSize)
              );
              flushLine();
              chunk = char;
            } else {
              chunk = candidate;
            }
          }
          if (chunk) {
            appendToLine(
              {
                text: chunk,
                bold: rawSegment.bold,
                italic: rawSegment.italic,
                underline: rawSegment.underline,
              },
              font.widthOfTextAtSize(chunk, fontSize)
            );
          }
        }
      }
    });
  }

  if (currentLine.length > 0 || lines.length === 0) {
    lines.push(currentLine);
  }

  return lines;
}

/**
 * 3. Convierte el HTML de la hoja Word a un PDF A4 multipágina limpio
 * usando `@cantoo/pdf-lib` y fuentes estándar WinAnsi.
 */
export async function htmlToPdfBytes(
  title: string,
  html: string
): Promise<Uint8Array> {
  const dom = parseHtmlDocument(html);
  const { PDFDocument, StandardFonts, rgb } = await import("@cantoo/pdf-lib");

  const pdfDoc = await PDFDocument.create();
  const cleanTitle = cleanBaseTitle(title, /\.(pdf|docx?)$/i, "Documento");
  pdfDoc.setTitle(cleanTitle);
  pdfDoc.setCreator("Lector Local PDF");

  const fonts: FontSet = {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    italic: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
  };

  const ink = rgb(COLOR_INK.r, COLOR_INK.g, COLOR_INK.b);
  const muted = rgb(COLOR_MUTED.r, COLOR_MUTED.g, COLOR_MUTED.b);
  const borderColor = rgb(COLOR_BORDER.r, COLOR_BORDER.g, COLOR_BORDER.b);
  const headerBg = rgb(COLOR_HEADER_BG.r, COLOR_HEADER_BG.g, COLOR_HEADER_BG.b);

  const blocks: PdfBlockItem[] = [];

  const collectInline = (
    el: Element,
    initial: TextStyleState = { bold: false, italic: false, underline: false }
  ): StyledSegment[] => {
    const segs: StyledSegment[] = [];
    for (const child of Array.from(el.childNodes)) {
      collectStyledSegments(child, initial, segs);
    }
    return trimSegments(segs);
  };

  const hasBlockChildren = (el: Element): boolean => {
    return Array.from(el.children).some((child) => {
      const t = child.tagName.toLowerCase();
      return (
        t === "h1" ||
        t === "h2" ||
        t === "h3" ||
        t === "h4" ||
        t === "h5" ||
        t === "h6" ||
        t === "p" ||
        t === "ul" ||
        t === "ol" ||
        t === "table" ||
        t === "div" ||
        t === "blockquote"
      );
    });
  };

  const walkList = (listEl: Element, ordered: boolean) => {
    let counter = 1;
    for (const child of Array.from(listEl.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") {
        walkList(child, tag === "ol");
        continue;
      }
      if (tag !== "li") continue;

      const segs: StyledSegment[] = [];
      const nested: Array<{ el: Element; ordered: boolean }> = [];
      for (const liChild of Array.from(child.childNodes)) {
        if (liChild.nodeType === Node.ELEMENT_NODE) {
          const liTag = (liChild as Element).tagName.toLowerCase();
          if (liTag === "ul" || liTag === "ol") {
            nested.push({ el: liChild as Element, ordered: liTag === "ol" });
            continue;
          }
        }
        collectStyledSegments(
          liChild,
          { bold: false, italic: false, underline: false },
          segs
        );
      }

      const trimmed = trimSegments(segs);
      if (segmentsHaveContent(trimmed)) {
        blocks.push({
          type: "listItem",
          ordered,
          index: counter++,
          segments: trimmed,
        });
      }
      for (const sub of nested) {
        walkList(sub.el, sub.ordered);
      }
    }
  };

  const walkNode = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = normalizeInlineText(node.textContent ?? "").trim();
      if (!text) return;
      blocks.push({
        type: "paragraph",
        segments: [{ text, bold: false, italic: false, underline: false }],
      });
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (tag === "script" || tag === "style" || tag === "noscript") return;

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") {
      const level: 1 | 2 | 3 = tag === "h1" ? 1 : tag === "h2" ? 2 : 3;
      const segs = collectInline(el, { bold: true, italic: false, underline: false });
      if (segmentsHaveContent(segs)) {
        blocks.push({ type: "heading", level, segments: segs });
      }
      return;
    }

    if (tag === "ul") {
      walkList(el, false);
      return;
    }

    if (tag === "ol") {
      walkList(el, true);
      return;
    }

    if (tag === "table") {
      const trs = getDirectTableRows(el);
      const rows = trs
        .map((tr) =>
          Array.from(tr.children)
            .filter((c) => {
              const ct = c.tagName.toLowerCase();
              return ct === "td" || ct === "th";
            })
            .map((cell) => {
              const isHeader = cell.tagName.toLowerCase() === "th";
              return {
                isHeader,
                segments: collectInline(cell, {
                  bold: isHeader,
                  italic: false,
                  underline: false,
                }),
              };
            })
        )
        .filter((r) => r.length > 0);

      if (rows.length > 0) {
        blocks.push({ type: "table", rows });
      }
      return;
    }

    if (
      (tag === "div" || tag === "section" || tag === "article" || tag === "blockquote") &&
      hasBlockChildren(el)
    ) {
      for (const child of Array.from(el.childNodes)) {
        walkNode(child);
      }
      return;
    }

    const segs = collectInline(el);
    blocks.push({ type: "paragraph", segments: segs });
  };

  for (const child of Array.from(dom.body.childNodes)) {
    walkNode(child);
  }

  let currentPage: PDFPage = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  let cursorY = A4_TOP_Y;

  const startNewPage = () => {
    currentPage = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    cursorY = A4_TOP_Y;
  };

  const drawStyledLine = (
    page: PDFPage,
    lineSegments: StyledSegment[],
    startX: number,
    baselineY: number,
    fontSize: number
  ) => {
    let x = startX;
    for (const seg of lineSegments) {
      if (!seg.text) continue;
      const font = resolveFont(seg, fonts);
      const safe = sanitizeWinAnsi(seg.text, font);
      page.drawText(safe, {
        x,
        y: baselineY,
        size: fontSize,
        font,
        color: ink,
      });
      const width = font.widthOfTextAtSize(safe, fontSize);
      if (seg.underline && safe.trim().length > 0) {
        page.drawLine({
          start: { x, y: baselineY - 1.5 },
          end: { x: x + width, y: baselineY - 1.5 },
          thickness: 0.75,
          color: ink,
        });
      }
      x += width;
    }
  };

  for (const block of blocks) {
    if (block.type === "table") {
      const colCount = Math.max(...block.rows.map((r) => r.length), 1);
      const colWidth = A4_CONTENT_WIDTH / colCount;
      const cellPadX = 6;
      const cellPadY = 5;
      const tableFontSize = 10;
      const tableLineHeight = 14;

      if (cursorY < A4_TOP_Y - 1) {
        cursorY -= 4;
      }

      for (const row of block.rows) {
        const wrappedCells = row.map((cell) =>
          wrapStyledSegments(
            cell.segments,
            fonts,
            tableFontSize,
            Math.max(24, colWidth - cellPadX * 2)
          )
        );
        const maxLines = Math.max(...wrappedCells.map((c) => c.length), 1);
        const rowHeight = maxLines * tableLineHeight + cellPadY * 2;

        if (cursorY - rowHeight < A4_BOTTOM_LIMIT) {
          startNewPage();
        }

        const rowBottomY = cursorY - rowHeight;

        row.forEach((cell, colIndex) => {
          const cellX = A4_MARGIN + colIndex * colWidth;
          currentPage.drawRectangle({
            x: cellX,
            y: rowBottomY,
            width: colWidth,
            height: rowHeight,
            color: cell.isHeader ? headerBg : undefined,
            borderColor,
            borderWidth: 0.6,
          });

          const cellLines = wrappedCells[colIndex] ?? [];
          cellLines.forEach((lineSegs, lineIdx) => {
            const baselineY =
              cursorY - cellPadY - tableFontSize - lineIdx * tableLineHeight;
            drawStyledLine(
              currentPage,
              lineSegs,
              cellX + cellPadX,
              baselineY,
              tableFontSize
            );
          });
        });

        cursorY = rowBottomY;
      }

      cursorY -= 10;
      continue;
    }

    const isHeading = block.type === "heading";
    const isList = block.type === "listItem";
    const fontSize =
      block.type === "heading"
        ? block.level === 1
          ? 20
          : block.level === 2
          ? 15
          : 12.5
        : 11;
    const lineHeight =
      block.type === "heading"
        ? block.level === 1
          ? 26
          : block.level === 2
          ? 20
          : 17
        : 16.5;
    const spaceBefore =
      block.type === "heading"
        ? block.level === 1
          ? 10
          : block.level === 2
          ? 7
          : 5
        : 0;
    const spaceAfter = isHeading ? 8 : isList ? 4 : 7;

    if (!segmentsHaveContent(block.segments)) {
      if (cursorY < A4_TOP_Y - 1) {
        const blankStep = lineHeight * 0.65;
        if (cursorY - blankStep >= A4_BOTTOM_LIMIT) {
          cursorY -= blankStep;
        }
      }
      continue;
    }

    const isAtTop = Math.abs(cursorY - A4_TOP_Y) < 0.5;
    if (!isAtTop && spaceBefore > 0) {
      if (cursorY - spaceBefore - lineHeight < A4_BOTTOM_LIMIT) {
        startNewPage();
      } else {
        cursorY -= spaceBefore;
      }
    }

    const indent = isList ? 18 : 0;
    const lines = wrapStyledSegments(
      block.segments,
      fonts,
      fontSize,
      A4_CONTENT_WIDTH - indent
    );

    lines.forEach((lineSegs, lineIndex) => {
      if (cursorY - lineHeight < A4_BOTTOM_LIMIT) {
        startNewPage();
      }

      const baselineY = cursorY - fontSize;

      if (isList && lineIndex === 0) {
        const marker = block.ordered ? `${block.index}.` : "•";
        const safeMarker = sanitizeWinAnsi(marker, fonts.bold);
        currentPage.drawText(safeMarker, {
          x: A4_MARGIN + (block.ordered ? 0 : 4),
          y: baselineY,
          size: fontSize,
          font: block.ordered ? fonts.regular : fonts.bold,
          color: ink,
        });
      }

      drawStyledLine(currentPage, lineSegs, A4_MARGIN + indent, baselineY, fontSize);
      cursorY -= lineHeight;
    });

    cursorY -= spaceAfter;
  }

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  pages.forEach((page, idx) => {
    const label = sanitizeWinAnsi(`${idx + 1} / ${totalPages}`, fonts.regular);
    const labelWidth = fonts.regular.widthOfTextAtSize(label, A4_FOOTER_FONT_SIZE);
    page.drawText(label, {
      x: (A4_WIDTH - labelWidth) / 2,
      y: A4_FOOTER_Y,
      size: A4_FOOTER_FONT_SIZE,
      font: fonts.regular,
      color: muted,
    });
  });

  return pdfDoc.save({ useObjectStreams: true });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function extractParagraphsFromSlideXml(xmlText: string): string[] {
  const paragraphs: string[] = [];

  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");
    const hasParserError = doc.getElementsByTagName("parsererror").length > 0;

    if (!hasParserError) {
      const pNodes = Array.from(doc.getElementsByTagName("*")).filter(
        (el) => el.localName === "p" && el.tagName.toLowerCase().endsWith(":p")
      );

      for (const pNode of pNodes) {
        const isDrawingParagraph =
          pNode.tagName === "a:p" ||
          pNode.namespaceURI === "http://schemas.openxmlformats.org/drawingml/2006/main";
        if (!isDrawingParagraph) continue;

        let buffer = "";
        const walk = (node: Node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const el = node as Element;
          const local = el.localName;
          if (local === "t") {
            buffer += el.textContent ?? "";
            return;
          }
          if (local === "br") {
            buffer += " ";
            return;
          }
          if (local === "tab") {
            buffer += " ";
            return;
          }
          for (const child of Array.from(el.childNodes)) {
            walk(child);
          }
        };

        walk(pNode);
        const clean = buffer.replace(/\s+/g, " ").trim();
        if (clean) {
          paragraphs.push(clean);
        }
      }

      return paragraphs;
    }
  }

  // Fallback seguro basado en texto plano sin ejecutar nada
  const pMatches = xmlText.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [];
  for (const pXml of pMatches) {
    const tMatches = pXml.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    const text = tMatches
      .map((tTag) => tTag.replace(/^<a:t\b[^>]*>|<\/a:t>$/g, ""))
      .map(decodeXmlEntities)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (text) {
      paragraphs.push(text);
    }
  }

  return paragraphs;
}

/**
 * 4. Extrae las diapositivas de un archivo .pptx local usando JSZip,
 * leyendo `ppt/slides/slide1.xml`, `slide2.xml`, etc. ordenados numéricamente.
 */
export async function pptxFileToSlides(
  file: File
): Promise<{ title: string; slides: ConvertedSlide[] }> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);

  const slideEntries: Array<{ num: number; path: string }> = [];
  zip.forEach((relativePath, zipEntry) => {
    if (zipEntry.dir) return;
    const match = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (match) {
      slideEntries.push({
        num: Number.parseInt(match[1], 10),
        path: relativePath,
      });
    }
  });

  slideEntries.sort((a, b) => a.num - b.num);

  if (slideEntries.length === 0) {
    throw new Error("No se encontraron diapositivas en el archivo .pptx.");
  }

  const slides: ConvertedSlide[] = [];
  for (const entry of slideEntries) {
    const zipFile = zip.file(entry.path);
    if (!zipFile) continue;
    const xmlText = await zipFile.async("string");
    const paragraphs = extractParagraphsFromSlideXml(xmlText);

    slides.push({
      id: `slide-${entry.num}`,
      title: paragraphs[0] ?? "",
      body: paragraphs.slice(1).join("\n"),
    });
  }

  return {
    title: cleanBaseTitle(file.name, /\.pptx?$/i, "Presentación"),
    slides,
  };
}

/**
 * 5. Genera un PDF panorámico 16:9 (960 × 540 pt) con una diapositiva por página.
 */
export async function slidesToPdfBytes(
  title: string,
  slides: Array<{ title: string; body: string }>
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("@cantoo/pdf-lib");

  const pdfDoc = await PDFDocument.create();
  const cleanTitle = cleanBaseTitle(title, /\.(pdf|pptx?)$/i, "Presentación");
  pdfDoc.setTitle(cleanTitle);
  pdfDoc.setCreator("Lector Local PDF");

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(COLOR_INK.r, COLOR_INK.g, COLOR_INK.b);
  const muted = rgb(COLOR_MUTED.r, COLOR_MUTED.g, COLOR_MUTED.b);
  const accent = rgb(COLOR_ACCENT.r, COLOR_ACCENT.g, COLOR_ACCENT.b);
  const border = rgb(COLOR_BORDER.r, COLOR_BORDER.g, COLOR_BORDER.b);

  const effectiveSlides =
    slides.length > 0 ? slides : [{ title: cleanTitle, body: "" }];
  const totalSlides = effectiveSlides.length;

  effectiveSlides.forEach((slide, slideIdx) => {
    const page = pdfDoc.addPage([SLIDE_WIDTH, SLIDE_HEIGHT]);

    // Barra superior sutil de acento
    page.drawRectangle({
      x: 0,
      y: SLIDE_HEIGHT - 8,
      width: SLIDE_WIDTH,
      height: 8,
      color: accent,
    });

    let cursorY = SLIDE_TOP_Y;

    const slideTitle = (slide.title || "").trim() || `Diapositiva ${slideIdx + 1}`;
    const titleFontSize = 26;
    const titleLineHeight = 34;
    const titleLines = wrapPlainText(
      slideTitle,
      boldFont,
      titleFontSize,
      SLIDE_CONTENT_WIDTH
    );

    for (const line of titleLines) {
      if (cursorY - titleLineHeight < SLIDE_BOTTOM_LIMIT + 40) break;
      const baselineY = cursorY - titleFontSize;
      page.drawText(line, {
        x: SLIDE_MARGIN_X,
        y: baselineY,
        size: titleFontSize,
        font: boldFont,
        color: ink,
      });
      cursorY -= titleLineHeight;
    }

    cursorY -= 8;
    page.drawLine({
      start: { x: SLIDE_MARGIN_X, y: cursorY },
      end: { x: SLIDE_WIDTH - SLIDE_MARGIN_X, y: cursorY },
      thickness: 1,
      color: border,
    });
    cursorY -= 22;

    const rawBodyLines = (slide.body || "").split(/\r?\n/);
    const availableHeight = Math.max(40, cursorY - SLIDE_BOTTOM_LIMIT);

    // Ajusta tamaño de fuente del cuerpo para que quepa en una diapositiva sin solapar el pie
    const sizeCandidates = [17, 15, 13.5, 12];
    let chosenFontSize = 12;
    let chosenLineHeight = 17;

    interface PreparedSlideLine {
      text: string;
      isBullet: boolean;
      isFirstLine: boolean;
      isBlank: boolean;
    }

    let preparedLines: PreparedSlideLine[] = [];

    for (const candidateSize of sizeCandidates) {
      const candidateLineHeight = Math.round(candidateSize * 1.45);
      const candidatePrepared: PreparedSlideLine[] = [];
      let totalHeight = 0;

      for (const rawLine of rawBodyLines) {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          candidatePrepared.push({
            text: "",
            isBullet: false,
            isFirstLine: true,
            isBlank: true,
          });
          totalHeight += candidateLineHeight * 0.65;
          continue;
        }

        const bulletMatch = trimmed.match(/^(?:[•◦▪\-\*–—])\s+(.*)$/);
        const isBullet = Boolean(bulletMatch);
        const contentText = bulletMatch ? bulletMatch[1] : trimmed;
        const indent = isBullet ? 20 : 0;
        const wrapped = wrapPlainText(
          contentText,
          regularFont,
          candidateSize,
          SLIDE_CONTENT_WIDTH - indent
        );

        wrapped.forEach((wLine, idx) => {
          candidatePrepared.push({
            text: wLine,
            isBullet,
            isFirstLine: idx === 0,
            isBlank: false,
          });
          totalHeight += candidateLineHeight;
        });
        totalHeight += isBullet ? 4 : 6;
      }

      chosenFontSize = candidateSize;
      chosenLineHeight = candidateLineHeight;
      preparedLines = candidatePrepared;
      if (totalHeight <= availableHeight) {
        break;
      }
    }

    for (let i = 0; i < preparedLines.length; i++) {
      const item = preparedLines[i];
      if (item.isBlank) {
        const step = chosenLineHeight * 0.65;
        if (cursorY - step >= SLIDE_BOTTOM_LIMIT) {
          cursorY -= step;
        }
        continue;
      }

      if (cursorY - chosenLineHeight < SLIDE_BOTTOM_LIMIT) {
        break;
      }

      const baselineY = cursorY - chosenFontSize;
      const indent = item.isBullet ? 20 : 0;

      if (item.isBullet && item.isFirstLine) {
        page.drawText(sanitizeWinAnsi("•", boldFont), {
          x: SLIDE_MARGIN_X + 4,
          y: baselineY,
          size: chosenFontSize,
          font: boldFont,
          color: accent,
        });
      }

      if (item.text) {
        page.drawText(item.text, {
          x: SLIDE_MARGIN_X + indent,
          y: baselineY,
          size: chosenFontSize,
          font: regularFont,
          color: ink,
        });
      }

      cursorY -= chosenLineHeight;

      const next = preparedLines[i + 1];
      if (!next || next.isFirstLine || next.isBlank) {
        cursorY -= item.isBullet ? 4 : 6;
      }
    }

    // Pie de diapositiva: título discreto a la izquierda y número a la derecha
    const footerY = 22;
    const footerSize = 10;
    const safeFooterTitle = sanitizeWinAnsi(cleanTitle, regularFont);
    page.drawText(safeFooterTitle, {
      x: SLIDE_MARGIN_X,
      y: footerY,
      size: footerSize,
      font: regularFont,
      color: muted,
    });

    const slideLabel = sanitizeWinAnsi(
      `${slideIdx + 1} / ${totalSlides}`,
      boldFont
    );
    const labelWidth = boldFont.widthOfTextAtSize(slideLabel, footerSize);
    page.drawText(slideLabel, {
      x: SLIDE_WIDTH - SLIDE_MARGIN_X - labelWidth,
      y: footerY,
      size: footerSize,
      font: boldFont,
      color: muted,
    });
  });

  return pdfDoc.save({ useObjectStreams: true });
}
