import { Menu, MessageSquarePlus } from 'lucide-react';

export default function ChatHeader({ onOpenSidebar, onNewChat }) {
  return (
    <header className="chat-header">
      <div className="chat-header-left">
        <button className="icon-btn header-sidebar-toggle" onClick={onOpenSidebar} aria-label="Toggle sidebar"><Menu size={22} /></button>
      </div>
      <button className="header-new-chat" onClick={onNewChat} aria-label="New chat">
        <MessageSquarePlus size={17} aria-hidden="true" />
        <span>New chat</span>
      </button>
    </header>
  );
}
