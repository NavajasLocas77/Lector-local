"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HomeView } from "@/components/HomeView";
import { TopBar } from "@/components/TopBar";
import { AnnotationToolbar } from "@/components/AnnotationToolbar";
import { Sidebar } from "@/components/Sidebar";
import { MobileBottomBar } from "@/components/MobileBottomBar";
import { CompressModal } from "@/components/CompressModal";
import { SignModal } from "@/components/SignModal";
import { WatermarkModal } from "@/components/WatermarkModal";
import { NewDocumentModal } from "@/components/NewDocumentModal";
import { ProtectPdfModal } from "@/components/ProtectPdfModal";
import { WordSheetEditor } from "@/components/WordSheetEditor";
import { SlidesEditor, type SlideItem } from "@/components/SlidesEditor";
import { ConverterModal } from "@/components/ConverterModal";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { CropModal } from "@/components/CropModal";
import { ComparePdfModal } from "@/components/ComparePdfModal";
import { CitationModal } from "@/components/CitationModal";
import { OcrModal } from "@/components/OcrModal";
import { FindReplaceModal } from "@/components/FindReplaceModal";
import { StampPickerModal } from "@/components/StampPickerModal";
import { PdfPageView } from "@/components/PdfPageView";
import {
  listRecentDocuments,
  listSignaturesLocal,
  loadAnnotationsLocal,
  loadPdfBinary,
  loadSearchIndex,
  removeDocument,
  requestPersistentStorage,
  saveAnnotationsLocal,
  saveDocumentMeta,
  savePdfBinary,
  saveSearchIndex,
  saveSignatureLocal,
  updateDocumentPage,
} from "@/lib/storage";
import {
  applyAnnotationsToPdf,
  exportAnnotationsToMarkdown,
} from "@/lib/pdfAnnotations";
import {
  deletePdfPage,
  extractPdfPageRange,
  mergePdfDocuments,
  reorderPdfPages,
  rotatePdfPage,
} from "@/lib/pdfOrganizer";
import { applyPageStamps, extractPdfOutline } from "@/lib/pdfDesignTools";
import {
  applyPermanentRedactions,
  cropPdfMargins,
} from "@/lib/pdfCropRedact";
import { runLocalOcr } from "@/lib/pdfOcr";
import {
  exportAnnotationsToAnkiTsv,
  exportPageToPng,
} from "@/lib/pdfExtras";
import {
  createPdfFromBlocks,
  protectPdfWithPassword,
} from "@/lib/pdfCreator";
import {
  extractPdfToBlocks,
} from "@/lib/pdfToWord";
import {
  docxFileToHtml,
  htmlToDocxBytes,
  htmlToPdfBytes,
  pptxFileToSlides,
} from "@/lib/officeConverters";
import { compressPdf } from "@/lib/pdfCompress";
import {
  formatBytes,
  type AnnotationTool,
  type CompressLevel,
  type DocBlock,
  type HighlightColorId,
  type PageStampOptions,
  type PdfAnnotation,
  type PdfOutlineItem,
  type ReadingTheme,
  type RecentDocument,
  type SavedSignature,
  type SearchResultItem,
  type ShapeKind,
  type SidebarTab,
} from "@/lib/types";
import { Minimize2, Upload } from "lucide-react";

interface OpenDocState {
  id: string;
  bytes: Uint8Array;
  name: string;
  sizeBytes: number;
  totalPages: number;
  defaultWidth: number;
  defaultHeight: number;
}

function downloadBytes(bytes: Uint8Array, fileName: string, mime = "application/pdf") {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EditorWorkspace() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const searchWorkerRef = useRef<Worker | null>(null);
  const searchReqIdRef = useRef(0);
  const indexAbortRef = useRef<AbortController | null>(null);
  const visibilityMapRef = useRef<Map<number, number>>(new Map());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfDocRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjsLibRef = useRef<any>(null);
  const activeDocIdRef = useRef<string | null>(null);
  const activeDocPagesRef = useRef<number>(0);

  const [theme, setTheme] = useState<ReadingTheme>("light");
  const [invertPdf, setInvertPdf] = useState(false);
  const [twoPageView, setTwoPageView] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [recentDocs, setRecentDocs] = useState<RecentDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<OpenDocState | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("pages");

  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);
  const [wordCount, setWordCount] = useState(0);

  const [activeTool, setActiveTool] = useState<AnnotationTool>("select");
  const [activeColor, setActiveColor] = useState<HighlightColorId>("yellow");
  const [activeShape, setActiveShape] = useState<ShapeKind>("rect");

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [pastHistory, setPastHistory] = useState<PdfAnnotation[][]>([]);
  const [futureHistory, setFutureHistory] = useState<PdfAnnotation[][]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [indexingProgress, setIndexingProgress] = useState<{
    indexed: number;
    total: number;
  } | null>(null);

  const [compressOpen, setCompressOpen] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [isApplyingStamp, setIsApplyingStamp] = useState(false);
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [isCreatingDoc, setIsCreatingDoc] = useState(false);
  const [protectOpen, setProtectOpen] = useState(false);
  const [isProtecting, setIsProtecting] = useState(false);
  const [viewMode, setViewMode] = useState<"pdf" | "word">("pdf");
  const [standaloneWord, setStandaloneWord] = useState<{
    title: string;
    html: string;
  } | null>(null);
  const [standaloneSlides, setStandaloneSlides] = useState<{
    title: string;
    slides?: SlideItem[];
  } | null>(null);
  const [wordHtml, setWordHtml] = useState<string>("");
  const [isExportingWord, setIsExportingWord] = useState(false);

  const [cropOpen, setCropOpen] = useState(false);
  const [isCropping, setIsCropping] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [citationOpen, setCitationOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [isRunningOcr, setIsRunningOcr] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<{
    page: number;
    total: number;
    status: string;
    progress: number;
  } | null>(null);
  const [ocrResultText, setOcrResultText] = useState<string | null>(null);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [stampOpen, setStampOpen] = useState(false);
  const [converterOpen, setConverterOpen] = useState(false);

  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [pendingSignature, setPendingSignature] = useState<SavedSignature | null>(null);
  const [pendingImage, setPendingImage] = useState<string | null>(null);

  const [loadingPdf, setLoadingPdf] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 4200);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-invert-pdf", String(invertPdf));
  }, [invertPdf]);

  useEffect(() => {
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
    void requestPersistentStorage();
    void listRecentDocuments().then(setRecentDocs);
    void listSignaturesLocal().then(setSavedSignatures);
  }, []);

  useEffect(() => {
    activeDocIdRef.current = activeDoc?.id ?? null;
    activeDocPagesRef.current = activeDoc?.totalPages ?? 0;
  }, [activeDoc]);

  useEffect(() => {
    if (!activeDoc) return;
    const timer = window.setTimeout(() => {
      void saveAnnotationsLocal(activeDoc.id, annotations);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [activeDoc, annotations]);

  useEffect(() => {
    const worker = new Worker(
      new URL("../workers/search.worker.ts", import.meta.url)
    );
    searchWorkerRef.current = worker;

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (msg.type === "SEARCH_RESULTS") {
        if (msg.requestId === searchReqIdRef.current) {
          setSearchResults(msg.results as SearchResultItem[]);
        }
      } else if (msg.type === "SERIALIZED") {
        const docId = activeDocIdRef.current;
        const pages = activeDocPagesRef.current;
        if (docId && pages > 0 && typeof msg.json === "string") {
          void saveSearchIndex(docId, pages, msg.json);
        }
      }
    };

    return () => {
      worker.terminate();
      searchWorkerRef.current = null;
    };
  }, []);

  const refreshRecent = useCallback(async () => {
    const list = await listRecentDocuments();
    setRecentDocs(list);
  }, []);

  const cleanupCurrentPdf = useCallback(async () => {
    if (indexAbortRef.current) {
      indexAbortRef.current.abort();
      indexAbortRef.current = null;
    }
    visibilityMapRef.current.clear();
    setIndexingProgress(null);
    setSearchResults([]);
    setSearchQuery("");
    setOutline([]);
    setWordCount(0);

    if (pdfDocRef.current) {
      try {
        await pdfDocRef.current.cleanup();
        await pdfDocRef.current.destroy();
      } catch {
        // Ignore cleanup errors
      }
      pdfDocRef.current = null;
    }
  }, []);

  const scrollToPage = useCallback((pageNum: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(
      `[data-page-number="${pageNum}"]`
    );
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleGoToPage = useCallback(
    (page: number) => {
      if (!activeDoc) return;
      const clamped = Math.min(Math.max(page, 1), activeDoc.totalPages);
      setCurrentPage(clamped);
      scrollToPage(clamped);
    },
    [activeDoc, scrollToPage]
  );

  const startBackgroundIndexing = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async (docId: string, pdf: any) => {
      const worker = searchWorkerRef.current;
      if (!worker) return;

      const controller = new AbortController();
      indexAbortRef.current = controller;

      const totalPages = pdf.numPages;
      const cachedJson = await loadSearchIndex(docId, totalPages);
      if (controller.signal.aborted) return;

      if (cachedJson) {
        worker.postMessage({ type: "LOAD_JSON", json: cachedJson });
        setIndexingProgress({ indexed: totalPages, total: totalPages });
        // Still compute accurate word count so footer never shows 0 palabras
        try {
          const parsed = JSON.parse(cachedJson) as {
            storedFields?: Record<string, { text?: string }>;
          };
          if (parsed.storedFields) {
            let count = 0;
            for (const key of Object.keys(parsed.storedFields)) {
              const txt = parsed.storedFields[key]?.text || "";
              if (txt.trim()) count += txt.trim().split(/\s+/).length;
            }
            setWordCount(count);
          }
        } catch {
          // Ignore count fallback error
        }
        return;
      }

      worker.postMessage({ type: "INIT" });
      setIndexingProgress({ indexed: 0, total: totalPages });
      let totalWords = 0;

      for (let i = 1; i <= totalPages; i++) {
        if (controller.signal.aborted) return;
        try {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const text = (content.items as Array<{ str?: string }>)
            .map((item) => item.str || "")
            .join(" ");
          const words = text.trim() ? text.trim().split(/\s+/).length : 0;
          totalWords += words;
          worker.postMessage({ type: "ADD_PAGE", pageNumber: i, text });
          if (typeof page.cleanup === "function") page.cleanup();
        } catch {
          // Continue indexing remaining pages safely
        }

        if (i % 5 === 0 || i === totalPages) {
          setIndexingProgress({ indexed: i, total: totalPages });
          setWordCount(totalWords);
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (!controller.signal.aborted) {
        setWordCount(totalWords);
        worker.postMessage({ type: "SERIALIZE" });
      }
    },
    []
  );

  const loadPdfBytes = useCallback(
    async (
      docId: string,
      name: string,
      bytes: Uint8Array,
      initialPage = 1,
      persistBinary = true,
      keepAnnotations = false
    ) => {
      setLoadingPdf(true);
      try {
        await cleanupCurrentPdf();

        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        pdfjsLibRef.current = pdfjsLib;

        const loadingTask = pdfjsLib.getDocument({
          data: bytes.slice(),
          cMapUrl: "/pdfjs/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: "/pdfjs/standard_fonts/",
          wasmUrl: "/pdfjs/wasm/",
        });

        const pdf = await loadingTask.promise;
        pdfDocRef.current = pdf;

        const firstPage = await pdf.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        if (typeof firstPage.cleanup === "function") firstPage.cleanup();

        const clampedPage = Math.min(Math.max(initialPage, 1), pdf.numPages);

        setActiveDoc({
          id: docId,
          bytes,
          name,
          sizeBytes: bytes.byteLength,
          totalPages: pdf.numPages,
          defaultWidth: vp.width,
          defaultHeight: vp.height,
        });
        setCurrentPage(clampedPage);
        setZoom(100);
        setPendingSignature(null);
        setPendingImage(null);
        setFocusMode(false);

        if (!keepAnnotations) {
          const restored = await loadAnnotationsLocal(docId);
          setAnnotations(restored);
          setPastHistory([]);
          setFutureHistory([]);
        }

        let hasLocalFile = !persistBinary;
        if (persistBinary) {
          hasLocalFile = await savePdfBinary(docId, bytes);
        }
        await saveDocumentMeta({
          id: docId,
          name,
          sizeBytes: bytes.byteLength,
          currentPage: clampedPage,
          totalPages: pdf.numPages,
          hasLocalFile,
        });
        await refreshRecent();

        // Extract real PDF outline / bookmarks in background
        void extractPdfOutline(pdf).then(setOutline);

        if (clampedPage > 1) {
          window.setTimeout(() => scrollToPage(clampedPage), 120);
        }

        void startBackgroundIndexing(docId, pdf);
      } catch {
        showToast(
          "No se pudo abrir este PDF. Revisa si está dañado o protegido con contraseña."
        );
      } finally {
        setLoadingPdf(false);
      }
    },
    [cleanupCurrentPdf, refreshRecent, scrollToPage, showToast, startBackgroundIndexing]
  );

  const openPdfFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();

      // Open .docx straight into the unlimited Word sheet editor (Word -> PDF!)
      if (lower.endsWith(".docx")) {
        try {
          const { title, html } = await docxFileToHtml(file);
          setActiveDoc(null);
          setStandaloneSlides(null);
          setStandaloneWord({ title, html });
          showToast(`"${file.name}" abierto en Hoja Word editable.`);
        } catch {
          showToast("No se pudo abrir este archivo .docx.");
        }
        return;
      }

      // Open .pptx straight into the Slides editor (PPTX -> PDF!)
      if (lower.endsWith(".pptx")) {
        try {
          const { title, slides } = await pptxFileToSlides(file);
          setActiveDoc(null);
          setStandaloneWord(null);
          setStandaloneSlides({ title, slides });
          showToast(`"${file.name}" abierto en Presentaciones.`);
        } catch {
          showToast("No se pudo abrir este archivo .pptx.");
        }
        return;
      }

      if (!lower.endsWith(".pdf") && file.type !== "application/pdf") {
        showToast("Selecciona un archivo .pdf, .docx o .pptx válido.");
        return;
      }
      setStandaloneWord(null);
      setStandaloneSlides(null);
      const buffer = await file.arrayBuffer();
      const docId = `${file.name}-${file.size}`;
      await loadPdfBytes(docId, file.name, new Uint8Array(buffer), 1, true, false);
    },
    [loadPdfBytes, showToast]
  );

  const handleOpenRecent = useCallback(
    async (doc: RecentDocument) => {
      const savedBytes = await loadPdfBinary(doc.id);
      if (savedBytes) {
        await loadPdfBytes(doc.id, doc.name, savedBytes, doc.currentPage, false, false);
        showToast(`Retomando en la página ${doc.currentPage}.`);
      } else {
        showToast("No encontramos la copia local. Selecciona el archivo nuevamente.");
        fileInputRef.current?.click();
      }
    },
    [loadPdfBytes, showToast]
  );

  const handleRemoveRecent = useCallback(
    async (id: string) => {
      await removeDocument(id);
      await refreshRecent();
    },
    [refreshRecent]
  );

  useEffect(() => {
    if (!activeDoc) return;
    const timer = window.setTimeout(() => {
      void updateDocumentPage(activeDoc.id, currentPage);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [activeDoc, currentPage]);

  useEffect(() => {
    const worker = searchWorkerRef.current;
    if (!worker || !activeDoc) return;

    const timer = window.setTimeout(() => {
      searchReqIdRef.current += 1;
      worker.postMessage({
        type: "SEARCH",
        requestId: searchReqIdRef.current,
        query: searchQuery,
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [searchQuery, activeDoc]);

  const handlePageVisible = useCallback((pageNum: number, ratio: number) => {
    visibilityMapRef.current.set(pageNum, ratio);
    let bestPage = pageNum;
    let bestRatio = -1;
    visibilityMapRef.current.forEach((r, p) => {
      if (r > bestRatio) {
        bestRatio = r;
        bestPage = p;
      }
    });
    setCurrentPage(bestPage);
  }, []);

  // Cleanup active PDF worker on unmount
  useEffect(() => {
    return () => {
      void cleanupCurrentPdf();
    };
  }, [cleanupCurrentPdf]);

  // Helper applying BOTH annotations AND permanent redactions everywhere we export/compress/protect
  const buildExportedPdfBytes = useCallback(
    async (bytes: Uint8Array, anns: PdfAnnotation[]): Promise<Uint8Array> => {
      const withAnns =
        anns.length > 0 ? await applyAnnotationsToPdf(bytes, anns) : bytes;
      const redactions = anns.filter(
        (a): a is Extract<PdfAnnotation, { kind: "redact" }> => a.kind === "redact"
      );
      return redactions.length > 0
        ? await applyPermanentRedactions(withAnns, redactions)
        : withAnns;
    },
    []
  );

  // --- Annotations handlers with Undo / Redo ---
  const commitAnnotations = useCallback(
    (next: PdfAnnotation[]) => {
      setPastHistory((prev) => [...prev.slice(-30), annotations]);
      setFutureHistory([]);
      setAnnotations(next);
    },
    [annotations]
  );

  const handleAddAnnotation = useCallback(
    (ann: PdfAnnotation) => {
      commitAnnotations([...annotations, ann]);
    },
    [annotations, commitAnnotations]
  );

  const handleUpdateAnnotation = useCallback((updated: PdfAnnotation) => {
    setAnnotations((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, []);

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      commitAnnotations(annotations.filter((item) => item.id !== id));
    },
    [annotations, commitAnnotations]
  );

  const handleUndo = useCallback(() => {
    if (pastHistory.length === 0) return;
    const previous = pastHistory[pastHistory.length - 1];
    setPastHistory((prev) => prev.slice(0, -1));
    setFutureHistory((prev) => [annotations, ...prev]);
    setAnnotations(previous);
  }, [annotations, pastHistory]);

  const handleRedo = useCallback(() => {
    if (futureHistory.length === 0) return;
    const next = futureHistory[0];
    setFutureHistory((prev) => prev.slice(1));
    setPastHistory((prev) => [...prev, annotations]);
    setAnnotations(next);
  }, [annotations, futureHistory]);

  // --- Keyboard shortcuts ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeDoc) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setFocusMode(false);
        setSidebarOpen(true);
        setSidebarTab("search");
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setFindReplaceOpen(true);
        return;
      }

      if (e.key === "Escape") {
        if (focusMode) setFocusMode(false);
        if (pendingSignature) setPendingSignature(null);
        if (pendingImage) setPendingImage(null);
        return;
      }

      if (isTyping || compressOpen || signOpen || watermarkOpen || newDocOpen || protectOpen)
        return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === "ArrowLeft") {
        handleGoToPage(currentPage - 1);
      } else if (e.key === "ArrowRight") {
        handleGoToPage(currentPage + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeDoc,
    compressOpen,
    signOpen,
    watermarkOpen,
    newDocOpen,
    protectOpen,
    focusMode,
    currentPage,
    pendingSignature,
    pendingImage,
    handleGoToPage,
    handleUndo,
    handleRedo,
  ]);

  // --- Page organization ---
  const handleRotatePage = async () => {
    if (!activeDoc) return;
    try {
      const nextBytes = await rotatePdfPage(activeDoc.bytes, currentPage, 90);
      await loadPdfBytes(activeDoc.id, activeDoc.name, nextBytes, currentPage, true, true);
      showToast(`Página ${currentPage} rotada 90°.`);
    } catch {
      showToast("No se pudo rotar la página.");
    }
  };

  const handleDeletePage = async () => {
    if (!activeDoc) return;
    try {
      const nextBytes = await deletePdfPage(activeDoc.bytes, currentPage);
      const nextPage = Math.max(1, Math.min(currentPage, activeDoc.totalPages - 1));
      const adjustedAnns = annotations
        .filter((a) => a.pageNumber !== currentPage)
        .map((a) =>
          a.pageNumber > currentPage ? { ...a, pageNumber: a.pageNumber - 1 } : a
        );
      setAnnotations(adjustedAnns);
      setPastHistory([]);
      setFutureHistory([]);
      await loadPdfBytes(activeDoc.id, activeDoc.name, nextBytes, nextPage, true, true);
      showToast(`Página ${currentPage} eliminada.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "No se pudo eliminar la página.");
    }
  };

  const handleSplitPages = async () => {
    if (!activeDoc) return;
    const raw = window.prompt(
      `Escribe el rango de páginas a extraer (1 a ${activeDoc.totalPages}), por ejemplo: 1-3`,
      `${currentPage}-${currentPage}`
    );
    if (!raw) return;

    const match = raw.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) {
      showToast("Formato no válido. Usa por ejemplo: 2-5 o 4.");
      return;
    }

    const start = Number.parseInt(match[1], 10);
    const end = match[2] ? Number.parseInt(match[2], 10) : start;
    if (start < 1 || end > activeDoc.totalPages || start > end) {
      showToast(`El rango debe estar entre 1 y ${activeDoc.totalPages}.`);
      return;
    }

    try {
      const { bytes, hadOutlines } = await extractPdfPageRange(
        activeDoc.bytes,
        start,
        end
      );
      const baseName = activeDoc.name.replace(/\.pdf$/i, "");
      downloadBytes(bytes, `${baseName}_p${start}-${end}.pdf`);
      showToast(
        hadOutlines
          ? `Se descargó pág. ${start}-${end}. Nota: el índice interno no se copia automáticamente.`
          : `Se descargó el rango de páginas ${start}–${end}.`
      );
    } catch {
      showToast("No se pudo extraer ese rango de páginas.");
    }
  };

  const handleMergeFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeDoc) return;

    try {
      const otherBytes = new Uint8Array(await file.arrayBuffer());
      const merged = await mergePdfDocuments([activeDoc.bytes, otherBytes]);
      await loadPdfBytes(activeDoc.id, activeDoc.name, merged, currentPage, true, true);
      showToast(`Se añadió "${file.name}" al final del documento.`);
    } catch {
      showToast("No se pudo unir ese archivo PDF.");
    }
  };

  // --- Image insertion ---
  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      showToast("No se pudo leer la imagen seleccionada.");
    };
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPendingImage(reader.result);
        setPendingSignature(null);
        setActiveTool("select");
        showToast("Haz clic en la página donde quieras insertar la imagen (Esc para cancelar).");
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePlaceImage = (pageNumber: number, x: number, y: number) => {
    if (!pendingImage) return;
    const w = 0.28;
    const h = 0.18;
    handleAddAnnotation({
      id: `img-${Date.now()}`,
      kind: "image",
      pageNumber,
      x: Math.max(0, Math.min(x - w / 2, 1 - w)),
      y: Math.max(0, Math.min(y - h / 2, 1 - h)),
      w,
      h,
      dataUrl: pendingImage,
    });
    setPendingImage(null);
    showToast("Imagen colocada en la página.");
  };

  // --- Watermark / Header / Footer / Page Numbers ---
  const handleApplyWatermark = async (options: PageStampOptions) => {
    if (!activeDoc) return;
    setIsApplyingStamp(true);
    try {
      const stamped = await applyPageStamps(activeDoc.bytes, options);
      await loadPdfBytes(activeDoc.id, activeDoc.name, stamped, currentPage, true, true);
      setWatermarkOpen(false);
      showToast("Cambios de diseño aplicados a todas las páginas.");
    } catch {
      showToast("No se pudo aplicar el diseño de página.");
    } finally {
      setIsApplyingStamp(false);
    }
  };

  // --- Create New Blank Document (Word-like) ---
  const handleCreateNewDoc = async (fileName: string, blocks: DocBlock[]) => {
    setIsCreatingDoc(true);
    try {
      const cleanName = fileName.trim().toLowerCase().endsWith(".pdf")
        ? fileName.trim()
        : `${fileName.trim() || "Apuntes_nuevo"}.pdf`;
      const bytes = await createPdfFromBlocks(cleanName.replace(/\.pdf$/i, ""), blocks);
      setNewDocOpen(false);
      const docId = `${cleanName}-${bytes.byteLength}-${Date.now()}`;
      await loadPdfBytes(docId, cleanName, bytes, 1, true, false);
      showToast(`Documento "${cleanName}" creado y abierto.`);
    } catch {
      showToast("No se pudo crear el documento PDF.");
    } finally {
      setIsCreatingDoc(false);
    }
  };

  // --- Protect PDF with password ---
  const handleProtectPdf = async (password: string) => {
    if (!activeDoc) return;
    setIsProtecting(true);
    try {
      const baseBytes = await buildExportedPdfBytes(activeDoc.bytes, annotations);
      const encrypted = await protectPdfWithPassword(baseBytes, password);
      const baseName = activeDoc.name.replace(/\.pdf$/i, "");
      downloadBytes(encrypted, `${baseName}_protegido.pdf`);
      setProtectOpen(false);
      showToast("PDF protegido con contraseña y descargado.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "No se pudo proteger el PDF.");
    } finally {
      setIsProtecting(false);
    }
  };

  // --- Export PDF & Markdown ---
  const handleExport = async () => {
    if (!activeDoc) return;
    try {
      const finalBytes = await buildExportedPdfBytes(activeDoc.bytes, annotations);
      const redactions = annotations.filter(
        (a): a is Extract<PdfAnnotation, { kind: "redact" }> => a.kind === "redact"
      );
      downloadBytes(finalBytes, activeDoc.name);
      showToast(
        redactions.length > 0
          ? `PDF exportado con ${redactions.length} censura(s) permanente(s) aplicada(s).`
          : annotations.length > 0
          ? `PDF descargado con ${annotations.length} anotación(es) incrustadas.`
          : "PDF descargado."
      );
    } catch {
      showToast("No se pudo exportar el PDF.");
    }
  };

  const handleExportMarkdown = () => {
    if (!activeDoc) return;
    const md = exportAnnotationsToMarkdown(activeDoc.name, annotations);
    const baseName = activeDoc.name.replace(/\.pdf$/i, "");
    downloadBytes(
      new TextEncoder().encode(md),
      `${baseName}_notas.md`,
      "text/markdown;charset=utf-8"
    );
    showToast("Notas y subrayados exportados a Markdown (.md).");
  };

  // --- v0.2.0 Advanced Tools Handlers ---
  const handleReorderPages = async (fromPage: number, toPage: number) => {
    if (!activeDoc || fromPage === toPage) return;
    try {
      const order = Array.from({ length: activeDoc.totalPages }, (_, i) => i + 1);
      const fromIdx = fromPage - 1;
      const toIdx = toPage - 1;
      const [moved] = order.splice(fromIdx, 1);
      order.splice(toIdx, 0, moved);
      const reordered = await reorderPdfPages(activeDoc.bytes, order);
      // Remap annotation page numbers so notes/highlights stay on their moved page
      const pageMap = new Map<number, number>();
      order.forEach((oldPage, newIdx) => pageMap.set(oldPage, newIdx + 1));
      setAnnotations((prev) =>
        prev.map((a) => ({
          ...a,
          pageNumber: pageMap.get(a.pageNumber) ?? a.pageNumber,
        }))
      );
      setPastHistory([]);
      setFutureHistory([]);
      await loadPdfBytes(activeDoc.id, activeDoc.name, reordered, toPage, true, true);
      showToast(`Página ${fromPage} movida a la posición ${toPage}.`);
    } catch {
      showToast("No se pudo reordenar la página.");
    }
  };

  const handleApplyCrop = async (marginPercent: number, scope: "current" | "all") => {
    if (!activeDoc) return;
    setIsCropping(true);
    try {
      const cropped = await cropPdfMargins(activeDoc.bytes, marginPercent, scope, currentPage);
      await loadPdfBytes(activeDoc.id, activeDoc.name, cropped, currentPage, true, true);
      setCropOpen(false);
      showToast(`Márgenes recortados (${marginPercent} %).`);
    } catch {
      showToast("No se pudieron recortar los márgenes.");
    } finally {
      setIsCropping(false);
    }
  };

  const handleRunOcr = async (
    startPage: number,
    endPage: number,
    lang: "spa" | "eng" | "spa+eng"
  ) => {
    if (!pdfDocRef.current) return;
    setIsRunningOcr(true);
    setOcrResultText(null);
    setOcrProgress({ page: startPage, total: endPage - startPage + 1, status: "Iniciando OCR…", progress: 0 });
    try {
      const res = await runLocalOcr(pdfDocRef.current, startPage, endPage, lang, setOcrProgress);
      setOcrResultText(res.text || "(No se detectó texto en el rango seleccionado.)");
      showToast(`OCR completado en ${res.pagesProcessed} página(s).`);
    } catch {
      showToast("No se pudo completar el OCR en este documento.");
    } finally {
      setIsRunningOcr(false);
    }
  };

  const handleReplaceAllInAnnotations = (
    find: string,
    replaceWith: string,
    matchCase: boolean
  ): number => {
    if (!find) return 0;
    const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, matchCase ? "g" : "gi");
    let count = 0;

    const updated = annotations.map((ann) => {
      if (ann.kind === "text" || ann.kind === "note") {
        const matches = ann.content.match(regex);
        if (matches && matches.length > 0) {
          count += matches.length;
          return { ...ann, content: ann.content.replace(regex, replaceWith) };
        }
      }
      return ann;
    });

    if (count > 0) {
      commitAnnotations(updated);
    }
    return count;
  };

  const handleExportPng = async () => {
    if (!activeDoc || !pdfDocRef.current) return;
    try {
      const blob = await exportPageToPng(pdfDocRef.current, currentPage, 2);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeDoc.name.replace(/\.pdf$/i, "")}_pag${currentPage}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Página ${currentPage} exportada como PNG.`);
    } catch {
      showToast("No se pudo exportar la página a PNG.");
    }
  };

  const handleExportAnki = () => {
    if (!activeDoc) return;
    const tsv = exportAnnotationsToAnkiTsv(activeDoc.name, annotations);
    if (!tsv.trim()) {
      showToast("Primero agrega resaltados o notas para crear tarjetas de Anki.");
      return;
    }
    downloadBytes(
      new TextEncoder().encode(tsv),
      `${activeDoc.name.replace(/\.pdf$/i, "")}_anki.tsv`,
      "text/tab-separated-values;charset=utf-8"
    );
    showToast("Flashcards exportadas para Anki (.tsv).");
  };

  const handlePickStamp = (stampDataUrl: string, label: string) => {
    setStampOpen(false);
    setPendingImage(stampDataUrl);
    setPendingSignature(null);
    setActiveTool("select");
    showToast(`Haz clic en la página para colocar el sello "${label}".`);
  };

  // --- Compress ---
  const handleCompress = async (level: CompressLevel) => {
    if (!activeDoc) return;
    setIsCompressing(true);
    try {
      const baseBytes = await buildExportedPdfBytes(activeDoc.bytes, annotations);

      const result = await compressPdf(baseBytes, level);
      const baseName = activeDoc.name.replace(/\.pdf$/i, "");
      downloadBytes(result.bytes, `${baseName}_comprimido.pdf`);
      setCompressOpen(false);
      showToast(
        result.savedPercent > 0
          ? `Comprimido: ${formatBytes(result.originalSize)} → ${formatBytes(result.compressedSize)} (−${result.savedPercent} %).`
          : `Este archivo ya estaba muy optimizado (${formatBytes(result.compressedSize)}).`
      );
    } catch {
      showToast("No se pudo comprimir el PDF. Prueba otro modo.");
    } finally {
      setIsCompressing(false);
    }
  };

  // --- Signatures ---
  const handleSaveSignature = async (sig: SavedSignature) => {
    setSavedSignatures((prev) => [sig, ...prev.filter((s) => s.id !== sig.id)]);
    await saveSignatureLocal(sig);
  };

  const handleApplySignature = (sig: SavedSignature) => {
    setSignOpen(false);
    if (!activeDoc) {
      showToast("Primero abre un PDF para colocar tu firma.");
      return;
    }
    setPendingSignature(sig);
    setPendingImage(null);
    setActiveTool("select");
    showToast("Haz clic en la página donde quieras colocar tu firma (Esc para cancelar).");
  };

  const handlePlaceSignature = (pageNumber: number, x: number, y: number) => {
    if (!pendingSignature) return;
    const w = 0.24;
    const h = 0.08;
    handleAddAnnotation({
      id: `sig-${Date.now()}`,
      kind: "signature",
      pageNumber,
      x: Math.max(0, Math.min(x - w / 2, 1 - w)),
      y: Math.max(0, Math.min(y - h / 2, 1 - h)),
      w,
      h,
      sigType: pendingSignature.type,
      data: pendingSignature.preview,
    });
    setPendingSignature(null);
    showToast("Firma colocada. Usa Exportar PDF para guardarla dentro del archivo.");
  };

  const handleToggleViewMode = async () => {
    if (!activeDoc || !pdfDocRef.current) return;
    if (viewMode === "word") {
      setViewMode("pdf");
      return;
    }
    try {
      const blocks = await extractPdfToBlocks(pdfDocRef.current);
      const html = blocks
        .map((b) => {
          const esc = b.text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          if (b.kind === "h1") return `<h1>${esc}</h1>`;
          if (b.kind === "h2") return `<h2>${esc}</h2>`;
          if (b.kind === "bullet") return `<ul><li>${esc}</li></ul>`;
          return `<p>${esc}</p>`;
        })
        .join("");
      setWordHtml(html);
      setViewMode("word");
    } catch {
      showToast("No se pudo extraer el texto de este PDF.");
      setViewMode("pdf");
    }
  };

  const handleExportHtmlDocx = async (title: string, html: string) => {
    setIsExportingWord(true);
    try {
      const cleanName = title.replace(/\.(pdf|docx)$/i, "").trim() || "Documento";
      const docxBytes = await htmlToDocxBytes(cleanName, html);
      downloadBytes(
        docxBytes,
        `${cleanName}.docx`,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      showToast(`Archivo Word "${cleanName}.docx" descargado.`);
    } catch {
      showToast("No se pudo exportar a .docx.");
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleSaveHtmlAsPdf = async (title: string, html: string) => {
    setIsExportingWord(true);
    try {
      const base = title.replace(/\.(pdf|docx)$/i, "").trim() || "Documento";
      const fileName = `${base}.pdf`;
      const pdfBytes = await htmlToPdfBytes(base, html);
      setViewMode("pdf");
      setStandaloneWord(null);
      const docId = `${fileName}-${pdfBytes.byteLength}-${Date.now()}`;
      await loadPdfBytes(docId, fileName, pdfBytes, 1, true, false);
      showToast(`"${fileName}" guardado y abierto como PDF.`);
    } catch {
      showToast("No se pudo convertir el documento a PDF.");
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleGoHome = async () => {
    await cleanupCurrentPdf();
    setActiveDoc(null);
    setStandaloneWord(null);
    setStandaloneSlides(null);
    setViewMode("pdf");
    setWordHtml("");
    setAnnotations([]);
    setPastHistory([]);
    setFutureHistory([]);
    setPendingSignature(null);
    setPendingImage(null);
    setFocusMode(false);
    await refreshRecent();
  };

  const handleTriggerOpen = () => fileInputRef.current?.click();

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void openPdfFile(file);
    e.target.value = "";
  };

  const handleQuickAction = (action: "merge" | "compress" | "sign") => {
    if (action === "compress") {
      setCompressOpen(true);
      return;
    }
    if (action === "sign") {
      setSignOpen(true);
      return;
    }
    showToast("Selecciona el primer PDF para empezar a unir.");
    handleTriggerOpen();
  };

  const pageNumbers = activeDoc
    ? Array.from({ length: activeDoc.totalPages }, (_, i) => i + 1)
    : [];

  return (
    <div className="min-h-screen h-screen flex flex-col bg-background text-on-background overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf,.docx,.pptx"
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => void handleMergeFileSelected(e)}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleImageFileSelected}
        className="hidden"
        aria-hidden="true"
      />

      {standaloneWord ? (
        <WordSheetEditor
          initialTitle={standaloneWord.title}
          initialHtml={standaloneWord.html}
          onClose={() => setStandaloneWord(null)}
          onExportDocx={(t, h) => void handleExportHtmlDocx(t, h)}
          onSaveAsPdf={(t, h) => void handleSaveHtmlAsPdf(t, h)}
          isExporting={isExportingWord}
        />
      ) : standaloneSlides ? (
        <SlidesEditor
          initialTitle={standaloneSlides.title}
          initialSlides={standaloneSlides.slides}
          onClose={() => setStandaloneSlides(null)}
        />
      ) : !activeDoc ? (
        <div className="flex-1 overflow-y-auto">
          <HomeView
            recentDocs={recentDocs}
            onOpenFile={(file) => void openPdfFile(file)}
            onTriggerOpen={handleTriggerOpen}
            onNewDocument={() =>
              setStandaloneWord({ title: "Documento nuevo", html: "" })
            }
            onNewSlides={() =>
              setStandaloneSlides({ title: "Presentación nueva" })
            }
            onOpenConverter={() => setConverterOpen(true)}
            onQuickAction={handleQuickAction}
            onOpenRecent={(doc) => void handleOpenRecent(doc)}
            onRemoveRecent={(id) => void handleRemoveRecent(id)}
          />
        </div>
      ) : (
        <>
          {!focusMode && (
            <>
              <TopBar
                fileName={activeDoc.name}
                currentPage={currentPage}
                totalPages={activeDoc.totalPages}
                zoom={zoom}
                theme={theme}
                sidebarOpen={sidebarOpen}
                twoPageView={twoPageView}
                onToggleSidebar={() => setSidebarOpen((v) => !v)}
                onToggleTwoPage={() => setTwoPageView((v) => !v)}
                onEnterFocusMode={() => setFocusMode(true)}
                onPrint={() => window.print()}
                onOpenProtect={() => setProtectOpen(true)}
                onGoHome={() => void handleGoHome()}
                onOpenOrMerge={handleTriggerOpen}
                onPageChange={handleGoToPage}
                onZoomChange={setZoom}
                onThemeChange={setTheme}
                onExport={() => void handleExport()}
              />

              <AnnotationToolbar
                activeTool={activeTool}
                activeColor={activeColor}
                activeShape={activeShape}
                invertPdf={invertPdf}
                canUndo={pastHistory.length > 0}
                canRedo={futureHistory.length > 0}
                onToolChange={(tool) => {
                  setPendingSignature(null);
                  setPendingImage(null);
                  setActiveTool(tool);
                }}
                onColorChange={setActiveColor}
                onShapeChange={setActiveShape}
                onInsertImage={() => imageInputRef.current?.click()}
                onOpenWatermark={() => setWatermarkOpen(true)}
                onOpenStamps={() => setStampOpen(true)}
                onOpenOcr={() => setOcrOpen(true)}
                onOpenCrop={() => setCropOpen(true)}
                onOpenCompare={() => setCompareOpen(true)}
                onOpenCitations={() => setCitationOpen(true)}
                onOpenFindReplace={() => setFindReplaceOpen(true)}
                onExportPng={() => void handleExportPng()}
                onExportAnki={handleExportAnki}
                onToggleInvertPdf={() => setInvertPdf((v) => !v)}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onOpenSign={() => setSignOpen(true)}
                onExportMarkdown={handleExportMarkdown}
                viewMode={viewMode}
                onToggleViewMode={() => void handleToggleViewMode()}
              />
            </>
          )}

          {/* Floating exit button for Focus Mode */}
          {focusMode && (
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="fixed top-4 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest/95 px-3.5 py-2 text-xs font-medium text-on-surface modal-shadow hover:border-primary cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5 text-primary" />
              <span>Salir de enfoque (Esc)</span>
            </button>
          )}

          <div className="flex-1 min-h-0 flex relative overflow-hidden">
            {!focusMode && (
              <Sidebar
                open={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                activeTab={sidebarTab}
                onTabChange={setSidebarTab}
                pdfDoc={pdfDocRef.current}
                totalPages={activeDoc.totalPages}
                currentPage={currentPage}
                wordCount={wordCount}
                outline={outline}
                annotations={annotations}
                onSelectPage={(p) => {
                  handleGoToPage(p);
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                onReorderPages={(from, to) => void handleReorderPages(from, to)}
                onRotatePage={() => void handleRotatePage()}
                onSplitPages={() => void handleSplitPages()}
                onDeletePage={() => void handleDeletePage()}
                onMergePdf={() => mergeInputRef.current?.click()}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                searchResults={searchResults}
                onSelectSearchResult={(p) => {
                  handleGoToPage(p);
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                onDeleteAnnotation={handleDeleteAnnotation}
                indexingProgress={indexingProgress}
                hasDocument={Boolean(activeDoc)}
              />
            )}

            {viewMode === "word" ? (
              <div className="flex-1 min-w-0 min-h-0 flex flex-col">
                <WordSheetEditor
                  initialTitle={activeDoc.name.replace(/\.pdf$/i, "")}
                  initialHtml={wordHtml}
                  onClose={() => setViewMode("pdf")}
                  onExportDocx={(t, h) => void handleExportHtmlDocx(t, h)}
                  onSaveAsPdf={(t, h) => void handleSaveHtmlAsPdf(t, h)}
                  isExporting={isExportingWord}
                />
              </div>
            ) : (
            <main
              ref={scrollContainerRef}
              className={`flex-1 min-w-0 overflow-auto bg-surface-container-low px-4 sm:px-6 lg:px-8 py-6 ${
                twoPageView
                  ? "grid grid-cols-1 xl:grid-cols-2 gap-6 justify-items-center content-start"
                  : "flex flex-col items-center gap-5"
              }`}
            >
              {loadingPdf ? (
                <div className="paper-sheet rounded-xl p-10 max-w-md w-full text-center my-auto col-span-full">
                  <Upload className="h-8 w-8 text-primary mx-auto mb-3 animate-pulse" />
                  <p className="font-display text-lg font-semibold text-on-surface">
                    Abriendo PDF localmente…
                  </p>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Todo se procesa dentro de tu equipo.
                  </p>
                </div>
              ) : (
                pageNumbers.map((pageNum) => (
                  <PdfPageView
                    key={`${activeDoc.id}-${activeDoc.sizeBytes}-${pageNum}`}
                    pdfDoc={pdfDocRef.current}
                    pdfjsLib={pdfjsLibRef.current}
                    pageNumber={pageNum}
                    zoom={zoom}
                    defaultWidth={activeDoc.defaultWidth}
                    defaultHeight={activeDoc.defaultHeight}
                    highlightQuery={searchQuery}
                    activeTool={activeTool}
                    activeColor={activeColor}
                    activeShape={activeShape}
                    annotations={annotations}
                    pendingSignature={pendingSignature}
                    pendingImage={pendingImage}
                    onAddAnnotation={handleAddAnnotation}
                    onUpdateAnnotation={handleUpdateAnnotation}
                    onDeleteAnnotation={handleDeleteAnnotation}
                    onPlaceSignature={handlePlaceSignature}
                    onPlaceImage={handlePlaceImage}
                    onVisible={handlePageVisible}
                  />
                ))
              )}
            </main>
            )}
          </div>

          {!focusMode && (
            <MobileBottomBar
              currentPage={currentPage}
              totalPages={activeDoc.totalPages}
              onOpenPages={() => {
                setSidebarTab("pages");
                setSidebarOpen(true);
              }}
              onOpenSearch={() => {
                setSidebarTab("search");
                setSidebarOpen(true);
              }}
              onPrevPage={() => handleGoToPage(currentPage - 1)}
              onNextPage={() => handleGoToPage(currentPage + 1)}
            />
          )}
        </>
      )}

      <CompressModal
        open={compressOpen}
        onClose={() => setCompressOpen(false)}
        fileName={activeDoc?.name ?? null}
        originalSizeBytes={activeDoc?.sizeBytes ?? 0}
        onCompress={(level) => void handleCompress(level)}
        isProcessing={isCompressing}
      />

      <SignModal
        open={signOpen}
        onClose={() => setSignOpen(false)}
        savedSignatures={savedSignatures}
        onSaveSignature={(sig) => void handleSaveSignature(sig)}
        onApplySignature={handleApplySignature}
      />

      <WatermarkModal
        open={watermarkOpen}
        onClose={() => setWatermarkOpen(false)}
        hasDocument={Boolean(activeDoc)}
        onApply={(opts) => void handleApplyWatermark(opts)}
        isProcessing={isApplyingStamp}
      />

      <NewDocumentModal
        open={newDocOpen}
        onClose={() => setNewDocOpen(false)}
        onCreatePdf={(name, blocks) => void handleCreateNewDoc(name, blocks)}
        isProcessing={isCreatingDoc}
      />

      <ProtectPdfModal
        open={protectOpen}
        onClose={() => setProtectOpen(false)}
        fileName={activeDoc?.name ?? null}
        onProtect={(pw) => void handleProtectPdf(pw)}
        isProcessing={isProtecting}
      />

      <CropModal
        open={cropOpen}
        onClose={() => setCropOpen(false)}
        currentPage={currentPage}
        totalPages={activeDoc?.totalPages ?? 1}
        onApply={(pct, scope) => void handleApplyCrop(pct, scope)}
        isProcessing={isCropping}
      />

      <ComparePdfModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        currentPdfDoc={pdfDocRef.current}
        currentFileName={activeDoc?.name ?? null}
      />

      <CitationModal
        open={citationOpen}
        onClose={() => setCitationOpen(false)}
        pdfDoc={pdfDocRef.current}
        fileName={activeDoc?.name ?? null}
      />

      <OcrModal
        open={ocrOpen}
        onClose={() => setOcrOpen(false)}
        pdfDoc={pdfDocRef.current}
        currentPage={currentPage}
        totalPages={activeDoc?.totalPages ?? 1}
        onRunOcr={(s, e, l) => void handleRunOcr(s, e, l)}
        isProcessing={isRunningOcr}
        progress={ocrProgress}
        resultText={ocrResultText}
      />

      <FindReplaceModal
        open={findReplaceOpen}
        onClose={() => setFindReplaceOpen(false)}
        annotations={annotations}
        onReplaceAll={handleReplaceAllInAnnotations}
      />

      <StampPickerModal
        open={stampOpen}
        onClose={() => setStampOpen(false)}
        onPickStamp={handlePickStamp}
      />

      <ConverterModal
        open={converterOpen}
        onClose={() => setConverterOpen(false)}
        onOpenConvertedFile={(file) => {
          setConverterOpen(false);
          void openPdfFile(file);
        }}
      />

      <UpdatePrompt />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="surface-enter fixed bottom-16 xl:bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] sm:max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-sm text-on-surface modal-shadow"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
