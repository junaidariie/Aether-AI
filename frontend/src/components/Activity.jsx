import { useEffect, useState } from "react";
import { motion as M, AnimatePresence as AP } from "motion/react";
import {
  Globe,
  ArrowUpRight,
  FileText,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import { useId, useRef } from "react";
import { Time } from "./Common";
import { SkeletonCard } from "./motion";
const str = (v) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));
export function safe(value) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
}
const picture = (u) =>
  /\.(avif|webp|png|jpe?g|gif)([?#]|$)|images\.unsplash\.com/i.test(u);
export function Source({ source: s, index = 0 }) {
  const url = safe(s.url),
    img = safe(s.image_url || s.thumbnail || (picture(url) ? url : ""));
  const [loading, set] = useState(true),
    [broken, fail] = useState(false);
  useEffect(() => {
    if (img) return;
    let t = setTimeout(() => set(false), 130);
    return () => clearTimeout(t);
  }, [img]);
  const Tag = url ? "a" : "div",
    domain = url ? new URL(url).hostname.replace(/^www\./, "") : "Document";
  return (
    <div className="source" title={s.metadata ? str(s.metadata) : s.title}>
      {img && (
        <span className={"preview " + (loading ? "loading" : "")}>
          <a href={url || img} rel="noopener noreferrer" target="_blank">
            {broken ? (
              "Image unavailable"
            ) : (
              <img
                referrerPolicy="no-referrer"
                loading="lazy"
                src={img}
                alt={s.title || "Source image"}
                onLoad={() => set(false)}
                onError={() => {
                  fail(true);
                  set(false);
                }}
              />
            )}
          </a>
        </span>
      )}
      <SkeletonCard
        loading={!img && loading}
        className="sourceCard"
        index={index}
      >
        <Tag
          href={url || undefined}
          target={url ? "_blank" : undefined}
          rel={url ? "noopener noreferrer" : undefined}
        >
          {url ? <Globe /> : <FileText />}
          <span className="grow">
            <strong className="ell">
              {s.title === url ? domain : s.title || domain}
            </strong>
            <small className="ell">
              {s.photographer?.name || str(s.photographer) || domain}
              {s.page != null && " · Page " + str(s.page)}
            </small>
          </span>
          {url && <ArrowUpRight />}
        </Tag>
      </SkeletonCard>
    </div>
  );
}
export function Sources({ items }) {
  const [open, set] = useState(false),
    id = useId(),
    trigger = useRef();
  function escape(e) {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      set(false);
      trigger.current.focus();
    }
  }
  if (!items?.length) return null;
  return (
    <>
      <button
        className="references"
        ref={trigger}
        aria-label="Sources"
        aria-expanded={open}
        aria-controls={id}
        onKeyDown={escape}
        onClick={() => set(!open)}
      >
        <BookOpen />
        Sources
        <M.span
          className="sourceCount"
          key={items.length}
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          {items.length}
        </M.span>
        <M.span className="line" animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown />
        </M.span>
      </button>
      <AP initial={false}>
        {open && (
          <M.div
            id={id}
            className="sourceList"
            role="region"
            aria-label="Answer sources"
            onKeyDown={escape}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.16 }}
          >
            {items.map((s, i) => (
              <Source key={s.key || i} source={s} index={i} />
            ))}
          </M.div>
        )}
      </AP>
    </>
  );
}
const empty = [];
export default function Activity({ m }) {
  const live = m.status === "streaming",
    a = m.activity || {},
    steps = a.steps || empty;
  const [cursor, set] = useState(0);
  const since = useRef(performance.now());
  useEffect(() => {
    if (!live || cursor >= steps.length) return;
    const dwell = steps.length - cursor > 3 ? 300 : 520;
    const timer = setTimeout(
      () => {
        since.current = performance.now();
        set((i) => i + 1);
      },
      Math.max(0, dwell - (performance.now() - since.current)),
    );
    return () => clearTimeout(timer);
  }, [cursor, steps, live]);
  if (!live && a.elapsed == null) return null;
  const label = live
    ? steps[cursor - 1] || "Thinking"
    : m.status === "done"
      ? "Worked for"
      : m.status === "stopped"
        ? "Stopped after"
        : "Failed after";
  return (
    <div className={"activity" + (live ? " activeStep" : " completeStep")}>
      <span className="stepSlot" role="status">
        <M.span
          className="stepText"
          key={label}
          title={label}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.17 }}
        >
          {label}
        </M.span>
      </span>
      <Time start={m.createdAt} elapsed={live ? undefined : a.elapsed} />
    </div>
  );
}
