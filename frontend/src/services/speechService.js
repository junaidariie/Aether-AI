import { get, request } from "./api.js";
export const voices = (signal) =>
  get("/tts/available_voices", { signal, auth: false }).then(
    (r) => r.Voices || [],
  );
export const languages = (signal) =>
  get("/stt/supported_languages", { signal, auth: false });
export async function transcribe(blob, language, signal) {
  if (!blob.size) throw Error("No audio recorded. Try speaking again.");
  if (blob.size > 100 * 1024 * 1024)
    throw Error("Recording exceeds 100 MB. Try a shorter recording.");
  const f = new FormData(),
    ext = blob.type.includes("mp4")
      ? "mp4"
      : blob.type.includes("ogg")
        ? "ogg"
        : "webm";
  f.append("file_path", blob, "recording." + ext);
  const params = new URLSearchParams({
    language_detection: String(language === "auto"),
  });
  if (language !== "auto") params.set("language", language);
  const r = await get("/stt?" + params, {
    method: "POST",
    body: f,
    auth: false,
    signal,
  });
  if (!r.text?.trim()) throw Error("No speech detected. Please try again.");
  return r;
}
export function plain(text) {
  return text
    .replace(/^`{3}[^\n]*[\s\S]*?(?:^`{3}|(?![\s\S]))/gm, "")
    .replace(/~~~[\s\S]*?~~~/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[>#\s-]+/gm, "")
    .replace(/[*_`~|]/g, "")
    .trim();
}
export async function speak(content, { voice, ttsLanguage }, signal) {
  const text = plain(content);
  if (!text || text.length > 100000)
    throw Error(
      text
        ? "Answer exceeds the speech limit."
        : "No readable text outside code blocks.",
    );
  const r = await request("/tts", {
    json: { text, voice, language: ttsLanguage === "ar" ? "ar" : "en" },
    auth: false,
    signal,
  });
  const blob = await r.blob();
  if (!blob.size) throw Error("Empty audio returned.");
  return blob;
}
