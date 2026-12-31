import { useState } from "react";
import { motion as M } from "motion/react";
import {
  PanelLeft,
  SquarePen,
  Pin,
  PinOff,
  Ellipsis,
  Pencil,
  Settings,
  LogOut,
  ChevronsUpDown,
  X,
} from "lucide-react";
import { Logo } from "./Common";
import {
  spring,
  InlineEdit,
  HoldConfirm,
  OriginMenu,
  ExpandSearch,
  useUI,
} from "./motion";
export default function Sidebar({
  h,
  small,
  toggle,
  newChat,
  switchTo,
  remove,
  settings,
  mobile,
  shown,
}) {
  const [search, find] = useState(""),
    [edit, set] = useState(null);
  const { name, user, signOut } = useUI();
  const chats = h.list
    .filter(
      (c) =>
        (c.messages.length || c.hasDocs || c.renamed || c.pinned) &&
        c.title.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  function item(c) {
    const active = c.id === h.id;
    return (
      <div className={"thread " + (active ? "active" : "")} key={c.id}>
        {active && <M.i layoutId="current" transition={spring} />}
        {edit === c.id ? (
          <InlineEdit
            label="Conversation title"
            value={c.title}
            cancel={() => set(null)}
            save={(title) => {
              h.patch(c.id, (v) => ({ ...v, title, renamed: true }));
              set(null);
            }}
          />
        ) : (
          <>
            <button
              className="threadName"
              aria-current={active}
              title={c.title}
              onClick={() => (active ? set(c.id) : switchTo(c.id))}
            >
              {c.pinned && (
                <M.span
                  initial={{ scale: 0.5 }}
                  animate={{ scale: 1 }}
                  transition={spring}
                >
                  <Pin />
                </M.span>
              )}
              <span className="ell">{c.title}</span>
            </button>
            <OriginMenu
              className="icon more"
              label={"Actions for " + c.title}
              side
              trigger={<Ellipsis />}
            >
              {(close) => [
                <button
                  onClick={() => {
                    close();
                    set(c.id);
                  }}
                >
                  <Pencil />
                  Rename
                </button>,
                <button
                  onClick={() => {
                    close();
                    h.patch(c.id, (v) => ({ ...v, pinned: !v.pinned }));
                  }}
                >
                  {c.pinned ? <PinOff /> : <Pin />}
                  {c.pinned ? "Unpin" : "Pin"}
                </button>,
                <HoldConfirm
                  label="Delete conversation"
                  action={() => {
                    close();
                    remove(c.id);
                  }}
                />,
              ]}
            </OriginMenu>
          </>
        )}
      </div>
    );
  }
  return (
    <M.aside
      className={small ? "mini" : ""}
      aria-label="Conversations"
      aria-modal={(mobile && shown) || undefined}
      role={mobile ? "dialog" : undefined}
      inert={mobile && !shown ? "" : undefined}
      initial={false}
      animate={{
        width: mobile ? "min(86vw,320px)" : small ? 70 : 272,
        x: mobile && !shown ? "-101%" : "0%",
      }}
      transition={{ ...spring, delay: small ? 0.09 : 0 }}
    >
      <div className="sideHead">
        {!small && <Logo />}
        <button
          aria-label={
            mobile
              ? "Close sidebar"
              : small
                ? "Expand sidebar"
                : "Collapse sidebar"
          }
          className="icon"
          onClick={toggle}
        >
          {mobile ? <X /> : <PanelLeft />}
        </button>
      </div>
      <button className="sideNew" onClick={newChat} aria-label="New chat">
        <SquarePen />
        {!small && "New chat"}
      </button>
      <M.div
        className="sideMid"
        animate={{ opacity: small ? 0 : 1 }}
        transition={{ duration: 0.11 }}
        inert={small ? "" : undefined}
      >
        <div className="row searchRow">
          <span>Conversations</span>
          <ExpandSearch
            shortcut
            label="Search chats"
            value={search}
            onChange={find}
          />
        </div>
        <div className="threads">
          {chats.filter((c) => c.pinned).map(item)}
          {chats.some((c) => c.pinned) && <hr />}
          {chats.filter((c) => !c.pinned).map(item)}
          {!chats.length && (
            <div className="emptyHistory">
              {search
                ? "No matching chats"
                : "Your conversations will appear here."}
            </div>
          )}
        </div>
      </M.div>
      <div className="profile">
        <OriginMenu
          label="Profile menu"
          className="profileTrigger"
          trigger={
            <>
              <M.span
                className="avatar"
                key={name}
                initial={{ scale: 0.94, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={spring}
              >
                {Array.from(name)[0].toUpperCase()}
              </M.span>
              {!small && (
                <>
                  <div className="grow">
                    <strong className="ell">{name}</strong>
                    <small className="ell">@{user.username}</small>
                  </div>
                  <ChevronsUpDown />
                </>
              )}
            </>
          }
        >
          {(close) => [
            <button
              onClick={() => {
                close();
                settings();
              }}
            >
              <Settings />
              Settings
            </button>,
            <button
              onClick={() => {
                close();
                signOut();
              }}
            >
              <LogOut />
              Sign out
            </button>,
          ]}
        </OriginMenu>
      </div>
    </M.aside>
  );
}
