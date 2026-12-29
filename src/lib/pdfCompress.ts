import type { PDFRawStream as PDFRawStreamType } from "@cantoo/pdf-lib";
import type { CompressLevel } from "./types";

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  savedPercent: number;
  level: CompressLevel;
}

const BALANCED_MAX_DIMENSION = 1400;
const BALANCED_JPEG_QUALITY = 0.62;
const MAXIMUM_RENDER_SCALE = 1.2;
const MAXIMUM_JPEG_QUALITY = 0.5;

function buildResult(
  originalSize: number,
  bytes: Uint8Array,
  level: CompressLevel
): CompressResult {
  const compressedSize = bytes.byteLength;
  const savedPercent =
    originalSize > 0
      ? Math.max(0, Math.round(((originalSize - compressedSize) / originalSize) * 100))
      : 0;

  return {
    bytes,
    originalSize,
    compressedSize,
    savedPercent,
    level,
  };
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

async function compressLossless(
  originalBytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const pdfDoc = await PDFDocument.load(originalBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const saved = await pdfDoc.save({ useObjectStreams: true });
  onProgress?.(1, 1);

  return saved.byteLength > originalBytes.byteLength ? originalBytes : saved;
}

async function compressBalanced(
  originalBytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFArray } = await import(
    "@cantoo/pdf-lib"
  );

  const pdfDoc = await PDFDocument.load(originalBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const subtypeKey = PDFName.of("Subtype");
  const imageName = PDFName.of("Image");
  const filterKey = PDFName.of("Filter");
  const dctDecodeName = PDFName.of("DCTDecode");
  const smaskKey = PDFName.of("SMask");
  const widthKey = PDFName.of("Width");
  const heightKey = PDFName.of("Height");
  const colorSpaceKey = PDFName.of("ColorSpace");
  const deviceGrayName = PDFName.of("DeviceGray");
  const deviceRgbName = PDFName.of("DeviceRGB");
  const deviceCmykName = PDFName.of("DeviceCMYK");
  const decodeKey = PDFName.of("Decode");

  const jpegStreams: PDFRawStreamType[] = [];

  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;

    const { dict } = obj;
    if (dict.has(smaskKey)) continue;

    const subtype = dict.lookupMaybe(subtypeKey, PDFName);
    if (subtype !== imageName) continue;

    const filterObj = dict.lookup(filterKey);
    const isJpeg =
      filterObj === dctDecodeName ||
      (filterObj instanceof PDFArray &&
        filterObj.size() === 1 &&
        filterObj.lookup(0) === dctDecodeName);
    if (!isJpeg) continue;

    // Skip CMYK/ICCBased/Decode-customized streams to avoid color inversion in browser canvas
    const colorSpace = dict.lookup(colorSpaceKey);
    const isSafeColorSpace =
      !colorSpace ||
      colorSpace === deviceRgbName ||
      colorSpace === deviceGrayName;
    if (
      !isSafeColorSpace ||
      dict.has(decodeKey) ||
      dict.has(PDFName.of("DecodeParms"))
    ) {
      continue;
    }

    jpegStreams.push(obj);
  }

  const total = jpegStreams.length;

  for (let i = 0; i < total; i++) {
    const stream = jpegStreams[i];
    const currentBytes = stream.getContents();

    let bitmap: ImageBitmap | null = null;
    const canvas = document.createElement("canvas");

    try {
      const jpegBlob = new Blob([new Uint8Array(currentBytes)], {
        type: "image/jpeg",
      });
      bitmap = await createImageBitmap(jpegBlob);

      const srcW = bitmap.width;
      const srcH = bitmap.height;
      const maxSide = Math.max(srcW, srcH);
      const resized = maxSide > BALANCED_MAX_DIMENSION;
      const scale = resized ? BALANCED_MAX_DIMENSION / maxSide : 1;
      const dstW = Math.max(1, Math.round(srcW * scale));
      const dstH = Math.max(1, Math.round(srcH * scale));

      canvas.width = dstW;
      canvas.height = dstH;

      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) continue;

      ctx.drawImage(bitmap, 0, 0, dstW, dstH);
      bitmap.close();
      bitmap = null;

      const reencodedBlob = await canvasToJpegBlob(canvas, BALANCED_JPEG_QUALITY);
      if (!reencodedBlob || reencodedBlob.size >= currentBytes.byteLength) {
        continue;
      }

      const reencodedBytes = new Uint8Array(await reencodedBlob.arrayBuffer());
      if (reencodedBytes.byteLength < currentBytes.byteLength) {
        stream.updateContents(reencodedBytes);
        stream.dict.set(PDFName.Length, PDFNumber.of(reencodedBytes.byteLength));

        if (resized) {
          stream.dict.set(widthKey, PDFNumber.of(dstW));
          stream.dict.set(heightKey, PDFNumber.of(dstH));
        }

        // Canvas JPEG output is always 3-channel RGB/YCbCr; update DeviceGray if needed
        if (stream.dict.lookup(colorSpaceKey) === deviceGrayName) {
          stream.dict.set(colorSpaceKey, deviceRgbName);
        }
      }
    } catch {
      // Ignore individual malformed or unsupported JPEG streams
    } finally {
      if (bitmap) {
        bitmap.close();
      }
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.(i + 1, total);
    }
  }

  if (total === 0) {
    onProgress?.(1, 1);
  }

  const saved = await pdfDoc.save({ useObjectStreams: true });
  return saved.byteLength >= originalBytes.byteLength ? originalBytes : saved;
}

async function compressMaximum(
  originalBytes: Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<Uint8Array> {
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
  const outDoc = await PDFDocument.create();

  try {
    const totalPages = pdf.numPages;

    for (let i = 1; i <= totalPages; i++) {
      const page = await pdf.getPage(i);
      const canvas = document.createElement("canvas");

      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const renderViewport = page.getViewport({ scale: MAXIMUM_RENDER_SCALE });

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

        const jpgBlob = await canvasToJpegBlob(canvas, MAXIMUM_JPEG_QUALITY);
        if (!jpgBlob) {
          throw new Error(`No se pudo convertir la página ${i} a JPEG.`);
        }

        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embeddedImage = await outDoc.embedJpg(jpgBytes);

        const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
        outPage.drawImage(embeddedImage, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
      } finally {
        if (typeof page.cleanup === "function") {
          page.cleanup();
        }
        canvas.width = 0;
        canvas.height = 0;
      }

      onProgress?.(i, totalPages);
    }

    const saved = await outDoc.save({ useObjectStreams: true });
    return saved.byteLength < originalBytes.byteLength ? saved : originalBytes;
  } finally {
    await pdf.cleanup?.();
    await pdf.destroy();
  }
}

export async function compressPdf(
  originalBytes: Uint8Array,
  level: CompressLevel,
  onProgress?: (current: number, total: number) => void
): Promise<CompressResult> {
  const originalSize = originalBytes.byteLength;

  let resultBytes: Uint8Array;
  switch (level) {
    case "lossless":
      resultBytes = await compressLossless(originalBytes, onProgress);
      break;
    case "balanced":
      resultBytes = await compressBalanced(originalBytes, onProgress);
      break;
    case "maximum":
      resultBytes = await compressMaximum(originalBytes, onProgress);
      break;
  }

  return buildResult(originalSize, resultBytes, level);
}
