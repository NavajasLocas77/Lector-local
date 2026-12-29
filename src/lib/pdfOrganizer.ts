"use client";

import { PDFDocument, PDFName, degrees, toDegrees } from "@cantoo/pdf-lib";

async function loadPdfDocument(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes, { ignoreEncryption: true });
}

function validatePageNumber(pageNumber: number, totalPages: number): void {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > totalPages) {
    throw new Error(
      `Número de página inválido (${pageNumber}). El documento tiene ${totalPages} páginas.`
    );
  }
}

async function copyPagesIntoNewDocument(
  srcDoc: PDFDocument,
  zeroBasedIndices: number[]
): Promise<Uint8Array> {
  const targetDoc = await PDFDocument.create();
  const copiedPages = await targetDoc.copyPages(srcDoc, zeroBasedIndices);

  for (const page of copiedPages) {
    targetDoc.addPage(page);
  }

  return targetDoc.save({ useObjectStreams: true });
}

/**
 * Indica si el PDF contiene marcadores/índice interno (`/Outlines`) en su catálogo.
 */
export async function hasPdfOutlines(bytes: Uint8Array): Promise<boolean> {
  const pdfDoc = await loadPdfDocument(bytes);
  return pdfDoc.catalog.has(PDFName.of("Outlines"));
}

/**
 * Une múltiples documentos PDF en orden secuencial sin rasterizar páginas.
 */
export async function mergePdfDocuments(pdfBuffers: Uint8Array[]): Promise<Uint8Array> {
  if (pdfBuffers.length === 0) {
    throw new Error("Debes proporcionar al menos un PDF para unir.");
  }

  const mergedDoc = await PDFDocument.create();

  // Carga secuencial para mantener bajo el consumo de memoria RAM.
  for (const buffer of pdfBuffers) {
    const srcDoc = await loadPdfDocument(buffer);
    const copiedPages = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const page of copiedPages) {
      mergedDoc.addPage(page);
    }
  }

  return mergedDoc.save({ useObjectStreams: true });
}

/**
 * Rota una página específica (1-based) sumando `deltaDegrees` a su rotación actual.
 */
export async function rotatePdfPage(
  bytes: Uint8Array,
  pageNumber: number,
  deltaDegrees: number = 90
): Promise<Uint8Array> {
  const pdfDoc = await loadPdfDocument(bytes);
  validatePageNumber(pageNumber, pdfDoc.getPageCount());

  const page = pdfDoc.getPage(pageNumber - 1);
  const current = toDegrees(page.getRotation());
  const nextDegrees = (((current + deltaDegrees) % 360) + 360) % 360;
  page.setRotation(degrees(nextDegrees));

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Elimina una página específica (1-based) siempre que el documento tenga más de una página.
 */
export async function deletePdfPage(
  bytes: Uint8Array,
  pageNumber: number
): Promise<Uint8Array> {
  const pdfDoc = await loadPdfDocument(bytes);
  const totalPages = pdfDoc.getPageCount();

  if (totalPages <= 1) {
    throw new Error("No puedes eliminar la única página del documento.");
  }

  validatePageNumber(pageNumber, totalPages);
  pdfDoc.removePage(pageNumber - 1);

  return pdfDoc.save({ useObjectStreams: true });
}

/**
 * Crea un nuevo PDF copiando las páginas según el orden indicado (índices 1-based).
 */
export async function reorderPdfPages(
  bytes: Uint8Array,
  newOrderOneBased: number[]
): Promise<Uint8Array> {
  if (newOrderOneBased.length === 0) {
    throw new Error("El nuevo orden debe incluir al menos una página.");
  }

  const srcDoc = await loadPdfDocument(bytes);
  const totalPages = srcDoc.getPageCount();

  const zeroBasedIndices = newOrderOneBased.map((pageNumber) => {
    validatePageNumber(pageNumber, totalPages);
    return pageNumber - 1;
  });

  return copyPagesIntoNewDocument(srcDoc, zeroBasedIndices);
}

/**
 * Extrae el rango inclusivo `[startPage, endPage]` (1-based) e informa si el original tenía marcadores.
 */
export async function extractPdfPageRange(
  bytes: Uint8Array,
  startPage: number,
  endPage: number
): Promise<{ bytes: Uint8Array; hadOutlines: boolean }> {
  const srcDoc = await loadPdfDocument(bytes);
  const totalPages = srcDoc.getPageCount();
  const hadOutlines = srcDoc.catalog.has(PDFName.of("Outlines"));

  validatePageNumber(startPage, totalPages);
  validatePageNumber(endPage, totalPages);

  if (startPage > endPage) {
    throw new Error(
      `El rango de páginas es inválido: la página inicial (${startPage}) no puede ser mayor que la final (${endPage}).`
    );
  }

  const indices: number[] = [];
  for (let page = startPage; page <= endPage; page++) {
    indices.push(page - 1);
  }

  const resultBytes = await copyPagesIntoNewDocument(srcDoc, indices);
  return { bytes: resultBytes, hadOutlines };
}
