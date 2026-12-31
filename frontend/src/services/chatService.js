import { recordSteps } from "../utils/activityLabels.js";
import { request } from "./api.js";
export async function readSSE(body, receive, signal) {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let buf = "",
    event = "",
    lines = [];
  function line(s) {
    if (!s) {
      if (lines.length) {
        let obj;
        try {
          obj = JSON.parse(lines.join("\n"));
        } catch {}
        if (obj && typeof obj === "object") receive(event, obj);
      }
      lines = [];
      event = "";
      return;
    }
    const split = s.indexOf(":"),
      val = s.slice(split + 1).replace(/^ /, "");
    if (s.startsWith("event:")) event = val.trim();
    if (s.startsWith("data:")) lines.push(val);
  }
  try {
    while (!signal?.aborted) {
      const { done, value } = await reader.read();
      buf += decoder.decode(value, { stream: !done });
      let ix;
      while ((ix = buf.indexOf("\n")) >= 0) {
        line(buf.slice(0, ix).replace(/\r$/, ""));
        buf = buf.slice(ix + 1);
      }
      if (done) {
        if (buf) line(buf);
        line("");
        return;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
export async function streamChat(json, signal, receive) {
  const res = await request("/api/chat/stream", {
    json,
    signal,
    headers: { Accept: "text/event-stream" },
  });
  await readSSE(
    res.body,
    (event, d) => {
      if (
        !signal.aborted &&
        (d.message_id == null || d.message_id === json.message_id)
      )
        receive(event, d);
    },
    signal,
  );
}
const pending = (s) =>
  ["working", "queued", "running", "pending", "started"].includes(s);
function appendSources(a, docs) {
  for (let doc of docs.flat().filter(Boolean)) {
    if (typeof doc === "string") doc = { title: doc, url: doc };
    const meta = doc.metadata || {},
      url =
        doc.url ||
        doc.link ||
        meta.url ||
        doc.source_url ||
        (/^https?:\/\//i.test(doc.source) ? doc.source : "") ||
        (/^https?:\/\//i.test(meta.source) ? meta.source : "") ||
        doc.image_url ||
        "",
      page = doc.page ?? meta.page ?? doc.page_number;
    const title =
      doc.title ||
      doc.filename ||
      meta.filename ||
      doc.source ||
      meta.source ||
      url ||
      "Source";
    const key = JSON.stringify([url || title, page]);
    const idx = a.sources.findIndex((x) => x.key === key);
    const source = { ...doc, url, page, title: String(title), key };
    if (idx < 0) a.sources.push(source);
    else if (doc.title || doc.metadata) {
      const old = a.sources[idx];
      a.sources[idx] = {
        ...old,
        ...source,
        title: doc.title ? String(doc.title) : old.title,
      };
    }
  }
}
export function applyEvent(m, event, d = {}, now = Date.now()) {
  if (d.message_id != null && d.message_id !== m.id) return m;
  if (event === "response_token" || event === "token") {
    const msg = { ...m, content: m.content + String(d.text ?? "") };
    if (!m.content && msg.content && m.status === "streaming") {
      const steps = m.activity.steps || [];
      if (!/writing|composing|generating/i.test(steps.at(-1) || ""))
        msg.activity = {
          ...m.activity,
          steps: [...steps, "Writing the answer"],
        };
    }
    return msg;
  }
  const a = {
      ...m.activity,
      timeline: [...m.activity.timeline],
      sources: [...(m.activity.sources || [])],
    },
    list = a.timeline;
  const msg = { ...m, activity: a };
  if (event === "routing") a.routing = d;
  else if (event === "status") {
    list.forEach((t, i) => {
      if (t.kind === "status") list[i] = { ...t, status: "completed" };
    });
    list.push({
      kind: "status",
      text: String(d.message || ""),
      status: "working",
    });
  } else if (
    [
      "agent",
      "activity_started",
      "activity_completed",
      "tool",
      "tool_result",
    ].includes(event)
  ) {
    const result = event === "tool_result",
      kind = result
        ? "tool"
        : event.startsWith("activity_")
          ? "activity"
          : event;
    const id = d.tool_call_id || d.activity_id || d.id;
    let name = String(
      d.name || d.title || d.label || d.message || d.activity || kind,
    );
    let status = result
      ? d.status || "finished"
      : event === "activity_completed"
        ? d.status || "completed"
        : d.status || "working";
    let idx = list.findIndex(
      (t) =>
        t.kind === kind &&
        (id && t.id ? t.id === id : t.name === name) &&
        (result ? t.output == null : pending(t.status)),
    );
    const old = list[idx] || {};
    if (result && old.status === "failed") status = "failed";
    if (!d.name && old.name) name = old.name;
    const entry = {
      ...old,
      kind,
      name,
      id: id || old.id,
      status,
      url: d.url || old.url,
      output: d.output ?? old.output,
    };
    if (idx < 0) list.push(entry);
    else list[idx] = entry;
    if (d.url) appendSources(a, [d]);
    let out = d.output;
    if (result && typeof out === "string") {
      try {
        out = JSON.parse(out);
      } catch {
        for (const hit of out.matchAll(/https?:\/\/[^\s<>"'\]\)]+/gi))
          appendSources(a, [hit[0].replace(/[.,;:]+$/, "")]);
      }
    }
    if (result && typeof out === "object" && out) {
      const items = Array.isArray(out)
        ? out
        : out.results || out.images || out.sources || out.documents || [out];
      if (Array.isArray(items))
        appendSources(
          a,
          items.filter(
            (v) =>
              v?.url ||
              v?.image_url ||
              v?.link ||
              v?.source_url ||
              (typeof v === "string" && /^https?:\/\//i.test(v)),
          ),
        );
    }
  } else if (event === "source_discovered")
    appendSources(a, [
      d.document || (typeof d.source === "object" && d.source) || d,
    ]);
  else if (event === "sources")
    appendSources(a, [d.documents || d.sources || []]);
  else if (
    [
      "done",
      "execution_completed",
      "error",
      "execution_failed",
      "execution_cancelled",
    ].includes(event)
  ) {
    let ok = event === "done" || event === "execution_completed",
      cancel = event === "execution_cancelled";
    msg.status = ok ? "done" : cancel ? "stopped" : "error";
    if (!ok)
      msg.error = {
        message: String(
          d.message ||
            d.error ||
            d.detail ||
            (cancel ? "Response stopped." : "Unable to finish this answer."),
        ),
        hint: d.hint ? String(d.hint) : "",
      };
    const final = d.answer || d.final_answer || d.response;
    if (typeof final === "string" && final) msg.content = final;
    msg.metrics = d.metrics || m.metrics;
    a.elapsed = a.elapsed ?? Math.max(0, now - m.createdAt);
    a.timeline = list.map((t) =>
      pending(t.status)
        ? { ...t, status: ok ? "completed" : cancel ? "cancelled" : "failed" }
        : t,
    );
  } else return m;
  if (event !== "sources" && Array.isArray(d.sources))
    appendSources(a, d.sources);
  if (msg.status === "streaming") recordSteps(m.activity, a, event, d);
  else delete a.steps;
  return msg;
}
