import { get, API_BASE, token, detail, expire } from "./api.js";
const root = "/api/knowledge-base/";
const q = (id) => "?thread_id=" + encodeURIComponent(id);
export function validate(file) {
  if (
    !/\.pdf$/i.test(file.name) ||
    (file.type && file.type !== "application/pdf")
  )
    return "Only PDF files are allowed.";
  if (!file.size) return "The PDF is empty.";
  if (file.size > 20 * 1024 * 1024) return "Each PDF must be 20 MB or smaller.";
}
async function checked(p) {
  const r = await p;
  if (r.success === false) throw Error(r.message || "Document request failed.");
  return r;
}
export const listDocs = (id, signal) =>
  checked(get(root + "documents" + q(id), { signal })).then(
    (r) => r.documents || [],
  );
export const status = (id, signal) =>
  checked(get(root + "status" + q(id), { signal }));
export const removeDoc = (id, signal) =>
  checked(
    get(root + "documents/" + encodeURIComponent(id), {
      method: "DELETE",
      signal,
    }),
  );
export async function upload(files, id, progress, signal) {
  if (typeof __AETHER_DEMO__ !== "undefined" && __AETHER_DEMO__)
    return (await import("../demo.js")).upload(files, id, progress, signal);
  const body = new FormData(),
    sent = token();
  files.forEach((f) => body.append("files", f));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", API_BASE + root + "upload" + q(id));
    xhr.setRequestHeader("Authorization", "Bearer " + sent);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.round((100 * e.loaded) / e.total));
    };
    xhr.upload.onload = () => progress(100);
    xhr.onload = () => {
      const r = xhr.response;
      if (xhr.status === 401) expire(sent);
      if (xhr.status >= 200 && xhr.status < 300 && Array.isArray(r?.results))
        resolve(r.results);
      else reject(Error(detail(r, xhr.status)));
    };
    xhr.onerror = () => reject(Error("Upload failed. Check your connection."));
    xhr.onabort = () => reject(Error("Upload cancelled."));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}
