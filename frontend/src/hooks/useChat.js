import { useRef, useEffect, useState } from "react";
import { applyEvent, streamChat } from "../services/chatService";
import { uid } from "./useChatHistory";
export function useChat(history, name, autoRead) {
  const job = useRef(),
    [busy, setBusy] = useState(false);
  function stop() {
    job.current?.cancel();
  }
  useEffect(() => () => stop(), []);
  async function send(text, replace) {
    let c = history.ref.current.list.find(
      (v) => v.id === history.ref.current.id,
    );
    if (job.current || text.length > 20000 || !text.trim()) return false;
    const id = uid(),
      control = new AbortController(),
      start = Date.now();
    let answer = {
      id,
      createdAt: start,
      role: "assistant",
      content: "",
      activity: { timeline: [], sources: [] },
      status: "streaming",
      regenerated: replace != null,
    };
    const user = {
      id: uid(),
      role: "user",
      content: text,
      createdAt: start,
    };
    history.patch(c.id, (v) => ({
      ...v,
      updatedAt: start,
      title:
        !v.messages.length && !v.renamed
          ? text.trim().replace(/\s+/g, " ").slice(0, 80)
          : v.title,
      messages:
        replace != null
          ? [...v.messages.slice(0, replace), answer]
          : [...v.messages, user, answer],
    }));
    let pending = "",
      timer,
      thread = c.threadId;
    function draw() {
      clearTimeout(timer);
      timer = null;
      if (pending) {
        answer = applyEvent(answer, "token", { text: pending });
        pending = "";
      }
      const current = answer;
      history.patch(c.id, (v) => ({
        ...v,
        threadId: thread,
        messages: v.messages.map((m) => (m.id === id ? current : m)),
      }));
    }
    function receive(e, d) {
      if (control.signal.aborted) return;
      if (["token", "response_token"].includes(e)) {
        if (answer.status === "streaming") {
          pending += String(d.text || "");
          timer ??= setTimeout(draw, 33);
        }
        return;
      }
      if (pending) draw();
      if (d.thread_id && ["done", "execution_completed"].includes(e))
        thread = d.thread_id;
      answer = applyEvent(answer, e, d);
      draw();
    }
    function finish() {
      if (job.current?.id === id) {
        job.current = null;
        setBusy(false);
      }
    }
    job.current = {
      id,
      cancel() {
        if (answer.status === "streaming") receive("execution_cancelled", {});
        control.abort();
        finish();
      },
    };
    setBusy(true);
    try {
      await streamChat(
        {
          message: text,
          thread_id: c.threadId,
          profile_name: name.slice(0, 40),
          message_id: id,
          knowledge_base_available: !!c.hasDocs,
        },
        control.signal,
        receive,
      );
      if (answer.status === "streaming")
        receive("error", {
          message: "Connection closed before the answer finished.",
        });
    } catch (err) {
      if (answer.status === "streaming")
        receive("error", { message: err.message || "Stream interrupted." });
    } finally {
      clearTimeout(timer);
      finish();
    }
    if (!control.signal.aborted && answer.status === "done") autoRead(answer);
  }
  return { busy, send, stop };
}
