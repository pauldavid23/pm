"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import clsx from "clsx";
import { sendChat, type ChatMessage } from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

// Shown as the one unread message; not part of the history sent to the AI
const GREETING = "Hi, how may I help you?";

// Set in localStorage once the chat has been opened; cleared on sign in
export const CHAT_READ_KEY = "chat-read";

const SUGGESTIONS = [
  "What is in progress right now?",
  "Add a card for user interviews",
  "What should I work on next?",
];

type ChatWidgetProps = {
  onBoardUpdate: (board: BoardData) => void;
};

export const ChatWidget = ({ onBoardUpdate }: ChatWidgetProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isUnread, setIsUnread] = useState(() => !localStorage.getItem(CHAT_READ_KEY));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  // Characters of the latest reply shown so far; null when it is fully shown
  const [typedLength, setTypedLength] = useState<number | null>(null);
  const replyLength = messages.at(-1)?.content.length ?? 0;
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typedLength === null) {
      return;
    }
    // Longer replies type faster, so none takes more than a few seconds
    const step = Math.max(2, Math.ceil(replyLength / 150));
    const timer = setTimeout(
      () => setTypedLength(typedLength < replyLength ? typedLength + step : null),
      20
    );
    return () => clearTimeout(timer);
  }, [typedLength, replyLength]);

  useEffect(() => {
    const list = listRef.current;
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, isSending, isOpen, typedLength]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || isSending) {
      return;
    }
    const history = messages;
    setMessages([...history, { role: "user", content: message }]);
    setInput("");
    setError("");
    setTypedLength(null);
    setIsSending(true);
    try {
      const reply = await sendChat(message, history);
      setMessages((prev) => [...prev, { role: "assistant", content: reply.message }]);
      setTypedLength(1);
      if (reply.board) {
        onBoardUpdate(reply.board);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send(input);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setIsUnread(false);
          localStorage.setItem(CHAT_READ_KEY, "true");
        }}
        aria-label={isUnread ? "AI Assistant, 1 unread message" : "AI Assistant"}
        className="fixed bottom-6 right-6 z-30 flex items-center gap-2 rounded-full bg-[var(--secondary-purple)] px-5 py-3 text-xs font-semibold uppercase tracking-wide text-white shadow-[var(--shadow)] transition hover:brightness-110"
      >
        <span className="chat-blink h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
        AI Assistant
        {isUnread && (
          <span
            data-testid="chat-unread"
            className="absolute -right-1 -top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-red-600 text-xs font-bold text-white"
          >
            1
          </span>
        )}
      </button>
    );
  }

  return (
    <aside
      aria-label="AI assistant"
      className="fixed bottom-6 right-6 z-30 flex h-[min(520px,75vh)] w-[380px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-3xl border border-[var(--stroke)] bg-white shadow-[0_24px_60px_rgba(3,33,71,0.25)]"
    >
      <header className="flex items-start justify-between gap-4 border-b border-[var(--stroke)] px-5 py-4">
        <div>
          <div className="h-1 w-10 rounded-full bg-[var(--accent-yellow)]" />
          <h2 className="mt-2 font-display text-lg font-semibold text-[var(--navy-dark)]">
            AI Assistant
          </h2>
          <p className="mt-1 text-xs text-[var(--gray-text)]">
            Ask about your board or tell me what to change.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="rounded-full border border-[var(--stroke)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--gray-text)] transition hover:text-[var(--navy-dark)]"
        >
          Hide
        </button>
      </header>

      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-busy={typedLength !== null}
        className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4"
      >
        <div className="max-w-[85%] self-start rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm leading-6 text-[var(--navy-dark)]">
          {GREETING}
        </div>
        {messages.map((message, index) => (
          <div
            key={index}
            data-testid={`chat-${message.role}`}
            className={clsx(
              "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6",
              message.role === "user"
                ? "self-end bg-[var(--primary-blue)] text-white"
                : "self-start bg-[var(--surface)] text-[var(--navy-dark)]"
            )}
          >
            {typedLength !== null && index === messages.length - 1
              ? message.content.slice(0, typedLength)
              : message.content}
          </div>
        ))}
        {isSending && (
          <div
            role="status"
            aria-label="Thinking"
            className="flex gap-1.5 self-start rounded-2xl bg-[var(--surface)] px-4 py-4"
          >
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="chat-dot h-2 w-2 rounded-full bg-[var(--gray-text)]"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </div>
        )}
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        {!isSending && typedLength === null && (
          <div className="flex flex-wrap gap-2">
            <p className="w-full text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
              Try asking
            </p>
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                className="rounded-full border border-[var(--stroke)] px-3 py-1.5 text-left text-xs text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)]"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-[var(--stroke)] px-5 py-4">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="Message"
          placeholder="Message the assistant..."
          rows={2}
          className="w-full resize-none rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)]"
        />
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-[var(--gray-text)]">Enter to send, Shift+Enter for a new line</span>
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            className="rounded-full bg-[var(--secondary-purple)] px-5 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </form>
    </aside>
  );
};
