export interface OcrResult {
  text: string;
  pagesProcessed: number;
}

const OCR_RENDER_SCALE = 1.6;

/**
 * Ejecuta OCR local y secuencial en el navegador sobre un rango de páginas de un PDF.
 * Importa `tesseract.js` dinámicamente para no consumir memoria cuando no se utiliza.
 */
export async function runLocalOcr(
  pdfDoc: any,
  startPage: number,
  endPage: number,
  lang: "spa" | "eng" | "spa+eng",
  onProgress?: (info: {
    page: number;
    total: number;
    status: string;
    progress: number;
  }) => void
): Promise<OcrResult> {
  if (!pdfDoc) {
    throw new Error("No hay ningún documento PDF cargado.");
  }

  const totalDocPages = Number(pdfDoc.numPages) || 0;
  if (totalDocPages <= 0) {
    return { text: "", pagesProcessed: 0 };
  }

  const safeStart = Math.max(1, Math.min(totalDocPages, Math.floor(startPage)));
  const safeEnd = Math.max(safeStart, Math.min(totalDocPages, Math.floor(endPage)));
  const total = safeEnd - safeStart + 1;

  let currentPage = safeStart;

  onProgress?.({
    page: currentPage,
    total,
    status: "Cargando motor OCR...",
    progress: 0,
  });

  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(
    lang,
    undefined,
    onProgress
      ? {
          logger: (message) => {
            const rawProgress =
              typeof message.progress === "number" && Number.isFinite(message.progress)
                ? message.progress
                : 0;
            onProgress({
              page: currentPage,
              total,
              status: message.status || "Reconociendo texto...",
              progress: Math.max(0, Math.min(1, rawProgress)),
            });
          },
        }
      : undefined
  );

  const pageTexts: string[] = [];
  let pagesProcessed = 0;

  try {
    for (let pageNumber = safeStart; pageNumber <= safeEnd; pageNumber++) {
      currentPage = pageNumber;
      onProgress?.({
        page: pageNumber,
        total,
        status: "Renderizando página...",
        progress: 0,
      });

      const page = await pdfDoc.getPage(pageNumber);
      const canvas = document.createElement("canvas");

      try {
        const viewport = page.getViewport({ scale: OCR_RENDER_SCALE });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) {
          throw new Error("No se pudo obtener el contexto 2D del canvas para OCR.");
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        }).promise;

        const result = await worker.recognize(canvas);
        const extracted = (result?.data?.text ?? "").trim();

        if (total > 1) {
          pageTexts.push(`--- Página ${pageNumber} ---\n${extracted}`);
        } else {
          pageTexts.push(extracted);
        }

        pagesProcessed += 1;
        onProgress?.({
          page: pageNumber,
          total,
          status: "Página completada",
          progress: 1,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        if (typeof page?.cleanup === "function") {
          page.cleanup();
        }
      }
    }

    return {
      text: pageTexts.join("\n\n").trim(),
      pagesProcessed,
    };
  } finally {
    await worker.terminate();
  }
}
