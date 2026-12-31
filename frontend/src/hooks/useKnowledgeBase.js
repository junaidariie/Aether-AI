import { useEffect, useRef, useState } from "react";
import {
  listDocs,
  removeDoc,
  status,
  upload,
  validate,
} from "../services/knowledgeBaseService";
import { uid } from "./useChatHistory";
export function useKnowledgeBase(c, patch, notify) {
  const [open, set] = useState(false),
    [docs, show] = useState([]),
    [loading, load] = useState(false),
    [items, put] = useState([]),
    [error, err] = useState(""),
    [removing, lock] = useState(null);
  const ctrl = useRef(),
    version = useRef(0),
    scope = c.threadId;
  function available(v) {
    patch(c.id, (x) => ({ ...x, hasDocs: v }));
  }
  function replace(d) {
    available(!!d.length);
    show(d);
  }
  function fail(e) {
    err(e.message);
    notify(e.message);
  }
  async function refresh() {
    const { signal } = ctrl.current,
      n = ++version.current;
    load(true);
    err("");
    try {
      let d = await listDocs(scope, signal);
      if (!signal.aborted && version.current === n) replace(d);
    } catch (e) {
      if (!signal.aborted && version.current === n) fail(e);
    } finally {
      if (!signal.aborted && version.current === n) load(false);
    }
  }
  useEffect(() => {
    const a = (ctrl.current = new AbortController());
    show([]);
    put([]);
    err("");
    lock(null);
    load(false);
    if (!open && c.messages.length) {
      const n = ++version.current;
      status(scope, a.signal)
        .then((r) => {
          if (!a.signal.aborted && version.current === n)
            available(!!r.has_documents);
        })
        .catch(() => {});
    }
    return () => a.abort();
  }, [scope]);
  useEffect(() => {
    if (open) refresh();
  }, [scope, open]);
  const busy = items.some((x) => x.state === "busy");
  async function add(input) {
    if (busy || removing || !input.length) return;
    set(true);
    err("");
    let rows = Array.from(input, (file) => {
      let error = validate(file);
      return {
        file,
        error,
        id: uid(),
        state: error ? "error" : "busy",
        pct: 0,
      };
    });
    put(rows);
    let valid = rows.filter((r) => !r.error);
    if (!valid.length) return;
    const { signal } = ctrl.current;
    try {
      let results = await upload(
        valid.map((x) => x.file),
        scope,
        (pct) => {
          if (!signal.aborted)
            put((list) =>
              list.map((x) => (x.state === "busy" ? { ...x, pct } : x)),
            );
        },
        signal,
      );
      if (signal.aborted) return;
      let updated = rows.map((x) => {
        if (x.error) return x;
        const r = results[valid.indexOf(x)];
        return {
          ...x,
          state: r?.success ? "success" : "error",
          pct: 100,
          chunks: r?.chunks,
          error: r?.success ? null : r?.message || "Indexing failed.",
        };
      });
      put(updated);
      if (updated.some((x) => x.state === "success")) available(true);
      if (updated.some((x) => x.error))
        notify("Some PDFs could not be indexed.");
      await refresh();
    } catch (e) {
      if (!signal.aborted) {
        fail(e);
        put(
          rows.map((x) => ({
            ...x,
            state: "error",
            error: x.error || e.message,
          })),
        );
      }
    }
  }
  async function remove(id) {
    const { signal } = ctrl.current;
    lock(id);
    err("");
    try {
      await removeDoc(id, signal);
      if (!signal.aborted) {
        replace(docs.filter((d) => (d.document_id ?? d.id) !== id));
        put((list) => list.filter((x) => x.state !== "success"));
        notify("Document removed.", true);
      }
    } catch (e) {
      if (!signal.aborted) fail(e);
    } finally {
      if (!signal.aborted) lock(null);
    }
  }
  return {
    open,
    set,
    docs,
    items,
    loading,
    refresh,
    error,
    clearError: () => err(""),
    add,
    remove,
    busy,
    removing,
    dismiss: (id) => put((list) => list.filter((x) => x.id !== id)),
  };
}
