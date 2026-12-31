import test from "node:test";
import assert from "node:assert/strict";
import {
  readSSE,
  applyEvent,
  streamChat,
} from "../src/services/chatService.js";
import { validate } from "../src/services/knowledgeBaseService.js";
import { plain, speak, transcribe } from "../src/services/speechService.js";
import { request, write, token } from "../src/services/api.js";
const init = () => ({
  id: "answer",
  status: "streaming",
  content: "",
  activity: { timeline: [], sources: [] },
  createdAt: 10,
});
test("split UTF-8, multiline SSE, malformed events and missing final delimiter", async () => {
  const wire =
    'event: token\r\ndata: {"text":\r\ndata: "हैलो 🌎"}\r\n\r\nevent: broken\ndata: !\n\nevent: done\ndata: {}';
  const events = [];
  await readSSE(
    new ReadableStream({
      start(c) {
        for (let n of new TextEncoder().encode(wire))
          c.enqueue(Uint8Array.of(n));
        c.close();
      },
    }),
    (e, d) => events.push([e, d]),
  );
  assert.deepEqual(events, [
    ["token", { text: "हैलो 🌎" }],
    ["done", {}],
  ]);
});
test("thread isolation, token aliases, cancelled partial output", () => {
  let m = applyEvent(init(), "token", { message_id: "other", text: "bad" });
  m = applyEvent(m, "response_token", {
    message_id: "answer",
    text: "partial",
  });
  m = applyEvent(m, "execution_cancelled");
  assert.equal(m.content, "partial");
  assert.equal(m.status, "stopped");
});
test("final answers, inferred agent completion, late tool outputs and deduplicated sources", () => {
  let m = init();
  for (let [e, d] of [
    ["routing", { confidence: 0.97 }],
    ["agent", { name: "future_agent" }],
    ["tool", { name: "query", status: "queued" }],
    ["tool", { name: "query", status: "running" }],
    ["sources", { documents: [{ url: "https://example.org" }] }],
    ["execution_completed", { answer: "yes" }],
    [
      "tool_result",
      { name: "query", output: "value", url: "https://example.org" },
    ],
  ])
    m = applyEvent(m, e, d, 5010);
  assert.equal(m.content, "yes");
  assert.equal(m.activity.elapsed, 5000);
  assert.equal(m.activity.timeline.length, 2);
  assert.equal(m.activity.timeline[0].status, "completed");
  assert.equal(m.activity.timeline[1].output, "value");
  assert.equal(m.activity.sources.length, 1);
});
test("execution failure preserves the partial answer", () => {
  let m = applyEvent(init(), "token", { text: "partial" });
  m = applyEvent(m, "execution_failed", { message: "Disconnected" });
  assert.equal(m.status, "error");
  assert.equal(m.error.message, "Disconnected");
  assert.equal(m.content, "partial");
});
test("20 MiB PDF boundary, empty files and wrong MIME", () => {
  const f = { name: "file.PDF", size: 20971520, type: "application/pdf" };
  assert.equal(validate(f), undefined);
  for (let change of [
    { size: 0 },
    { size: f.size + 1 },
    { type: "text/html" },
    { name: "x.exe" },
  ])
    assert.ok(validate({ ...f, ...change }));
});
test("remove code and Markdown before read-aloud", () => {
  assert.equal(
    plain("**Hello**\n```python\nsecret()\n```\n[World](https://example.org)"),
    "Hello\nWorld",
  );
});
test("STT multipart and TTS payload", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, o) => {
    if (url.includes("/stt")) {
      assert.match(url, /language=hi/);
      assert.equal(o.body.get("file_path").name, "recording.webm");
      return Response.json({ text: "hi", detected_language: "hi" });
    }
    assert.deepEqual(JSON.parse(o.body), {
      voice: "Kore",
      language: "en",
      text: "Hello",
    });
    return new Response(new Blob(["WAV"]));
  });
  const r = await transcribe(
    new Blob(["sample"], { type: "audio/webm" }),
    "hi",
  );
  assert.equal(r.detected_language, "hi");
  await speak("Hello", {
    voice: "Kore",
    ttsLanguage: "en",
    speed: 2,
    volume: 0.5,
  });
});
test("Bearer stream filters unrelated messages. Only the current session expires on 401", async (t) => {
  const store = new Map();
  globalThis.localStorage = {
    setItem: (k, v) => store.set(k, v),
    getItem: (k) => store.get(k),
    removeItem: (k) => store.delete(k),
  };
  globalThis.window = new EventTarget();
  let count = 0;
  window.addEventListener("aether:unauthorized", () => count++);
  write("aether.auth.token", "test");
  t.mock.method(globalThis, "fetch", async (url, o) => {
    assert.equal(o.headers.get("Authorization"), "Bearer test");
    if (url.endsWith("stream"))
      return new Response(
        'event: token\ndata: {"message_id":"no","text":"bad"}\n\nevent: token\ndata: {"message_id":"yes","text":"good"}\n\n',
      );
    return Response.json({ detail: [{ msg: "Expired" }] }, { status: 401 });
  });
  let result = "";
  await streamChat(
    { message_id: "yes" },
    new AbortController().signal,
    (_, d) => (result += d.text),
  );
  assert.equal(result, "good");
  await assert.rejects(request("/auth/me"), /Expired/);
  assert.equal(count, 1);
  assert.equal(token(), "");
});

test("single line order is preserved for batched routing, tools and sources", () => {
  let m = init();
  for (const [event, d] of [
    ["status", { message: "Thinking" }],
    ["routing", { selected_model: "Qwen3 Next 80B" }],
    ["agent", { name: "web_search_agent", status: "working" }],
    ["tool", { name: "web_search_tavily", status: "queued" }],
    ["tool", { name: "web_search_tavily", status: "running" }],
    [
      "sources",
      {
        documents: [
          { url: "https://example.org/" },
          { url: "https://example.com/news" },
        ],
      },
    ],
    ["response_token", { text: "Example" }],
  ])
    m = applyEvent(m, event, d);
  assert.deepEqual(m.activity.steps, [
    "Google Decision Model",
    "Qwen3 Next 80B",
    "Supervisor",
    "Web Search Agent",
    "Searching the web",
    "Reading example.org",
    "Reading example.com",
    "Writing the answer",
  ]);
  m = applyEvent(m, "done", {}, 10010);
  assert.equal(m.activity.elapsed, 10000);
  assert.equal(m.activity.steps, undefined);
  m = applyEvent(
    m,
    "tool_result",
    {
      output: {
        sources: [
          { url: "https://example.org/", title: "Full name" },
          { link: "https://example.edu/" },
        ],
      },
    },
    20010,
  );
  assert.equal(m.activity.sources.length, 3);
  assert.equal(m.activity.sources[0].title, "Full name");
  assert.equal(m.activity.elapsed, 10000);
  assert.equal(m.activity.steps, undefined);
});
test("URLs from document metadata and text tool outputs remain available after completion", () => {
  let m = applyEvent(init(), "source_discovered", {
    source: { metadata: { source: "https://example.org/doc", page: 2 } },
  });
  m = applyEvent(m, "execution_completed", {});
  m = applyEvent(m, "tool_result", {
    name: "search",
    output: "[Source](https://example.org/other)",
  });
  assert.deepEqual(
    m.activity.sources.map((s) => s.url),
    ["https://example.org/doc", "https://example.org/other"],
  );
  assert.equal(m.activity.sources[0].page, 2);
});
