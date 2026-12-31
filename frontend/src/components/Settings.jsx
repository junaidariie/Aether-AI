import { useState, useEffect, useRef } from "react";
import { motion as M, useSpring, useReducedMotion } from "motion/react";
import {
  Check,
  Pencil,
  Github,
  Instagram,
  LogOut,
  RotateCcw,
  RefreshCw,
} from "lucide-react";
import {
  ToggleSquash,
  HoldConfirm,
  InlineEdit,
  SegmentedPill,
  ExpandSearch,
  SkeletonCard,
  useUI,
  spring,
} from "./motion";
import { Modal, Health } from "./Common";
import { voices, languages } from "../services/speechService";
import { demo } from "../services/api";
const tabs = ["General", "Voice", "Data", "System"];
const defaults =
  "en hi ur pa bn gu mr ne ta te ml kn as sa sd si fr de es it pt nl ru uk pl ro cs el sv da fi no tr ar fa he ja ko zh th vi id ms tl sw af am ha yo so".split(
    " ",
  );
export function useServices() {
  const [data, set] = useState({}),
    ctrl = useRef();
  function check() {
    ctrl.current?.abort();
    const { signal } = (ctrl.current = new AbortController());
    set({ loading: true });
    Promise.allSettled([voices(signal), languages(signal)]).then(([v, l]) => {
      if (signal.aborted) return;
      let codes =
        l.value?.supported_languages ||
        l.value?.languages ||
        l.value?.SupportedLanguages ||
        [];
      if (!Array.isArray(codes)) codes = Object.keys(codes);
      codes = codes
        .map((x) => x?.code || x)
        .filter((k) => typeof k === "string" && /^[a-z]{2,3}$/.test(k));
      set({
        list: v.value || [],
        tts: v.status === "fulfilled",
        stt: l.status === "fulfilled",
        codes: codes.length ? codes : defaults,
      });
    });
  }
  useEffect(() => () => ctrl.current?.abort(), []);
  return { ...data, check };
}
function Volume({ value, set }) {
  const quiet = useReducedMotion(),
    tilt = useSpring(0, spring),
    [drag, on] = useState(false),
    last = useRef(),
    timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  function stop() {
    on(false);
    tilt.set(0);
  }
  return (
    <div className="row">
      Volume
      <input
        aria-label="Volume"
        type="range"
        min="0"
        max="1"
        step=".01"
        value={value}
        onPointerDown={(e) => {
          last.current = e.clientX;
          on(true);
        }}
        onPointerMove={(e) => {
          if (drag && !quiet) {
            tilt.set(
              Math.min(
                12,
                Math.max(-12, (e.clientX - last.current) * 0.05 * 60),
              ),
            );
            last.current = e.clientX;
            clearTimeout(timer.current);
            timer.current = setTimeout(() => tilt.set(0), 120);
          }
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onChange={(e) => set(+e.target.value)}
      />
      <M.output
        style={{ rotate: tilt }}
        animate={{ scale: drag && !quiet ? 1.1 : 1 }}
      >
        {Math.round(value * 100)}%
      </M.output>
    </div>
  );
}
const lang = new Intl.DisplayNames(["en"], { type: "language" });
export function Settings({ close, services: s, clear }) {
  const { settings: v, change, user, name, rename, signOut, retry } = useUI();
  const [tab, set] = useState(0),
    [editing, edit] = useState(false),
    [filter, find] = useState("");
  function toggle(key, label, hint) {
    return (
      <div className="row">
        <div>
          {label}
          {hint && <small>{hint}</small>}
        </div>
        <ToggleSquash
          value={v[key]}
          onChange={(b) => change({ [key]: b })}
          label={label}
        />
      </div>
    );
  }
  const list = (s.list || []).filter((x) =>
    x.Voice?.toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <Modal title="Settings" close={close} className="settings">
      <SegmentedPill
        options={tabs}
        value={tabs[tab]}
        label="Settings"
        onChange={(o) => {
          let i = tabs.indexOf(o);
          set(i);
        }}
      />
      {[
        <>
          <div className="row identity">
            <span className="avatar">{Array.from(name)[0].toUpperCase()}</span>
            {editing ? (
              <InlineEdit
                label="Display name"
                value={name}
                max={40}
                cancel={() => edit(false)}
                save={(n) => {
                  rename(n);
                  edit(false);
                }}
              />
            ) : (
              <div className="grow">
                <button title="Edit display name" onClick={() => edit(true)}>
                  <span className="ell">{name}</span>
                  <Pencil />
                </button>
                <small className="ell">@{user.username}</small>
              </div>
            )}
          </div>
          <div className="settingBlock">
            Theme
            <SegmentedPill
              label="Theme"
              value="Dark"
              options={["Dark", "Light", "System"]}
              locked
            />
            <small>This version uses dark mode only.</small>
          </div>
          {toggle(
            "enterToSend",
            "Enter to send",
            v.enterToSend
              ? "Use Shift + Enter for a new line."
              : "Use Ctrl or ⌘ + Enter to send.",
          )}
          <button className="row" onClick={() => signOut()}>
            <LogOut />
            Sign out
          </button>
        </>,
        <>
          <label className="row">
            Dictation language
            <select
              value={v.sttLanguage}
              onChange={(e) => change({ sttLanguage: e.target.value })}
            >
              <option value="auto">Auto-detect</option>
              {(s.codes || defaults).map((c) => (
                <option value={c} key={c}>
                  {lang.of(c) || c}
                </option>
              ))}
            </select>
          </label>
          <label className="row">
            Read aloud in
            <select
              value={v.ttsLanguage}
              onChange={(e) => change({ ttsLanguage: e.target.value })}
            >
              <option value="en">English</option>
              <option value="ar">Arabic</option>
            </select>
          </label>
          <div className="row searchRow">
            <span>Voice · {v.voice}</span>
            <ExpandSearch
              label="Search voices"
              value={filter}
              onChange={find}
            />
          </div>
          <div className="voiceList">
            {s.loading ? (
              [0, 1, 2].map((i) => (
                <SkeletonCard className="voice" key={i} loading />
              ))
            ) : list.length ? (
              list.map((o, i) => (
                <SkeletonCard className="voice" index={i} key={o.Voice}>
                  <button
                    aria-pressed={v.voice === o.Voice}
                    onClick={() => change({ voice: o.Voice })}
                  >
                    {o.Voice}{" "}
                    <small>
                      {o.Gender} {o.Language}
                    </small>
                    {o.Voice === v.voice && <Check />}
                  </button>
                </SkeletonCard>
              ))
            ) : s.tts ? (
              "No matching voices."
            ) : (
              <button onClick={s.check}>Voices unavailable · Retry</button>
            )}
          </div>
          <div className="settingBlock">
            Playback speed
            <SegmentedPill
              label="Playback speed"
              options={["0.75×", "1×", "1.25×", "1.5×", "2×"]}
              value={v.speed + "×"}
              onChange={(o) => change({ speed: parseFloat(o) })}
            />
          </div>
          <Volume value={v.volume} set={(volume) => change({ volume })} />
          {toggle("autoRead", "Auto-read answers")}
        </>,
        <>
          {toggle(
            "saveLocally",
            "Save conversations locally",
            "Applies to this browser. Existing saved chats stay until cleared.",
          )}
          {toggle(
            "confirmDelete",
            "Confirm before deleting",
            "Hold to delete or click to review first.",
          )}
          <div className="settingBlock">
            <HoldConfirm label="Clear all history" action={clear} />
            <small>
              Removes chats from this browser. Server documents and memory are
              unaffected.
            </small>
          </div>
          <div className="settingBlock">
            <HoldConfirm
              label="Reset profile and sign out"
              action={() => signOut(true)}
            >
              <RotateCcw />
              Reset profile and sign out
            </HoldConfirm>
            <small>
              Clears your display name and local session. Keeps saved chats.
            </small>
          </div>
        </>,
        <>
          {demo && <p>Preview with simulated services and sample replies.</p>}
          <div className="row">
            Backend <Health />
          </div>
          {["stt", "tts"].map((k) => (
            <div key={k} className="row">
              {k === "tts" ? "Read-aloud voices" : "Dictation languages"}
              <small>
                {s.loading ? "Checking…" : s[k] ? "Available" : "Unavailable"}
              </small>
            </div>
          ))}
          <button
            className="secondary"
            onClick={() => {
              s.check();
              retry();
            }}
          >
            <RefreshCw />
            Check services
          </button>
          <div className="row contacts">
            <a
              href="https://github.com/junaidariie"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Github />
              GitHub
            </a>
            <a
              href="https://www.instagram.com/junaidariie/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Instagram />
              Instagram
            </a>
          </div>
        </>,
      ].map((children, i) => (
        <M.div
          key={i}
          className="tabPage"
          role="tabpanel"
          aria-label={tabs[i]}
          aria-hidden={i !== tab}
          inert={i !== tab ? "" : undefined}
          initial={false}
          animate={{
            opacity: i === tab ? 1 : 0,
            x: i === tab ? 0 : i < tab ? -14 : 14,
          }}
          transition={{ duration: 0.16 }}
        >
          {children}
        </M.div>
      ))}
    </Modal>
  );
}
