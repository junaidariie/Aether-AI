import {
  useState,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  createContext,
  useContext,
} from "react";
import { createPortal } from "react-dom";
import {
  motion as M,
  AnimatePresence as AP,
  useSpring,
  useReducedMotion,
} from "motion/react";
import {
  Check,
  Copy,
  X,
  LoaderCircle,
  Search,
  AlertCircle,
  Trash2,
} from "lucide-react";
export const spring = {
  type: "spring",
  stiffness: 400,
  damping: 32,
  mass: 0.8,
};
export const fade = { duration: 0.16 };
export const UI = createContext({});
export const useUI = () => useContext(UI);
export function DrawCheck() {
  let quiet = useReducedMotion();
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <M.path
        initial={{ pathLength: quiet ? 1 : 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.25 }}
        d="m5 12 4 4L20 5"
      />
    </svg>
  );
}
export function Swap({ children, value, dir = 0, block = false }) {
  return (
    <AP initial={false} mode="popLayout">
      <M.span
        className={block ? "block" : "line"}
        key={value}
        initial={{ opacity: 0, x: dir * 14, y: dir ? 0 : 4 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        exit={{ opacity: 0, x: -dir * 14, y: dir ? 0 : -4 }}
        transition={fade}
      >
        {children}
      </M.span>
    </AP>
  );
}
export function SegmentedPill({
  value,
  options,
  onChange,
  label,
  disabled = false,
  locked = false,
}) {
  const id = useId();
  return (
    <div
      className="segments"
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => {
        const i = options.indexOf(value),
          j = {
            ArrowLeft: i - 1,
            ArrowRight: i + 1,
            Home: 0,
            End: options.length - 1,
          }[e.key];
        if (j == null || locked || disabled) return;
        e.preventDefault();
        let k = (j + options.length) % options.length;
        onChange(options[k]);
        e.currentTarget.children[k].focus();
      }}
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="tab"
          disabled={disabled || (locked && o !== value)}
          aria-selected={o === value}
          tabIndex={o === value ? 0 : -1}
          onClick={() => onChange(o)}
        >
          {value === o && <M.i layoutId={id} transition={spring} />}
          <span>{o}</span>
        </button>
      ))}
    </div>
  );
}
export function ToggleSquash({ label, value, onChange }) {
  const [down, press] = useState(false),
    quiet = useReducedMotion();
  return (
    <button
      className="switch"
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      onPointerDown={() => press(true)}
      onPointerUp={() => press(false)}
      onPointerCancel={() => press(false)}
      onPointerLeave={() => press(false)}
      onClick={() => onChange(!value)}
    >
      <M.i animate={{ opacity: +value }} transition={fade} />
      <M.b
        animate={{ x: value ? 18 : 0, scaleX: down && !quiet ? 1.35 : 1 }}
        style={{ transformOrigin: value ? "right" : "left" }}
        transition={spring}
      />
    </button>
  );
}
export function HoldConfirm({ action, label, compact = false, children }) {
  const { confirm, settings } = useUI(),
    [down, press] = useState(false),
    timer = useRef(),
    held = useRef(false);
  const stop = () => {
    clearTimeout(timer.current);
    press(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const ask = settings.confirmDelete;
  return (
    <button
      type="button"
      aria-label={label}
      title={ask ? label + " · Hold or click to confirm" : label}
      className={"danger hold " + (compact ? "icon" : "")}
      onPointerDown={(e) => {
        if (e.button || !ask || !e.isPrimary) return;
        held.current = false;
        press(true);
        timer.current = setTimeout(() => {
          held.current = true;
          stop();
          action();
        }, 900);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail && held.current) return;
        ask ? confirm({ label, action }) : action();
      }}
    >
      <M.i
        style={{ transformOrigin: "left" }}
        animate={{ scaleX: down ? 1 : 0, opacity: down ? 1 : 0 }}
        transition={{ duration: down ? 0.9 : 0.16, ease: "linear" }}
      />
      <span className="line">
        {children || (
          <>
            <Trash2 />
            {!compact && label}
          </>
        )}
      </span>
    </button>
  );
}
export function MagneticButton({ children, active = true, ...props }) {
  const x = useSpring(0, spring),
    y = useSpring(0, spring),
    lx = useSpring(0, spring),
    ly = useSpring(0, spring),
    ref = useRef(),
    quiet = useReducedMotion();
  useEffect(() => {
    const set = (a = 0, b = 0) => {
      x.set(a);
      y.set(b);
      lx.set(a / 2);
      ly.set(b / 2);
    };
    if (
      !active ||
      quiet ||
      !matchMedia("(hover:hover) and (pointer:fine)").matches
    ) {
      set();
      return;
    }
    function track(e) {
      if (e.pointerType !== "mouse") return;
      const r = ref.current.getBoundingClientRect(),
        a = e.clientX - r.x - r.width / 2,
        b = e.clientY - r.y - r.height / 2,
        d = Math.hypot(a, b);
      d < 80 ? set(a * 0.075, b * 0.075) : set();
    }
    const reset = () => set();
    window.addEventListener("pointermove", track);
    document.addEventListener("pointerleave", reset);
    return () => {
      window.removeEventListener("pointermove", track);
      document.removeEventListener("pointerleave", reset);
    };
  }, [quiet, active]);
  return (
    <M.button {...props} ref={ref} style={{ x, y }}>
      <M.span className="line" style={{ x: lx, y: ly }}>
        {children}
      </M.span>
    </M.button>
  );
}
export function MorphButton({
  state = "idle",
  children,
  progress,
  states = {},
  className = "",
  ...props
}) {
  return (
    <M.button
      {...props}
      className={"morph " + className + (state === "error" ? " error" : "")}
      aria-live="polite"
    >
      {progress != null && (
        <M.i
          style={{ transformOrigin: "left" }}
          animate={{ scaleX: progress / 100 }}
          transition={fade}
        />
      )}
      <Swap value={state}>
        {states[state] ??
          {
            busy: <LoaderCircle className="spin" />,
            success: <DrawCheck />,
            error: "Retry",
          }[state] ??
          children}
      </Swap>
    </M.button>
  );
}
export function OriginMenu({
  label,
  trigger,
  children,
  className = "",
  side = false,
}) {
  const button = useRef(),
    box = useRef(),
    [pos, show] = useState(null);
  function close() {
    show(null);
    button.current?.focus();
  }
  useLayoutEffect(() => {
    if (!pos) return;
    box.current?.querySelector("button")?.focus({ preventScroll: true });
    function outside(e) {
      if (
        !box.current?.contains(e.target) &&
        !button.current?.contains(e.target)
      )
        show(null);
    }
    function key(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);
  return (
    <>
      <button
        className={className}
        aria-expanded={!!pos}
        aria-label={label}
        ref={button}
        onClick={() => {
          if (pos) return close();
          let r = button.current.getBoundingClientRect(),
            above = innerHeight - r.bottom < 190,
            x = Math.max(
              8,
              Math.min(innerWidth - 210, side ? r.right - 202 : r.left),
            );
          show({
            left: x,
            ...(above
              ? { bottom: innerHeight - r.top + 5 }
              : { top: r.bottom + 5 }),
            transformOrigin:
              (side ? "right" : "left") + " " + (above ? "bottom" : "top"),
          });
        }}
      >
        {trigger}
      </button>
      {createPortal(
        <AP>
          {pos && (
            <M.div
              role="group"
              aria-label={label}
              ref={box}
              className="popup"
              style={pos}
              initial="out"
              animate="in"
              exit="out"
              variants={{
                out: {
                  opacity: 0,
                  scale: 0.92,
                  transition: {
                    duration: 0.14,
                    staggerChildren: 0.02,
                    staggerDirection: -1,
                  },
                },
                in: {
                  opacity: 1,
                  scale: 1,
                  transition: { duration: 0.16, staggerChildren: 0.02 },
                },
              }}
            >
              {children(close).map((node, i) => (
                <M.div
                  key={i}
                  variants={{
                    out: { opacity: 0, y: -3 },
                    in: { opacity: 1, y: 0 },
                  }}
                  transition={fade}
                >
                  {node}
                </M.div>
              ))}
            </M.div>
          )}
        </AP>,
        document.body,
      )}
    </>
  );
}
export function SkeletonCard({ loading, index = 0, children, className = "" }) {
  return (
    <div
      className={"skeleton " + className + (loading ? " loading" : "")}
      aria-busy={loading}
    >
      {!loading && (
        <M.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: Math.min(6, index) * 0.04, duration: 0.16 }}
        >
          {children}
        </M.div>
      )}
    </div>
  );
}
export function CopyMorph({ text }) {
  let [copied, set] = useState(false),
    t = useRef(),
    { notify } = useUI();
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <button
      className="icon copy"
      aria-label={copied ? "Copied" : "Copy"}
      title="Copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          clearTimeout(t.current);
          t.current = setTimeout(() => set(false), 1600);
        } catch {
          notify("Copy unavailable. Select the text to copy manually.");
        }
      }}
    >
      <Swap value={copied}>{copied ? <DrawCheck /> : <Copy />}</Swap>
      <AP>
        {copied && (
          <M.small
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={fade}
          >
            Copied
          </M.small>
        )}
      </AP>
    </button>
  );
}
export function ToastStack({ items, dismiss }) {
  const [open, set] = useState(false);
  return (
    <div
      className="toasts"
      aria-live="polite"
      onPointerEnter={() => set(true)}
      onPointerLeave={() => set(false)}
      onFocus={() => set(true)}
      onBlur={() => set(false)}
    >
      <AP>
        {items.map(({ id, text, action, ok, sticky }, i) => (
          <M.div
            key={id}
            layout
            className="toast"
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{
              opacity: 1,
              y: open || sticky ? 0 : Math.min(2, items.length - i - 1) * 6,
              scale:
                open || sticky
                  ? 1
                  : 1 - 0.03 * Math.min(2, items.length - i - 1),
            }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={spring}
          >
            {ok ? <DrawCheck /> : <AlertCircle />}
            <span>{text}</span>
            {action && <button onClick={action}>Retry</button>}
            {!sticky && (
              <button
                aria-label="Dismiss"
                className="icon"
                onClick={() => dismiss(id)}
              >
                <X />
              </button>
            )}
          </M.div>
        ))}
      </AP>
    </div>
  );
}
export function ExpandSearch({ value, onChange, label, shortcut = false }) {
  const [open, set] = useState(false),
    ref = useRef(),
    trig = useRef();
  useEffect(() => {
    if (open) ref.current.focus();
  }, [open]);
  useEffect(() => {
    if (!shortcut) return;
    function key(e) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("[aria-modal=true]")
      ) {
        e.preventDefault();
        set(true);
        ref.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shortcut]);
  function close() {
    onChange("");
    set(false);
    requestAnimationFrame(() => trig.current?.focus());
  }
  return (
    <M.div
      layout
      transition={spring}
      className={"search " + (open ? "expanded" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <M.button
        layout="position"
        className="icon"
        ref={trig}
        aria-label={label}
        title={label + (shortcut ? " (Ctrl+K)" : "")}
        onClick={() => (open ? ref.current.focus() : set(true))}
      >
        <Search />
      </M.button>
      {open && (
        <>
          <input
            aria-label={label}
            ref={ref}
            placeholder={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <button aria-label="Close search" className="icon" onClick={close}>
            <X />
          </button>
        </>
      )}
    </M.div>
  );
}
export function InlineEdit({ value, save, cancel, label, max = 80 }) {
  const [v, set] = useState(value);
  return (
    <M.form
      className="edit"
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={spring}
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) save(v.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      }}
    >
      <input
        autoFocus
        onFocus={(e) => e.target.select()}
        aria-label={label}
        value={v}
        maxLength={max}
        onChange={(e) => set(e.target.value)}
      />
      <M.button
        initial={{ x: 6, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        aria-label="Save"
        className="icon"
        disabled={!v.trim()}
      >
        <Check />
      </M.button>
      <M.button
        initial={{ x: 9, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        aria-label="Cancel"
        type="button"
        className="icon"
        onClick={cancel}
      >
        <X />
      </M.button>
    </M.form>
  );
}
export function Ticker({ value, roll = false }) {
  const quiet = useReducedMotion(),
    [display, set] = useState(roll && !quiet ? 0 : value);
  useEffect(() => {
    if (!roll || quiet || !Number.isFinite(+value)) return;
    const start = performance.now(),
      from = +display;
    let frame;
    function step() {
      let t = Math.min(1, (performance.now() - start) / 270);
      set(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    }
    step();
    return () => cancelAnimationFrame(frame);
  }, [value, roll, quiet]);
  return (
    <span className="digits" aria-label={String(value)}>
      {String(roll && !quiet ? display : value)
        .split("")
        .map((v, i, a) => (
          <span aria-hidden key={a.length - i}>
            <Swap value={v}>{v}</Swap>
          </span>
        ))}
    </span>
  );
}
export function LiquidLike({ on, onClick }) {
  const quiet = useReducedMotion(),
    id = useId();
  return (
    <button
      className="icon like"
      aria-label="Like"
      aria-pressed={!!on}
      title="Like"
      onClick={onClick}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      >
        <defs>
          <clipPath id={id}>
            <path d="M12 21 3.6 12.4C-2 6.4 6.5-1.2 12 5 17.5-1.2 26 6.4 20.4 12.4Z" />
          </clipPath>
        </defs>
        <g clipPath={"url(#" + id + ")"}>
          <M.path
            stroke="none"
            fill="currentColor"
            initial={false}
            animate={{ y: on ? -6 : 23, x: on ? -12 : 0, opacity: +!!on }}
            transition={{ duration: quiet ? 0.12 : 0.36 }}
            d="M-1 2q3-4 7 0t7 0t7 0t7 0t7 0t7 0V32H-1Z"
          />
        </g>
        <path d="M12 21 3.6 12.4C-2 6.4 6.5-1.2 12 5 17.5-1.2 26 6.4 20.4 12.4Z" />
      </svg>
      {!quiet &&
        on &&
        Array.from({ length: 6 }, (_, i) => (
          <M.i
            key={i}
            initial={{ opacity: 1 }}
            animate={{
              x: Math.sin(i * 1.047) * 15,
              y: Math.cos(i * 1.047) * 15,
              opacity: 0,
            }}
            transition={{ duration: 0.4 }}
          />
        ))}
    </button>
  );
}
