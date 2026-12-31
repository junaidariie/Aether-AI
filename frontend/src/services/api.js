export const demo = typeof __AETHER_DEMO__ !== "undefined" && __AETHER_DEMO__;
export const API_BASE = String(
  (typeof import.meta.env === "object" && import.meta.env.VITE_API_BASE_URL) ||
    "http://15.252.157.228:7860",
).replace(/\/+$/, "");
export class ApiError extends Error {
  constructor(msg, kind = "http", status = 0) {
    super(msg);
    this.kind = kind;
    this.status = status;
  }
}
let failed = false;
const memory = new Map();
export function warning() {
  return failed;
}
function fail() {
  failed = true;
  window.dispatchEvent(new Event("aether:storage"));
}
export function read(key, otherwise = null) {
  try {
    let v = memory.has(key)
      ? memory.get(key)
      : localStorage.getItem((demo ? "demo." : "") + key);
    return v == null
      ? otherwise
      : key === "aether.auth.token"
        ? v
        : JSON.parse(v);
  } catch {
    fail();
    return otherwise;
  }
}
export function write(key, v) {
  let raw =
    v == null ? null : key === "aether.auth.token" ? v : JSON.stringify(v);
  memory.set(key, raw);
  const k = (demo ? "demo." : "") + key;
  try {
    raw == null ? localStorage.removeItem(k) : localStorage.setItem(k, raw);
    memory.delete(key);
  } catch {
    fail();
  }
}
export const token = () => read("aether.auth.token", "");
export function clearSession() {
  write("aether.auth.token", null);
  write("aether.auth.user", null);
}
export function expire(sent) {
  if (sent && sent === token()) {
    clearSession();
    window.dispatchEvent(new Event("aether:unauthorized"));
  }
}
export function detail(body, status) {
  let d = body?.detail;
  return (
    (Array.isArray(d)
      ? d.map((x) => x.msg).join(" · ")
      : typeof d === "string"
        ? d
        : body?.message) || "Request failed (" + status + ")."
  );
}
export async function request(path, { json, auth = true, ...opts } = {}) {
  const sent = auth && token(),
    headers = new Headers(opts.headers);
  if (sent) headers.set("Authorization", "Bearer " + sent);
  if (json) {
    opts.method = "POST";
    opts.body = JSON.stringify(json);
    headers.set("Content-Type", "application/json");
  }
  let res;
  try {
    res =
      typeof __AETHER_DEMO__ !== "undefined" && __AETHER_DEMO__
        ? await (await import("../demo.js")).respond(path, { ...opts, json })
        : await fetch(API_BASE + path, { ...opts, headers });
  } catch (e) {
    if (opts.signal?.aborted || e.name === "AbortError")
      throw new ApiError("Request cancelled.", "abort");
    throw new ApiError(
      "Could not reach Aether. Check your connection and try again.",
      "network",
    );
  }
  if (!res.ok) {
    if (res.status === 401) expire(sent);
    throw new ApiError(
      detail(await res.json().catch(() => null), res.status),
      "http",
      res.status,
    );
  }
  return res;
}
export const get = async (...args) => (await request(...args)).json();
