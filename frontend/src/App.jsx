import { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence as AP, motion as M } from "motion/react";
import { Menu, SquarePen, Settings as Gear } from "lucide-react";
import { get, read, write, warning, demo } from "./services/api";
import { session, logout } from "./services/authService";
import { DEFAULT_SETTINGS, STORAGE_KEYS as K } from "./utils/constants";
import { useChatHistory, blank } from "./hooks/useChatHistory";
import { useChat } from "./hooks/useChat";
import { useKnowledgeBase } from "./hooks/useKnowledgeBase";
import { useTextToSpeech } from "./hooks/useTextToSpeech";
import {
  ToastStack,
  UI,
  MagneticButton,
  InlineEdit,
} from "./components/motion";
import Auth from "./components/Auth";
import Sidebar from "./components/Sidebar";
import Composer from "./components/Composer";
import Chat from "./components/Chat";
import { Settings, useServices } from "./components/Settings";
import Library from "./components/Library";
import { Modal, Health, Logo } from "./components/Common";
export default function App() {
  const [user, login] = useState(session),
    [fresh, setFresh] = useState(false),
    [online, set] = useState(null),
    [items, toasts] = useState([]),
    ctrl = useRef();
  const dismiss = (id) => toasts((a) => a.filter((t) => t.id !== id));
  const notify = useCallback(
    (text, ok = false, id = text, sticky = false, action) => {
      toasts((a) => [
        ...a.filter((t) => t.id !== id),
        { id, text, ok, sticky, action },
      ]);
      if (!sticky) setTimeout(() => dismiss(id), ok ? 3000 : 6500);
    },
    [],
  );
  const retry = useCallback(async () => {
    ctrl.current?.abort();
    const c = (ctrl.current = new AbortController()),
      t = setTimeout(() => c.abort("timeout"), 6500);
    try {
      const r = await get("/health", { auth: false, signal: c.signal });
      if (r.status !== "ok") throw Error();
      if (ctrl.current === c) {
        set(true);
        dismiss("offline");
      }
    } catch {
      if (ctrl.current === c) {
        set(false);
        notify(
          "Aether is offline. Check the backend connection.",
          false,
          "offline",
          true,
          retry,
        );
      }
    } finally {
      clearTimeout(t);
    }
  }, []);
  useEffect(() => {
    function storage() {
      notify(
        "Browser storage unavailable or full. Changes may not persist.",
        false,
        "storage",
      );
    }
    function changed(e) {
      if (
        e.key === (demo ? "demo." : "") + "aether.auth.token" ||
        e.key === null
      ) {
        setFresh(false);
        login(session());
      }
    }
    function expire() {
      login(null);
      notify("Session expired. Sign in again.");
    }
    window.addEventListener("storage", changed);
    window.addEventListener("aether:storage", storage);
    window.addEventListener("aether:unauthorized", expire);
    if (warning()) storage();
    retry();
    const id = setInterval(retry, 30000);
    return () => {
      ctrl.current?.abort();
      clearInterval(id);
      window.removeEventListener("storage", changed);
      window.removeEventListener("aether:storage", storage);
      window.removeEventListener("aether:unauthorized", expire);
    };
  }, []);
  const base = { online, notify, retry, user };
  return (
    <UI.Provider value={base}>
      {user ? (
        <Workspace
          key={user.id}
          base={base}
          fresh={fresh}
          exit={() => login(null)}
        />
      ) : (
        <Auth
          enter={(u) => {
            setFresh(true);
            login(u);
          }}
        />
      )}
      <ToastStack items={items} dismiss={dismiss} />
    </UI.Provider>
  );
}
function Workspace({ base, fresh, exit }) {
  const { user, notify } = base,
    key = K.profile + ":" + user.id;
  const [name, display] = useState(() =>
    String(read(key, "") || user.username).slice(0, 40),
  );
  const [settings, save] = useState(() => {
    let v = { ...DEFAULT_SETTINGS, ...read(K.settings, {}), theme: "dark" };
    if (v.voice?.endsWith("Neural")) v.voice = "Kore";
    return v;
  });
  const [prefs, show] = useState(false),
    [ask, confirm] = useState(null),
    [edit, setEdit] = useState(false);
  const [mobile, resize] = useState(
      () => matchMedia("(max-width:760px)").matches,
    ),
    [shown, drawer] = useState(false),
    [small, collapse] = useState(false);
  const h = useChatHistory(user.id, settings.saveLocally, fresh),
    c = h.active,
    empty = !c.messages.length;
  const tts = useTextToSpeech(settings, notify),
    chat = useChat(h, name, (m) => settings.autoRead && tts.play(m));
  const kb = useKnowledgeBase(c, h.patch, notify),
    services = useServices();
  function change(p) {
    let v = { ...settings, ...p };
    save(v);
    write(K.settings, v);
  }
  function rename(v) {
    display(v);
    write(key, v);
  }
  function leave() {
    chat.stop();
    tts.stop();
    setEdit(false);
    drawer(false);
    kb.set(false);
  }
  function signOut(reset = false) {
    function done() {
      leave();
      h.persist();
      if (reset) write(key, null);
      logout();
      exit();
    }
    if (reset) done();
    else confirm({ label: "Sign out", action: done });
  }
  function switchTo(id) {
    leave();
    h.update((d) => ({ ...d, id }));
  }
  function newChat() {
    leave();
    const next = blank();
    h.update((d) => ({
      id: next.id,
      list: [
        next,
        ...d.list.filter(
          (x) => x.messages.length || x.pinned || x.renamed || x.hasDocs,
        ),
      ],
    }));
  }
  function remove(id) {
    if (h.ref.current.id === id) leave();
    h.update((d) => {
      let list = d.list.filter((x) => x.id !== id);
      if (!list.length) list = [blank()];
      return { list, id: id === d.id ? list[0].id : d.id };
    });
    if (!settings.saveLocally) {
      const k = K.conversations + ":" + user.id;
      write(
        k,
        read(k, []).filter((x) => x.id !== id),
      );
    }
    notify("Conversation deleted.", true);
  }
  function openSettings() {
    drawer(false);
    show(true);
    if (!services.list && !services.loading) services.check();
  }
  useEffect(() => {
    const q = matchMedia("(max-width:760px)");
    function changed() {
      resize(q.matches);
      drawer(false);
    }
    function key(e) {
      if (e.defaultPrevented || document.querySelector(".modal")) return;
      if (e.key === "Escape" && !document.querySelector(".popup"))
        drawer(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        collapse(false);
        if (q.matches) drawer(true);
        setTimeout(() => {
          document.querySelector("aside .search button")?.click();
        }, 80);
      }
      if (
        q.matches &&
        e.key === "Tab" &&
        document.querySelector("aside[aria-modal]") &&
        !document.querySelector(".popup")
      ) {
        const els = [
          ...document.querySelectorAll(
            "aside button:not(:disabled),aside input",
          ),
        ];
        if (e.target === els[e.shiftKey ? 0 : els.length - 1]) {
          e.preventDefault();
          els[e.shiftKey ? els.length - 1 : 0].focus();
        }
      }
    }
    q.addEventListener("change", changed);
    window.addEventListener("keydown", key);
    return () => {
      q.removeEventListener("change", changed);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (mobile && shown) document.querySelector("aside button")?.focus();
  }, [mobile, shown]);
  return (
    <UI.Provider
      value={{ ...base, settings, change, confirm, signOut, name, rename }}
    >
      <div
        className="workspace"
        inert={prefs || ask || kb.open ? "" : undefined}
      >
        <AP>
          {mobile && shown && (
            <M.div
              className="scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => drawer(false)}
            />
          )}
        </AP>
        <Sidebar
          h={h}
          small={!mobile && small}
          shown={shown}
          mobile={mobile}
          toggle={() => (mobile ? drawer(!shown) : collapse(!small))}
          switchTo={switchTo}
          newChat={newChat}
          remove={remove}
          settings={openSettings}
        />
        <main className="main" inert={mobile && shown ? "" : undefined}>
          <header className="chatHead">
            {mobile && (
              <button
                className="icon"
                aria-label="Open sidebar"
                onClick={() => drawer(true)}
              >
                <Menu />
              </button>
            )}
            {empty ? (
              mobile ? (
                <Logo />
              ) : (
                <Health />
              )
            ) : edit ? (
              <InlineEdit
                value={c.title}
                label="Conversation title"
                save={(title) => {
                  h.patch(c.id, (x) => ({ ...x, title, renamed: true }));
                  setEdit(false);
                }}
                cancel={() => setEdit(false)}
              />
            ) : (
              <button
                title="Rename conversation"
                className="chatTitle"
                onClick={() => setEdit(true)}
              >
                <span className="ell">{c.title}</span>
              </button>
            )}
            <span className="grow" />
            {!empty && !mobile && <Health />}
            <MagneticButton
              className="icon"
              aria-label="New conversation"
              title="New conversation"
              active={!mobile}
              onClick={newChat}
            >
              <SquarePen />
            </MagneticButton>
            <button
              title="Settings"
              aria-label="Settings"
              className="icon"
              onClick={openSettings}
            >
              <Gear />
            </button>
          </header>
          <div className="session" key={c.id}>
            {!empty && (
              <Chat
                profile={name}
                config={settings}
                history={h}
                chat={chat}
                tts={tts}
              />
            )}
            <Composer
              key="composer"
              kb={kb}
              chat={chat}
              empty={empty}
              hasDocs={c.hasDocs}
            />
            <footer>
              {demo
                ? "Local demo · Simulated activity and replies"
                : "Aether AI can make mistakes. Check important information."}
            </footer>
          </div>
        </main>
      </div>
      <AP>
        {prefs && (
          <Settings
            services={services}
            close={() => show(false)}
            clear={() => {
              leave();
              h.clear();
              notify("Local history cleared.", true);
            }}
          />
        )}
      </AP>
      <AP>{kb.open && <Library kb={kb} />}</AP>
      <AP>
        {ask && (
          <Modal
            title={ask.label + "?"}
            close={() => confirm(null)}
            className="confirm"
          >
            <p>
              {ask.label === "Sign out"
                ? "Your session on this device will end."
                : ask.label.includes("Reset")
                  ? "Your local display name and session will be cleared."
                  : "This action cannot be undone."}
            </p>
            <div className="buttons">
              <button className="secondary" onClick={() => confirm(null)}>
                Cancel
              </button>
              <button
                className={ask.label === "Sign out" ? "primary" : "destructive"}
                onClick={() => {
                  confirm(null);
                  ask.action();
                }}
              >
                {ask.label}
              </button>
            </div>
          </Modal>
        )}
      </AP>
    </UI.Provider>
  );
}
