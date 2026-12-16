import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import MessageBubble from './MessageBubble';

export default function ChatWindow({ conversationId, messages, streamingMessageId, tts, onRegenerate, onSpeak }) {
  const scroller = useRef(null);
  const stick = useRef(true);
  const [showScrollButton, setShowScrollButton] = useState(false);

  useLayoutEffect(() => {
    stick.current = true;
    setShowScrollButton(false);
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [conversationId]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, conversationId]);

  useEffect(() => {
    const el = scroller.current;
    const content = el?.querySelector('.chat-column');
    if (!el || !content || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [conversationId]);

  const onScroll = () => {
    const el = scroller.current;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    stick.current = atBottom;
    setShowScrollButton(!atBottom);
  };

  const scrollToBottom = () => {
    const el = scroller.current;
    if (!el) return;
    stick.current = true;
    setShowScrollButton(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  return (
    <>
      <div className="chat-scroll" ref={scroller} onScroll={onScroll}>
        <div className="chat-column" role="log" aria-live="off" aria-label="Conversation">
          {messages.map((m) => (
            <MessageBubble
              key={m.id} message={m}
              isStreaming={m.id === streamingMessageId}
              canRegenerate={m.id === lastAssistantId && !streamingMessageId}
              tts={tts}
              onRegenerate={onRegenerate}
              onSpeak={onSpeak}
            />
          ))}
        </div>
      </div>
      {showScrollButton && (
        <button
          type="button"
          className="scroll-to-bottom"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
          title="Scroll to latest message"
        >
          <ArrowDown size={18} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
