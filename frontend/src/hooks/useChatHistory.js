import { useState, useRef, useEffect } from "react";
import { read, write } from "../services/api";
import { STORAGE_KEYS as K } from "../utils/constants";
export const uid = () =>
  crypto.randomUUID?.() ||
  [...crypto.getRandomValues(new Uint32Array(4))].join("-");
export const blank = () => ({
  id: uid(),
  threadId: uid(),
  messages: [],
  title: "New chat",
  createdAt: Date.now(),
  updatedAt: Date.now(),
  pinned: false,
});
export function useChatHistory(userId, save, fresh) {
  const key = K.conversations + ":" + userId,
    active = K.activeId + ":" + userId;
  const [data, set] = useState(() => {
    const saved = read(key, []);
    let list = Array.isArray(saved)
      ? saved
          .filter((c) => c?.id && c.threadId && Array.isArray(c.messages))
          .map((c) => ({
            ...c,
            messages: c.messages
              .filter((m) => m?.id)
              .map((m) =>
                m.status === "streaming" ? { ...m, status: "stopped" } : m,
              ),
          }))
      : [];
    let id = read(active);
    if (fresh || !list.find((c) => c.id === id)) {
      let c = list.find(
        (c) => !c.messages.length && !c.hasDocs && !c.pinned && !c.renamed,
      );
      if (!c) {
        c = blank();
        list.unshift(c);
      }
      id = c.id;
    }
    return { id, list };
  });
  const ref = useRef(data);
  function update(fn) {
    ref.current = fn(ref.current);
    set(ref.current);
  }
  function patch(id, fn) {
    update((d) => ({
      ...d,
      list: d.list.map((c) => (c.id === id ? fn(c) : c)),
    }));
  }
  function persist() {
    if (save) {
      write(key, ref.current.list);
      write(active, ref.current.id);
    }
  }
  useEffect(() => {
    if (!save) return;
    const timer = setTimeout(persist, 240);
    return () => clearTimeout(timer);
  }, [data, save]);
  useEffect(() => {
    if (!save) return;
    window.addEventListener("pagehide", persist);
    return () => {
      window.removeEventListener("pagehide", persist);
      persist();
    };
  }, [save]);
  return {
    ...data,
    active: data.list.find((c) => c.id === data.id),
    update,
    patch,
    persist,
    ref,
    clear: () => {
      const c = blank();
      update(() => ({ id: c.id, list: [c] }));
      write(key, null);
      write(active, null);
    },
  };
}
