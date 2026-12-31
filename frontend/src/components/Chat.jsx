import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  memo,
  isValidElement,
} from "react";
import {
  motion as M,
  AnimatePresence as AP,
  useReducedMotion,
} from "motion/react";
import { RotateCcw, ArrowDown, ThumbsDown, TriangleAlert } from "lucide-react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import Playback from "./Playback";
import Activity, { Source, Sources, safe } from "./Activity";
import { CopyMorph, LiquidLike, spring } from "./motion";
let plugin;
const extract = (node) =>
  typeof node === "string"
    ? node
    : Array.isArray(node)
      ? node.map(extract).join("")
      : isValidElement(node)
        ? extract(node.props.children)
        : "";
function Code({ children, node }) {
  const lang = node.children[0]?.properties?.className
    ?.find((x) => x.startsWith("language-"))
    ?.slice(9);
  return (
    <div className="code">
      <div className="row">
        {lang || "Code"}
        <CopyMorph text={extract(children).replace(/\n$/, "")} />
      </div>
      <pre>{children}</pre>
    </div>
  );
}
const components = {
  pre: Code,
  table: ({ children }) => (
    <div className="table">
      <table>{children}</table>
    </div>
  ),
  img: ({ src, alt }) =>
    safe(src) ? (
      <Source source={{ image_url: src, url: src, title: alt || src }} />
    ) : (
      alt
    ),
  a: ({ href, children }) =>
    safe(href) ? (
      /\.(png|gif|webp|jpe?g)([?#]|$)|images\.unsplash\.com/i.test(href) ? (
        <Source source={{ url: href, title: extract(children) }} />
      ) : (
        <a target="_blank" rel="noopener noreferrer" href={href}>
          {children}
        </a>
      )
    ) : (
      children
    ),
  p: ({ children, node }) => {
    const only = node.children.length === 1 && node.children[0];
    if (only?.tagName === "a" && safe(only.properties.href))
      return (
        <Source
          source={{ title: extract(children), url: only.properties.href }}
        />
      );
    return <div className="para">{children}</div>;
  },
};
const Rich = memo(function Rich({ text }) {
  const [highlight, set] = useState(() => plugin);
  useEffect(() => {
    if (!highlight && /```|~~~/.test(text))
      import("rehype-highlight")
        .then((m) => {
          plugin = m.default;
          set(() => plugin);
        })
        .catch(() => {});
  }, [text]);
  return (
    <Markdown
      components={components}
      remarkPlugins={[gfm]}
      rehypePlugins={highlight ? [highlight] : []}
      urlTransform={safe}
    >
      {text}
    </Markdown>
  );
});
function Streaming({ text }) {
  const quiet = useReducedMotion(),
    last = useRef(""),
    chunks = useRef([]);
  const batch = text.slice(last.current.length);
  const recent = chunks.current.slice(-5);
  useLayoutEffect(() => {
    if (batch) {
      chunks.current = [
        ...chunks.current.slice(-4),
        { start: last.current.length, text: batch },
      ];
      last.current = text;
    }
  }, [text]);
  return (
    <div className="liveText">
      {text.slice(0, recent[0]?.start ?? last.current.length)}
      {[
        ...recent,
        ...(batch ? [{ start: last.current.length, text: batch }] : []),
      ].map((c) => (
        <M.span
          key={c.start}
          initial={{ opacity: 0.2, filter: quiet ? "none" : "blur(4px)", y: 2 }}
          animate={{ opacity: 1, filter: quiet ? "none" : "blur(0px)", y: 0 }}
        >
          {c.text}
        </M.span>
      ))}
      <i />
    </div>
  );
}
const Answer = memo(
  function Answer({ m, chat, tts, again, rate }) {
    const live = m.status === "streaming",
      problem = m.status === "stopped" || m.status === "error";
    return (
      <article className="answer">
        <div className="grow">
          <Activity m={m} />
          <div className="markdown">
            {live ? (
              m.content && <Streaming text={m.content} />
            ) : (
              <Rich text={m.content} />
            )}
          </div>
          {problem && (
            <M.div
              layout
              className="interrupt"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={spring}
            >
              <TriangleAlert />
              <div className="grow">
                {m.error?.message ||
                  (m.status === "stopped"
                    ? "Response stopped."
                    : "Response interrupted.")}
                <small>{m.error?.hint}</small>
              </div>
              {again && (
                <button
                  className="secondary"
                  disabled={chat.busy}
                  onClick={again}
                >
                  <RotateCcw />
                  Regenerate
                </button>
              )}
            </M.div>
          )}
          {!live && (m.content || m.activity?.sources?.length > 0) && (
            <div className="actions">
              {!!m.content && (
                <div className="quickActions">
                  <CopyMorph text={m.content} />
                  <LiquidLike
                    on={m.feedback === "like"}
                    onClick={() => rate("like")}
                  />
                  <button
                    className="icon"
                    aria-pressed={m.feedback === "dislike"}
                    title="Dislike"
                    aria-label="Dislike"
                    onClick={() => rate("dislike")}
                  >
                    <ThumbsDown />
                  </button>
                  {!problem && again && (
                    <button
                      className="icon"
                      title="Regenerate"
                      aria-label="Regenerate"
                      disabled={chat.busy}
                      onClick={again}
                    >
                      <RotateCcw />
                    </button>
                  )}
                </div>
              )}
              {!!m.content && <Playback message={m} tts={tts} />}
              <Sources items={m.activity?.sources} />
            </div>
          )}
        </div>
      </article>
    );
  },
  (prev, next) =>
    prev.m === next.m &&
    prev.chat.busy === next.chat.busy &&
    prev.tts.id === next.tts.id &&
    prev.tts.mode === next.tts.mode &&
    prev.config === next.config &&
    prev.profile === next.profile,
);
export default function Chat({ history: h, chat, tts, config, profile }) {
  const scroller = useRef(),
    inner = useRef(),
    follow = useRef(true),
    [jump, set] = useState(false),
    c = h.active,
    quiet = useReducedMotion();
  useLayoutEffect(() => {
    const el = scroller.current;
    const resize = new ResizeObserver(() => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    });
    resize.observe(inner.current);
    resize.observe(el);
    el.scrollTop = el.scrollHeight;
    return () => resize.disconnect();
  }, []);
  const count = c.messages.length;
  useLayoutEffect(() => {
    follow.current = true;
    set(false);
    scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [count]);
  return (
    <div className="chatWrap">
      <div
        className="scroll"
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 94;
          set(!follow.current);
        }}
      >
        <div ref={inner} className="messages">
          {c.messages.map((m, i) =>
            m.role === "user" ? (
              <M.div transition={spring} key={m.id} className="userMsg">
                {m.content}
              </M.div>
            ) : (
              <Answer
                profile={profile}
                config={config}
                key={m.id}
                m={m}
                chat={chat}
                tts={tts}
                again={
                  c.messages[i - 1]?.role === "user"
                    ? () => {
                        tts.stop();
                        chat.send(c.messages[i - 1].content, i);
                      }
                    : null
                }
                rate={(v) =>
                  h.patch(c.id, (x) => ({
                    ...x,
                    messages: x.messages.map((y) =>
                      y.id === m.id
                        ? { ...y, feedback: y.feedback === v ? null : v }
                        : y,
                    ),
                  }))
                }
              />
            ),
          )}
        </div>
      </div>
      <AP>
        {jump && (
          <M.button
            className="jump"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={() =>
              scroller.current.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: quiet ? "instant" : "smooth",
              })
            }
          >
            <ArrowDown />
            Latest
          </M.button>
        )}
      </AP>
    </div>
  );
}
