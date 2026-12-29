import type { PdfAnnotation } from "@/lib/types";

export interface CitationSet {
  title: string;
  author: string;
  year: string;
  doi: string | null;
  apa: string;
  ieee: string;
  bibtex: string;
}

const DOI_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)\b/i;

function stripPdfExtension(fileName: string): string {
  return fileName.replace(/\.pdf$/i, "").trim() || "Documento PDF";
}

function sanitizeTsvField(value: string): string {
  return value
    .replace(/\t+/g, " ")
    .replace(/\r?\n/g, "<br>")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanMetadataString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

function extractYearFromPdfDate(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const match = raw.match(/(?:D:)?((?:19|20)\d{2})/);
  return match ? match[1] : null;
}

function getXmpValue(metadata: any, keys: string[]): string {
  if (!metadata || typeof metadata.get !== "function") return "";
  for (const key of keys) {
    const val = metadata.get(key);
    if (Array.isArray(val)) {
      const joined = val.map((item) => cleanMetadataString(item)).filter(Boolean).join(", ");
      if (joined) return joined;
    } else {
      const cleaned = cleanMetadataString(val);
      if (cleaned) return cleaned;
    }
  }
  return "";
}

function normalizeBibtexKey(author: string, year: string, title: string): string {
  const toAsciiToken = (input: string) =>
    input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");

  const firstAuthorWord = toAsciiToken(author.split(/[\s,;]+/)[0] || "") || "autor";
  const yearToken = /^\d{4}$/.test(year) ? year : "sf";
  const firstTitleWord =
    toAsciiToken(title.split(/\s+/).find((w) => w.length > 2) || title.split(/\s+/)[0] || "") ||
    "documento";

  return `${firstAuthorWord}${yearToken}${firstTitleWord}`;
}

function escapeBibtexValue(value: string): string {
  return value.replace(/[{}]/g, "").trim();
}

/**
 * Renderiza una sola página del PDF en un canvas temporal y la exporta como Blob PNG
 * sin convertirla a Base64 en memoria.
 */
export async function exportPageToPng(
  pdfDoc: any,
  pageNumber: number,
  scale = 2
): Promise<Blob> {
  if (!pdfDoc) {
    throw new Error("No hay ningún documento PDF cargado.");
  }

  const totalPages = Number(pdfDoc.numPages) || 0;
  if (totalPages <= 0) {
    throw new Error("El documento PDF no contiene páginas.");
  }

  const safePageNumber = Math.max(1, Math.min(totalPages, Math.floor(pageNumber)));
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 2;

  const page = await pdfDoc.getPage(safePageNumber);
  const canvas = document.createElement("canvas");

  try {
    const viewport = page.getViewport({ scale: safeScale });
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("No se pudo obtener el contexto 2D del canvas.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error(`No se pudo convertir la página ${safePageNumber} a PNG.`));
        }
      }, "image/png");
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    if (typeof page?.cleanup === "function") {
      page.cleanup();
    }
  }
}

/**
 * Genera un archivo TSV UTF-8 listo para importar en Anki con formato:
 * `Pregunta/Resaltado\tNota/Contexto · Pág. X`
 */
export function exportAnnotationsToAnkiTsv(
  fileName: string,
  annotations: PdfAnnotation[]
): string {
  const docLabel = sanitizeTsvField(stripPdfExtension(fileName));
  const sorted = [...annotations].sort((a, b) => a.pageNumber - b.pageNumber);
  const lines: string[] = [];

  for (const annotation of sorted) {
    let front = "";
    let contextLabel = "";

    if (annotation.kind === "highlight") {
      front = cleanMetadataString(annotation.text);
      contextLabel = "Resaltado";
    } else if (annotation.kind === "underline") {
      front = cleanMetadataString(annotation.text);
      contextLabel = "Subrayado";
    } else if (annotation.kind === "note") {
      front = cleanMetadataString(annotation.content);
      contextLabel = "Nota";
    } else if (annotation.kind === "text") {
      front = cleanMetadataString(annotation.content);
      contextLabel = "Texto";
    } else {
      continue;
    }

    if (!front) continue;

    const cleanFront = sanitizeTsvField(front);
    const cleanBack = sanitizeTsvField(
      `${contextLabel} (${docLabel}) · Pág. ${annotation.pageNumber}`
    );

    lines.push(`${cleanFront}\t${cleanBack}`);
  }

  return lines.join("\n");
}

/**
 * Extrae metadatos del PDF y busca un DOI en la página 1 para generar citas
 * formateadas en APA 7, IEEE y BibTeX.
 */
export async function extractCitations(
  pdfDoc: any,
  fileName: string
): Promise<CitationSet> {
  if (!pdfDoc) {
    throw new Error("No hay ningún documento PDF cargado.");
  }

  const fallbackTitle = stripPdfExtension(fileName);
  let rawTitle = "";
  let rawAuthor = "";
  let year: string | null = null;

  try {
    const metaResult = await pdfDoc.getMetadata();
    const info = metaResult?.info as Record<string, unknown> | undefined;
    const xmp = metaResult?.metadata;

    rawTitle =
      cleanMetadataString(info?.Title) ||
      getXmpValue(xmp, ["dc:title", "pdf:title"]);

    rawAuthor =
      cleanMetadataString(info?.Author) ||
      getXmpValue(xmp, ["dc:creator", "pdf:author"]);

    year =
      extractYearFromPdfDate(info?.CreationDate) ||
      extractYearFromPdfDate(info?.ModDate) ||
      extractYearFromPdfDate(getXmpValue(xmp, ["xmp:CreateDate", "dc:date", "xmp:ModifyDate"]));
  } catch {
    // Algunos PDFs tienen metadatos dañados; se usan valores de respaldo.
  }

  let doi: string | null = null;

  if ((Number(pdfDoc.numPages) || 0) >= 1) {
    const page1 = await pdfDoc.getPage(1);
    try {
      const textContent = await page1.getTextContent();
      const items = Array.isArray(textContent?.items) ? textContent.items : [];
      const page1Text = items
        .map((item: { str?: string }) => (typeof item?.str === "string" ? item.str : ""))
        .join(" ");

      const doiMatch = page1Text.match(DOI_REGEX);
      if (doiMatch?.[1]) {
        doi = doiMatch[1].replace(/[.,;)\]]+$/, "");
      }
    } finally {
      if (typeof page1?.cleanup === "function") {
        page1.cleanup();
      }
    }
  }

  const title =
    rawTitle && !/^untitled$/i.test(rawTitle) ? rawTitle : fallbackTitle;
  const author = rawAuthor || "Autor desconocido";
  const resolvedYear = year || "s. f.";

  const doiUrl = doi ? `https://doi.org/${doi}` : null;

  const apa = doiUrl
    ? `${author}. (${resolvedYear}). *${title}*. ${doiUrl}`
    : `${author}. (${resolvedYear}). *${title}*.`;

  const ieee = doi
    ? `${author}, "${title}," ${resolvedYear}, doi: ${doi}.`
    : `${author}, "${title}," ${resolvedYear}.`;

  const bibKey = normalizeBibtexKey(author, resolvedYear, title);
  const entryType = doi ? "article" : "misc";
  const bibLines = [
    `@${entryType}{${bibKey},`,
    `  author = {${escapeBibtexValue(author)}},`,
    `  title = {${escapeBibtexValue(title)}},`,
    `  year = {${escapeBibtexValue(resolvedYear)}}${doi ? "," : ""}`,
  ];

  if (doi && doiUrl) {
    bibLines.push(`  doi = {${escapeBibtexValue(doi)}},`);
    bibLines.push(`  url = {${escapeBibtexValue(doiUrl)}}`);
  }

  bibLines.push("}");

  return {
    title,
    author,
    year: resolvedYear,
    doi,
    apa,
    ieee,
    bibtex: bibLines.join("\n"),
  };
}
