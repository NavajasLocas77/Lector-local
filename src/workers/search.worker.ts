import MiniSearch from "minisearch";

interface IndexedPage {
  id: number;
  pageNumber: number;
  text: string;
}

type WorkerIncoming =
  | { type: "INIT" }
  | { type: "LOAD_JSON"; json: string }
  | { type: "ADD_PAGE"; pageNumber: number; text: string }
  | { type: "SEARCH"; requestId: number; query: string }
  | { type: "SERIALIZE" };

function createIndex(): MiniSearch<IndexedPage> {
  return new MiniSearch<IndexedPage>({
    fields: ["text"],
    storeFields: ["pageNumber", "text"],
    searchOptions: {
      prefix: true,
      fuzzy: 0.15,
    },
  });
}

let index: MiniSearch<IndexedPage> = createIndex();

function buildSnippet(text: string, query: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();
  const term = query.trim().toLowerCase().split(/\s+/)[0] || "";
  const matchIdx = term ? lower.indexOf(term) : -1;

  if (matchIdx === -1) {
    return clean.slice(0, 120) + (clean.length > 120 ? "…" : "");
  }

  const start = Math.max(0, matchIdx - 42);
  const end = Math.min(clean.length, matchIdx + term.length + 78);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < clean.length ? "…" : "";
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

self.onmessage = (event: MessageEvent<WorkerIncoming>) => {
  const msg = event.data;

  switch (msg.type) {
    case "INIT": {
      index = createIndex();
      return;
    }

    case "LOAD_JSON": {
      try {
        index = MiniSearch.loadJSON<IndexedPage>(msg.json, {
          fields: ["text"],
          storeFields: ["pageNumber", "text"],
        });
        self.postMessage({ type: "LOADED" });
      } catch {
        index = createIndex();
        self.postMessage({ type: "LOAD_FAILED" });
      }
      return;
    }

    case "ADD_PAGE": {
      const normalized = msg.text.replace(/\s+/g, " ").trim();
      if (!normalized) return;
      try {
        if (index.has(msg.pageNumber)) {
          index.discard(msg.pageNumber);
        }
        index.add({
          id: msg.pageNumber,
          pageNumber: msg.pageNumber,
          text: normalized,
        });
      } catch {
        // Skip duplicate/invalid entries safely
      }
      return;
    }

    case "SEARCH": {
      const q = msg.query.trim();
      if (!q) {
        self.postMessage({ type: "SEARCH_RESULTS", requestId: msg.requestId, results: [] });
        return;
      }

      const rawResults = index.search(q, { prefix: true, fuzzy: 0.15 }).slice(0, 60);
      const results = rawResults.map((r) => ({
        id: `${r.id}-${msg.requestId}`,
        pageNumber: Number(r.pageNumber),
        snippet: buildSnippet(String(r.text || ""), q),
        query: q,
      }));

      self.postMessage({ type: "SEARCH_RESULTS", requestId: msg.requestId, results });
      return;
    }

    case "SERIALIZE": {
      try {
        const json = JSON.stringify(index);
        self.postMessage({ type: "SERIALIZED", json });
      } catch {
        // Ignore serialization failure
      }
      return;
    }
  }
};
