import type { PDFPage } from "@cantoo/pdf-lib";

export interface RedactionRect {
  pageNumber: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function getEffectivePageBox(page: PDFPage): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const cropBox = page.getCropBox();
  if (cropBox.width > 0 && cropBox.height > 0) {
    return cropBox;
  }
  return page.getMediaBox();
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

/**
 * Recorta los márgenes del PDF ajustando únicamente el CropBox de las páginas indicadas,
 * sin rasterizar ni duplicar recursos en memoria.
 */
export async function cropPdfMargins(
  originalBytes: Uint8Array,
  marginPercent: number,
  scope: "current" | "all",
  currentPage: number
): Promise<Uint8Array> {
  const safeMargin = clamp(marginPercent, 0, 25);
  if (safeMargin === 0) {
    return originalBytes;
  }

  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const pdfDoc = await PDFDocument.load(originalBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  if (totalPages === 0) {
    return originalBytes;
  }

  const targetIndices: number[] = [];
  if (scope === "all") {
    for (let i = 0; i < totalPages; i += 1) {
      targetIndices.push(i);
    }
  } else {
    if (!Number.isInteger(currentPage) || currentPage < 1 || currentPage > totalPages) {
      throw new Error(
        `Número de página inválido (${currentPage}). El documento tiene ${totalPages} páginas.`
      );
    }
    targetIndices.push(currentPage - 1);
  }

  const ratio = safeMargin / 100;

  for (const index of targetIndices) {
    const page = pages[index];
    const { x, y, width: w, height: h } = getEffectivePageBox(page);
    if (w <= 2 || h <= 2) continue;

    const dx = w * ratio;
    const dy = h * ratio;
    const nextWidth = w - 2 * dx;
    const nextHeight = h - 2 * dy;

    if (nextWidth > 1 && nextHeight > 1) {
      page.setCropBox(x + dx, y + dy, nextWidth, nextHeight);
    }
  }

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Aplica censura permanente real: rasteriza exclusivamente las páginas con rectángulos
 * de censura, pinta los bloques negros opacos sobre el canvas destruyendo el texto subyacente
 * y reemplaza únicamente esas páginas en el documento PDF resultante.
 */
export async function applyPermanentRedactions(
  originalBytes: Uint8Array,
  redactions: Array<{ pageNumber: number; x: number; y: number; w: number; h: number }>
): Promise<Uint8Array> {
  if (!redactions || redactions.length === 0) {
    return originalBytes;
  }

  const redactionsByPage = new Map<number, RedactionRect[]>();
  for (const rect of redactions) {
    if (!Number.isInteger(rect.pageNumber) || rect.pageNumber < 1) continue;
    const absW = Math.abs(rect.w);
    const absH = Math.abs(rect.h);
    if (!Number.isFinite(absW) || !Number.isFinite(absH) || absW <= 0 || absH <= 0) {
      continue;
    }

    const list = redactionsByPage.get(rect.pageNumber);
    if (list) {
      list.push(rect);
    } else {
      redactionsByPage.set(rect.pageNumber, [rect]);
    }
  }

  if (redactionsByPage.size === 0) {
    return originalBytes;
  }

  const [pdfjsLib, { PDFDocument }] = await Promise.all([
    import("pdfjs-dist"),
    import("@cantoo/pdf-lib"),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

  const loadingTask = pdfjsLib.getDocument({
    data: originalBytes.slice(),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
  });

  const pdf = await loadingTask.promise;

  try {
    const totalPages = pdf.numPages;
    const targetPageNumbers = Array.from(redactionsByPage.keys())
      .filter((pageNum) => pageNum >= 1 && pageNum <= totalPages)
      .sort((a, b) => a - b);

    if (targetPageNumbers.length === 0) {
      return originalBytes;
    }

    const pdfDoc = await PDFDocument.load(originalBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });

    for (const pageNumber of targetPageNumbers) {
      const pageRedactions = redactionsByPage.get(pageNumber);
      if (!pageRedactions || pageRedactions.length === 0) continue;

      const page = await pdf.getPage(pageNumber);
      const canvas = document.createElement("canvas");

      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const maxBaseSide = Math.max(baseViewport.width, baseViewport.height, 1);
        const renderScale = Math.min(2, 3200 / maxBaseSide);
        const renderViewport = page.getViewport({ scale: renderScale });

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) {
          throw new Error("No se pudo obtener el contexto 2D del canvas.");
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvas,
          canvasContext: ctx,
          viewport: renderViewport,
        }).promise;

        ctx.fillStyle = "#000000";
        for (const rect of pageRedactions) {
          const normX = Math.min(rect.x, rect.x + rect.w);
          const normY = Math.min(rect.y, rect.y + rect.h);
          const normW = Math.abs(rect.w);
          const normH = Math.abs(rect.h);

          const px = clamp(Math.floor(normX * canvas.width), 0, canvas.width);
          const py = clamp(Math.floor(normY * canvas.height), 0, canvas.height);
          const pw = Math.min(canvas.width - px, Math.ceil(normW * canvas.width));
          const ph = Math.min(canvas.height - py, Math.ceil(normH * canvas.height));

          if (pw > 0 && ph > 0) {
            ctx.fillRect(px, py, pw, ph);
          }
        }

        const pngBlob = await canvasToPngBlob(canvas);
        if (!pngBlob) {
          throw new Error(`No se pudo convertir la página ${pageNumber} censurada a PNG.`);
        }

        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        const embeddedImage = await pdfDoc.embedPng(pngBytes);

        const pageIndex = pageNumber - 1;
        const replacementPage = pdfDoc.insertPage(pageIndex, [
          baseViewport.width,
          baseViewport.height,
        ]);
        replacementPage.drawImage(embeddedImage, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
        pdfDoc.removePage(pageIndex + 1);
      } finally {
        if (typeof page.cleanup === "function") {
          page.cleanup();
        }
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    return await pdfDoc.save({ useObjectStreams: true });
  } finally {
    await pdf.cleanup?.();
    await pdf.destroy();
  }
}
