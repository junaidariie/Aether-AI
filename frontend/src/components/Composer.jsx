import { useState, useRef, useLayoutEffect } from "react";
import { motion as M } from "motion/react";
import {
  Mic,
  Plus,
  ArrowUp,
  Square,
  X,
  Check,
  LoaderCircle,
} from "lucide-react";
import { Time } from "./Common";
import { useSpeechToText } from "../hooks/useSpeechToText";
import { Drop } from "./Library";
import { useUI, Swap, Ticker, spring } from "./motion";
import orbit from "../orbit.webp";
export default function Composer({ empty, kb, chat, hasDocs }) {
  const { online, settings, name, notify } = useUI(),
    [text, set] = useState(""),
    input = useRef(),
    started = useRef(0);
  const mic = useSpeechToText(
    settings.sttLanguage,
    (t) => {
      set((v) => (v ? v + " " + t : t));
      input.current?.focus();
    },
    notify,
  );
  const recording = mic.state === "recording",
    voice = mic.state !== "idle";
  const disabled =
    online === false || !text.trim() || text.length > 20000 || voice;
  const hour = new Date().getHours();
  useLayoutEffect(() => {
    const el = input.current;
    const resize = () => {
      el.style.height = "auto";
      el.style.height =
        Math.min(
          el.scrollHeight,
          Math.max(72, Math.min(164, window.innerHeight * 0.24)),
        ) + "px";
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el.parentElement);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [text, voice]);
  function submit() {
    if (!chat.busy && !disabled) {
      chat.send(text);
      set("");
      input.current?.focus();
    }
  }
  return (
    <div className={"composerArea " + (empty ? "welcome" : "dock")}>
      {empty && (
        <M.div
          className="greeting"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32 }}
        >
          <img src={orbit} alt="" />
          <h1>
            Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"},{" "}
            <span>{name}</span>
          </h1>
          <p>What can I help you with today?</p>
        </M.div>
      )}
      <M.div
        layout="position"
        layoutId="composer"
        transition={spring}
        className="composerPosition"
      >
        <Drop
          className={
            "composer" +
            (voice ? " voicing" : "") +
            (text.length > 18000 ? " counting" : "")
          }
          kb={kb}
        >
          <M.button
            type="button"
            aria-label="Open knowledge base"
            title={
              kb.busy
                ? "Indexing PDFs…"
                : hasDocs
                  ? "Manage attached PDFs"
                  : "Add PDFs"
            }
            className={"attach " + (hasDocs ? "blue" : "")}
            onClick={() => kb.set(true)}
            whileTap={{ scale: 0.92 }}
            transition={spring}
          >
            <Swap value={kb.busy}>
              {kb.busy ? <LoaderCircle className="spin" /> : <Plus />}
            </Swap>
            {hasDocs && !kb.busy && (
              <M.i
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={spring}
              />
            )}
          </M.button>
          <textarea
            rows="1"
            className={text ? "" : "blank"}
            aria-label="Message Aether"
            ref={input}
            placeholder="Ask Aether anything…"
            value={text}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (
                !e.nativeEvent.isComposing &&
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.altKey &&
                (settings.enterToSend || e.ctrlKey || e.metaKey)
              ) {
                e.preventDefault();
                submit();
              }
            }}
          />
          {text.length > 18000 && (
            <small className={"count " + (text.length > 20000 ? "error" : "")}>
              <Ticker value={text.length} />
            </small>
          )}
          <M.div layout="position" className="mic" transition={spring}>
            {!voice ? (
              <M.button
                key={mic.error}
                animate={{ x: mic.error ? [0, -4, 4, -3, 0] : 0 }}
                className="icon"
                title="Dictate"
                aria-label="Dictate"
                disabled={online === false}
                onClick={() => {
                  started.current = Date.now();
                  mic.start();
                }}
              >
                <Mic />
              </M.button>
            ) : (
              <M.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                className="record"
              >
                <button
                  aria-label="Cancel recording"
                  className="icon"
                  onClick={mic.cancel}
                >
                  <X />
                </button>
                {recording ? (
                  <>
                    <span ref={mic.bars} className="wave">
                      {Array.from({ length: 13 }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                    <Time start={started.current} />
                    <button
                      className="icon"
                      aria-label="Transcribe"
                      onClick={mic.stop}
                    >
                      <Check />
                    </button>
                  </>
                ) : (
                  <span className="shimmer">
                    {mic.state === "requesting"
                      ? "Allow mic…"
                      : "Transcribing…"}
                  </span>
                )}
              </M.div>
            )}
          </M.div>
          <M.button
            layoutId="send"
            transition={spring}
            className="send"
            aria-label={chat.busy ? "Stop response" : "Send message"}
            disabled={!chat.busy && disabled}
            animate={{ scale: !chat.busy && disabled ? 0.93 : 1 }}
            onClick={chat.busy ? chat.stop : submit}
          >
            <Swap value={chat.busy}>
              {chat.busy ? <Square fill="currentColor" /> : <ArrowUp />}
            </Swap>
          </M.button>
        </Drop>
      </M.div>
    </div>
  );
}
