// Imported exclusively by the demo build. No network, JWT, saved passwords, or document bytes.
import { read, write } from "./services/api";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reply = (v) => new Response(JSON.stringify(v));
const locations = new Map();
const key = (id) => "pdf." + read("aether.auth.user")?.id + "." + id;
export async function upload(files, id, progress, signal) {
  for (let p = 0; p <= 100; p += 10) {
    await wait(75);
    if (signal.aborted) return [];
    progress(p);
  }
  await wait(750);
  if (signal.aborted) return [];
  let results = files.map((f) => ({
    filename: f.name,
    document_id: crypto.randomUUID(),
    success: true,
    chunks: 12,
  }));
  results.forEach((r) => locations.set(r.document_id, id));
  write(key(id), [...read(key(id), []), ...results]);
  return results;
}
export async function respond(path, { json, method, signal }) {
  const u = new URL(path, "https://demo.invalid"),
    p = u.pathname,
    id = u.searchParams.get("thread_id");
  await wait(p.startsWith("/auth") ? 400 : 180);
  if (p === "/health") return reply({ status: "ok" });
  if (p === "/auth/logout") return reply({});
  if (p.startsWith("/auth/"))
    return reply({
      access_token: "sample-session",
      username: json.username,
      user_id: "sample-" + json.username,
    });
  if (p.endsWith("/status"))
    return reply({ has_documents: !!read(key(id), []).length });
  if (p.endsWith("/documents")) return reply({ documents: read(key(id), []) });
  if (method === "DELETE") {
    let doc = p.split("/").pop();
    for (let c of [
      ...read("agentic.conversations.v1:" + read("aether.auth.user").id, []),
      { threadId: locations.get(doc) },
    ]) {
      let k = key(c.threadId);
      write(
        k,
        read(k, []).filter((d) => d.document_id !== doc),
      );
    }
    return reply({ success: true });
  }
  if (p === "/tts/available_voices")
    return reply({
      Voices: ["Kore", "Aoede", "Puck", "Zephyr"].map((Voice) => ({ Voice })),
    });
  if (p === "/stt/supported_languages") return reply({});
  if (p === "/stt")
    return reply({ text: "Sample transcript. Edit this before sending." });
  if (p !== "/api/chat/stream") throw Error("Unknown demo route");
  const q = json.message.toLowerCase();
  let sample = q.includes("python")
    ? [
        "coding_agent",
        "search_code_docs",
        "Python documentation",
        "https://docs.python.org/3/tutorial/datastructures.html",
        "A **list comprehension** builds a new list from an iterable. Here’s a way to square only the even numbers.\n\n```python\nnumbers = [1, 2, 3, 4, 5, 6]\nsquares = [n**2 for n in numbers if n % 2 == 0]\nprint(squares)  # [4, 16, 36]\n```\n\nThe condition filters the input before the expression squares each value.",
      ]
    : q.includes("travel") || q.includes("kyoto")
      ? [
          "web_search_agent",
          "web_search_tavily",
          "Kyoto travel guide",
          "https://kyoto.travel/en/",
          "## Two days in Kyoto\n\n| Day | Morning | Afternoon |\n|---|---|---|\n| 1 | Kiyomizu-dera | Walk through Gion |\n| 2 | Arashiyama bamboo grove | Tenryu-ji garden |\n\nStart early to beat the crowds and leave the evenings free for dinner along the river.",
        ]
      : q.includes("image")
        ? [
            "image_search_agent",
            "image_search_unsplash",
            "Unsplash",
            "https://unsplash.com/",
            "For a **mountain sunrise**, look for three elements.\n\n- A dark foreground ridge\n- Mist separating the peaks\n- Warm sunlight on the summit\n\nThe live image agent can return matching photos with credits.",
          ]
        : [
            "web_search_agent",
            "web_search_tavily",
            "Retrieval-augmented generation",
            "https://en.wikipedia.org/wiki/Retrieval-augmented_generation",
            "**Retrieval-augmented generation (RAG)** lets a model look up relevant information before answering. Think of an open-book exam.\n\n1. **Retrieve** relevant passages from your documents.\n2. **Augment** the prompt with those passages.\n3. **Generate** an answer grounded in the evidence.\n\nFor example, a support assistant can check your latest returns policy and cite the exact paragraph it used.",
          ];
  let [agent, tool, title, url, answer] = sample;
  if (!/python|travel|kyoto|image|rag|retriev/.test(q))
    answer =
      "This is a **sample reply**. Try asking about RAG, Python list comprehensions, a Kyoto itinerary or mountain images.\n\nWith FastAPI connected, Aether can answer your own questions.";
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(controller) {
        function emit(e, d) {
          if (!signal.aborted)
            controller.enqueue(
              enc.encode(
                "event: " +
                  e +
                  "\ndata: " +
                  JSON.stringify({ ...d, message_id: json.message_id }) +
                  "\n\n",
              ),
            );
        }
        emit("status", { message: "Thinking" });
        await wait(480);
        emit("status", { message: "Google Decision Model" });
        await wait(650);
        emit("routing", {
          model: "Qwen3 Next 80B",
          confidence: 0.96,
          task: "simple",
          reason: "The request can be answered with a single lookup.",
        });
        await wait(630);
        emit("status", { message: "Supervisor" });
        await wait(540);
        emit("agent", { name: agent, status: "working" });
        await wait(530);
        emit("tool", { name: tool, status: "queued" });
        await wait(300);
        emit("tool", { name: tool, status: "running" });
        await wait(700);
        emit("tool", { name: tool, status: "finished" });
        emit("source_discovered", { title, url });
        await wait(560);
        if (title === "Retrieval-augmented generation") {
          emit("sources", {
            documents: [
              {
                title: "What is RAG?",
                url: "https://aws.amazon.com/what-is/retrieval-augmented-generation/",
              },
            ],
          });
          await wait(570);
        }
        emit("status", { message: "Writing the answer" });
        for (const text of answer.match(/.{1,6}/gs)) {
          if (signal.aborted) break;
          emit("response_token", { text });
          await wait(38);
        }
        emit("done", { answer, thread_id: json.thread_id });
        await wait(270);
        emit("tool_result", { name: tool, output: title, url });
        if (agent === "coding_agent")
          emit("source_discovered", {
            title: "Python expressions",
            url: "https://docs.python.org/3/reference/expressions.html",
          });
        controller.close();
      },
    }),
  );
}

// The offline build never sends text to a speech provider.
export function readSample(text, settings, finish, notify) {
  const engine = window.speechSynthesis;
  const voice = engine
    ?.getVoices()
    .find((v) => v.localService && /^en[-_]/i.test(v.lang));
  let timer,
    started,
    utterance,
    paused = false,
    closed = false,
    remaining = Math.min(30000, Math.max(5500, text.length * 60));
  function run() {
    started = performance.now();
    timer = setTimeout(finish, remaining);
  }
  function fallback() {
    if (closed || timer) return;
    utterance = null;
    notify(
      "No local English voice available. Showing a silent waveform preview.",
    );
    if (!paused) run();
  }
  if (voice) {
    utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.rate = settings.speed;
    utterance.volume = Math.min(1, settings.volume);
    utterance.onend = () => {
      if (!closed) finish();
    };
    utterance.onerror = fallback;
    engine.speak(utterance);
  } else fallback();
  return {
    pause() {
      paused = true;
      if (utterance) engine.pause();
      else {
        clearTimeout(timer);
        timer = null;
        remaining -= performance.now() - started;
      }
    },
    resume() {
      paused = false;
      if (utterance) engine.resume();
      else run();
    },
    stop() {
      closed = true;
      clearTimeout(timer);
      if (utterance) {
        utterance.onend = utterance.onerror = null;
        engine.cancel();
      }
    },
  };
}
