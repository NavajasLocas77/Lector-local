"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { PdfAnnotation, RecentDocument, SavedSignature } from "@/lib/types";

interface StoredDocumentMeta extends RecentDocument {
  lastOpenedAt: number;
  hasLocalFile: boolean;
}

interface SearchIndexEntry {
  docId: string;
  totalPages: number;
  serializedJson: string;
  updatedAt: number;
}

interface LectorPdfDB extends DBSchema {
  documents: {
    key: string;
    value: StoredDocumentMeta;
  };
  searchIndexes: {
    key: string;
    value: SearchIndexEntry;
  };
  signatures: {
    key: string;
    value: SavedSignature;
  };
  annotations: {
    key: string;
    value: { docId: string; items: PdfAnnotation[]; updatedAt: number };
  };
}

const DB_NAME = "lector-local-pdf-db";
const DB_VERSION = 2;
const OPFS_DIR = "pdfs";

let dbPromise: Promise<IDBPDatabase<LectorPdfDB>> | null = null;

function getDb(): Promise<IDBPDatabase<LectorPdfDB>> {
  if (!dbPromise) {
    dbPromise = openDB<LectorPdfDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("documents")) {
          db.createObjectStore("documents", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("searchIndexes")) {
          db.createObjectStore("searchIndexes", { keyPath: "docId" });
        }
        if (!db.objectStoreNames.contains("signatures")) {
          db.createObjectStore("signatures", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("annotations")) {
          db.createObjectStore("annotations", { keyPath: "docId" });
        }
      },
    });
  }
  return dbPromise;
}

/** Request persistent storage so Windows/browser doesn't evict saved books */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

function sanitizeFileKey(docId: string): string {
  return docId.replace(/[^a-zA-Z0-9._-]/g, "_") + ".pdf";
}

async function getOpfsDir(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) {
      return null;
    }
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR, { create: true });
  } catch {
    return null;
  }
}

export async function savePdfBinary(docId: string, bytes: Uint8Array): Promise<boolean> {
  const dir = await getOpfsDir();
  if (!dir) return false;
  try {
    const fileHandle = await dir.getFileHandle(sanitizeFileKey(docId), { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(bytes as BufferSource);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadPdfBinary(docId: string): Promise<Uint8Array | null> {
  const dir = await getOpfsDir();
  if (!dir) return null;
  try {
    const fileHandle = await dir.getFileHandle(sanitizeFileKey(docId), { create: false });
    const file = await fileHandle.getFile();
    const buffer = await file.arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

export async function deletePdfBinary(docId: string): Promise<void> {
  const dir = await getOpfsDir();
  if (!dir) return;
  try {
    await dir.removeEntry(sanitizeFileKey(docId));
  } catch {
    // File may not exist
  }
}

export function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Abierto recién";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Ayer";
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return new Date(timestamp).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
  });
}

export async function saveDocumentMeta(
  meta: Omit<RecentDocument, "lastOpenedLabel"> & { hasLocalFile: boolean }
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.put("documents", {
    ...meta,
    lastOpenedLabel: formatRelativeDate(now),
    lastOpenedAt: now,
  });
}

export async function updateDocumentPage(docId: string, currentPage: number): Promise<void> {
  const db = await getDb();
  const existing = await db.get("documents", docId);
  if (!existing) return;
  existing.currentPage = currentPage;
  existing.lastOpenedAt = Date.now();
  await db.put("documents", existing);
}

export async function listRecentDocuments(): Promise<RecentDocument[]> {
  try {
    const db = await getDb();
    const all = await db.getAll("documents");
    return all
      .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      .slice(0, 12)
      .map((item) => ({
        id: item.id,
        name: item.name,
        sizeBytes: item.sizeBytes,
        currentPage: item.currentPage,
        totalPages: item.totalPages,
        lastOpenedLabel: formatRelativeDate(item.lastOpenedAt),
      }));
  } catch {
    return [];
  }
}

export async function removeDocument(docId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete("documents", docId);
    await db.delete("searchIndexes", docId);
    await deletePdfBinary(docId);
  } catch {
    // Ignore errors
  }
}

export async function saveSearchIndex(
  docId: string,
  totalPages: number,
  serializedJson: string
): Promise<void> {
  try {
    const db = await getDb();
    await db.put("searchIndexes", {
      docId,
      totalPages,
      serializedJson,
      updatedAt: Date.now(),
    });
  } catch {
    // Ignore quota errors on huge indexes
  }
}

export async function loadSearchIndex(
  docId: string,
  expectedPages: number
): Promise<string | null> {
  try {
    const db = await getDb();
    const entry = await db.get("searchIndexes", docId);
    if (!entry || entry.totalPages !== expectedPages) return null;
    return entry.serializedJson;
  } catch {
    return null;
  }
}

export async function saveSignatureLocal(sig: SavedSignature): Promise<void> {
  try {
    const db = await getDb();
    await db.put("signatures", sig);
  } catch {
    // Ignore
  }
}

export async function listSignaturesLocal(): Promise<SavedSignature[]> {
  try {
    const db = await getDb();
    return await db.getAll("signatures");
  } catch {
    return [];
  }
}

export async function saveAnnotationsLocal(
  docId: string,
  items: PdfAnnotation[]
): Promise<void> {
  try {
    const db = await getDb();
    await db.put("annotations", { docId, items, updatedAt: Date.now() });
  } catch {
    // Ignore storage errors
  }
}

export async function loadAnnotationsLocal(docId: string): Promise<PdfAnnotation[]> {
  try {
    const db = await getDb();
    const entry = await db.get("annotations", docId);
    return entry?.items ?? [];
  } catch {
    return [];
  }
}
