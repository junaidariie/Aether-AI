import { useEffect, useLayoutEffect, useState, useRef } from "react";
import { motion as M } from "motion/react";
import { X } from "lucide-react";
import { demo } from "../services/api";
import { spring, useUI, Ticker } from "./motion";
export function Logo({ mark = false }) {
  return (
    <span className="brand">
      <svg aria-hidden viewBox="0 0 42 38" fill="none">
        <path
          d="M2 34 18.1 4.4a3.4 3.4 0 0 1 6 0L40 34h-8.8L21 14.4 10.7 34Z"
          fill="#90ceff"
        />
        <path d="m14.5 34 6.6-12.1L27.5 34Z" fill="#468ffc" />
      </svg>
      {!mark && "Aether AI"}
    </span>
  );
}
export function Health() {
  const { online } = useUI();
  return (
    <span className="health" role="status">
      <M.i
        key={String(online)}
        className={online == null ? "unknown" : online ? "" : "bad"}
        initial={{ scale: 1.6, opacity: 0.5 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={spring}
      />
      {demo
        ? "Local demo"
        : online == null
          ? "Connecting"
          : online
            ? "System online"
            : "Offline"}
    </span>
  );
}
export function Time({ start, elapsed }) {
  const [ms, set] = useState(() => Date.now() - start);
  useEffect(() => {
    if (elapsed != null) return;
    const id = setInterval(() => set(Date.now() - start), 500);
    return () => clearInterval(id);
  }, [start, elapsed]);
  let sec = Math.max(0, Math.floor((elapsed ?? ms) / 1000)) || 0;
  return (
    <span className="time">
      {sec >= 60 && (
        <>
          <Ticker value={Math.floor(sec / 60)} />m{" "}
        </>
      )}
      <Ticker value={sec % 60} />s
    </span>
  );
}
export function Modal({
  title,
  children,
  close,
  className = "",
  drawer = false,
}) {
  const ref = useRef();
  useLayoutEffect(() => {
    const last = document.activeElement;
    const el = ref.current;
    el.querySelector("button:not(:disabled),input")?.focus();
    return () => {
      if (last?.isConnected) last.focus();
    };
  }, []);
  return (
    <M.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={"shade " + (drawer ? "drawer" : "")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <M.section
        className={"modal " + className}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
        initial={drawer ? { x: "100%" } : { scale: 0.96, y: 10 }}
        animate={{ scale: 1, x: 0, y: 0 }}
        exit={drawer ? { x: "100%" } : { scale: 0.96 }}
        transition={spring}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close();
          }
          if (e.key === "Tab") {
            const els = [
              ...ref.current.querySelectorAll(
                'a,button:not(:disabled),input,select,[tabindex="0"]',
              ),
            ].filter((n) => n.tabIndex >= 0 && n.getClientRects().length);
            if (e.target === els[e.shiftKey ? 0 : els.length - 1]) {
              e.preventDefault();
              els[e.shiftKey ? els.length - 1 : 0]?.focus();
            }
          }
        }}
      >
        <div className="modalTitle">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </M.section>
    </M.div>
  );
}
