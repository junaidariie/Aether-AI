import { AGENT_LABELS, TOOL_META } from "./constants.js";

const clean = (v) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
const pretty = (v) =>
  clean(v)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (x) => x.toUpperCase());
const key = (v) => clean(v).toLowerCase().replace(/[ -]/g, "_");
const decision = "Google Decision Model";

function agent(name) {
  const id = key(name);
  if (/supervisor/.test(id)) return "Supervisor";
  if (Object.hasOwn(AGENT_LABELS, id)) return AGENT_LABELS[id];
  return pretty(name);
}
function tool(name) {
  const id = key(name);
  if (/image|unsplash/.test(id)) return "Searching for images";
  if (/wiki/.test(id)) return "Searching Wikipedia";
  if (/doc.*code|code.*doc/.test(id)) return "Searching code documentation";
  if (/weather|forecast/.test(id)) return "Checking the weather";
  if (/news/.test(id)) return "Searching the news";
  if (/knowledge|retriev/.test(id)) return "Searching your documents";
  if (/fetch|read_page/.test(id)) return "Reading a webpage";
  if (/search|tavily|duckduckgo/.test(id)) return "Searching the web";
  if (/calculat/.test(id)) return "Calculating";
  if (/convert/.test(id)) return "Converting units";
  if (/datetime|date_time/.test(id)) return "Checking the time";
  return Object.hasOwn(TOOL_META, id) ? TOOL_META[id].label : pretty(name);
}
function shortStatus(label) {
  const text = clean(label);
  if (
    /\b(?:laya|router|routing|decision model|selecting (?:a |the )?model)\b/i.test(
      text,
    )
  )
    return decision;
  if (/supervisor/i.test(text)) return "Supervisor";
  if (
    /^(?:thinking|understanding your request|preparing|starting)[. …]*$/i.test(
      text,
    )
  )
    return "Thinking";
  if (/searching (?:the )?web/i.test(text)) return "Searching the web";
  return text;
}
function sourceLabel(doc) {
  try {
    const u = new URL(doc.url);
    if (/^https?:$/.test(u.protocol))
      return "Reading " + u.hostname.replace(/^www\./, "");
  } catch {}
  return (
    "Reading " +
    (clean(doc.title) || "a source") +
    (doc.page != null ? " · Page " + doc.page : "")
  );
}
// Keep ordering even if several events are delivered in one network chunk.
// Nothing here holds back response tokens or the terminal status.
export function recordSteps(previous, a, event, d) {
  let steps = previous.steps || [];
  const push = (v) => {
    const label = clean(v);
    if (label && (steps.at(-1) || "Thinking") !== label)
      steps = [...steps, label];
  };
  const name = clean(
    d.name ||
      d.title ||
      d.label ||
      d.message ||
      d.activity ||
      d.agent ||
      d.tool,
  );
  const running = ![
    "finished",
    "completed",
    "failed",
    "cancelled",
    "done",
    "error",
  ].includes(d.status);
  if (event === "routing") {
    const model = d.model || d.selected_model || d.model_name || d.model_id;
    const router = clean(d.router || d.decision_model);
    if (!steps.includes(decision))
      push(
        !router || /laya|google|decision/i.test(router)
          ? decision
          : pretty(router),
      );
    push(typeof model === "object" ? model?.name || model?.id : model);
  } else if (event === "agent" && running) {
    if (a.routing && !steps.includes("Supervisor")) push("Supervisor");
    push(agent(name));
  } else if (event === "tool" && running) push(tool(name));
  else if (event === "status" || event === "activity_started") {
    const kind = key(d.type || d.kind || d.activity_type);
    const label =
      kind === "tool"
        ? tool(name)
        : kind === "agent"
          ? agent(name)
          : shortStatus(name);
    if (label !== decision || !a.routing) push(label);
  }
  for (const item of a.sources.slice(previous.sources?.length || 0)) {
    const label = sourceLabel(item);
    if (steps.at(-1) === label && item.title && item.title !== item.url)
      push("Reading " + item.title);
    else push(label);
  }
  a.steps = steps;
}
