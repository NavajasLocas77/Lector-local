import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import type { DocBlock, DocBlockKind } from "@/lib/types";

interface RawTextItem {
  str?: string;
  transform?: number[];
  height?: number;
  hasEOL?: boolean;
}

interface TextLine {
  y: number;
  fontSize: number;
  text: string;
}

/**
 * Extracts structured editable blocks (h1, h2, p, bullet) from a loaded pdfjs-dist document.
 * Runs 100 % locally inside the browser/Tauri WebView without uploading the PDF anywhere.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function extractPdfToBlocks(pdfDoc: any): Promise<DocBlock[]> {
  const totalPages: number = pdfDoc.numPages || 0;
  const allLines: TextLine[] = [];
  const fontSizes: number[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    try {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const items = (content.items || []) as RawTextItem[];

      const lineBuckets: { y: number; sizeSum: number; count: number; parts: string[] }[] = [];

      for (const item of items) {
        const raw = item.str ?? "";
        if (!raw.trim()) continue;
        const y = item.transform ? Math.round(item.transform[5]) : 0;
        const size =
          item.height && item.height > 0
            ? item.height
            : item.transform
            ? Math.hypot(item.transform[0] || 0, item.transform[1] || 0) || 11
            : 11;

        fontSizes.push(size);

        let bucket = lineBuckets.find((b) => Math.abs(b.y - y) <= 4);
        if (!bucket) {
          bucket = { y, sizeSum: 0, count: 0, parts: [] };
          lineBuckets.push(bucket);
        }
        bucket.parts.push(raw);
        bucket.sizeSum += size;
        bucket.count += 1;
      }

      // Sort top-to-bottom in PDF coordinates (higher Y is higher on page)
      lineBuckets.sort((a, b) => b.y - a.y);

      for (const b of lineBuckets) {
        const text = b.parts.join(" ").replace(/\s+/g, " ").trim();
        if (!text) continue;
        allLines.push({
          y: b.y,
          fontSize: b.sizeSum / Math.max(1, b.count),
          text,
        });
      }

      if (typeof page.cleanup === "function") {
        page.cleanup();
      }
    } catch {
      // Skip unreadable page safely
    }
  }

  if (allLines.length === 0) {
    return [
      {
        id: `blk-${Date.now()}-0`,
        kind: "p",
        text: "No se encontró texto seleccionable en este PDF (puede ser una imagen escaneada).",
      },
    ];
  }

  // Estimate body font size using the median
  fontSizes.sort((a, b) => a - b);
  const bodySize = fontSizes[Math.floor(fontSizes.length / 2)] || 11;

  const blocks: DocBlock[] = [];
  let pendingParagraph = "";

  const flushParagraph = () => {
    const clean = pendingParagraph.trim();
    if (!clean) return;
    blocks.push({
      id: `blk-${Date.now()}-${blocks.length}`,
      kind: "p",
      text: clean,
    });
    pendingParagraph = "";
  };

  for (const line of allLines) {
    const text = line.text;
    const isBullet = /^(?:[•◦▪\-–—]|\d+[\.\)])\s+/.test(text);
    const isH1 = line.fontSize >= bodySize * 1.4 && text.length <= 120;
    const isH2 =
      !isH1 && line.fontSize >= bodySize * 1.18 && text.length <= 120;

    if (isH1 || isH2) {
      flushParagraph();
      const kind: DocBlockKind = isH1 ? "h1" : "h2";
      blocks.push({
        id: `blk-${Date.now()}-${blocks.length}`,
        kind,
        text,
        bold: true,
      });
    } else if (isBullet) {
      flushParagraph();
      blocks.push({
        id: `blk-${Date.now()}-${blocks.length}`,
        kind: "bullet",
        text: text.replace(/^(?:[•◦▪\-–—])\s+/, "").trim(),
      });
    } else {
      if (pendingParagraph) {
        pendingParagraph += " " + text;
        // Split paragraph naturally if it ends with sentence punctuation and is long
        if (/[.!?…]$/.test(text) && pendingParagraph.length > 220) {
          flushParagraph();
        }
      } else {
        pendingParagraph = text;
      }
    }
  }

  flushParagraph();
  return blocks;
}

/**
 * Exports editable blocks as a genuine Microsoft Word (.docx) file.
 */
export async function exportBlocksToDocx(
  title: string,
  blocks: DocBlock[]
): Promise<Uint8Array> {
  const children: Paragraph[] = blocks.map((block) => {
    const run = new TextRun({
      text: block.text,
      bold: block.bold || block.kind === "h1" || block.kind === "h2",
      italics: block.italic,
      size:
        block.kind === "h1" ? 32 : block.kind === "h2" ? 26 : 22, // half-points
    });

    if (block.kind === "h1") {
      return new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [run],
      });
    }

    if (block.kind === "h2") {
      return new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 90 },
        children: [run],
      });
    }

    if (block.kind === "bullet") {
      return new Paragraph({
        bullet: { level: 0 },
        spacing: { after: 80 },
        children: [run],
      });
    }

    return new Paragraph({
      spacing: { after: 120 },
      children: [run],
    });
  });

  const doc = new Document({
    title,
    sections: [
      {
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  return new Uint8Array(await blob.arrayBuffer());
}
