// components/interactive-terminal/terminal-chatbot.tsx
import { FC, useState, useRef, useEffect, KeyboardEvent } from "react";
import { useChatbot } from "components/_stores/chatbot-store";
import { m, AnimatePresence } from "framer-motion";
import { getRecentMessages, MAX_MESSAGE_LENGTH } from "lib/chat/history";
import { getMusicRequestKind } from "lib/music/radio-stations";
import type { MusicRequestKind, RadioStation } from "lib/music/radio-stations";

const QUICK_ACTIONS = [
  { label: "about", message: "Who is Aryan?" },
  { label: "projects", message: "Tell me about Aryan's projects" },
  { label: "music", message: "Spin up one of Aryan's favorite coding tunes" },
];

type TerminalChatbotProps = {
  onExit: () => void;
  onMessageSent?: (message: string) => void;
  onPlayMusic: (kind: MusicRequestKind) => RadioStation;
};

export const TerminalChatbot: FC<TerminalChatbotProps> = ({
  onExit,
  onMessageSent,
  onPlayMusic,
}) => {
  const [input, setInput] = useState("");
  const [puzzleToken, setPuzzleToken] = useState<string | null>(null);
  const messages = useChatbot((state) => state.messages);
  const isLoading = useChatbot((state) => state.isLoading);
  const addMessage = useChatbot((state) => state.addMessage);
  const setLoading = useChatbot((state) => state.setLoading);
  const clearMessages = useChatbot((state) => state.clearMessages);
  const messagesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const messagesElement = messagesRef.current;
    if (messagesElement) {
      messagesElement.scrollTop = messagesElement.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const sendMessage = async (content: string) => {
    if (!content.trim() || isLoading) return;

    if (content.trim().toLowerCase() === "exit") {
      setPuzzleToken(null);
      addMessage({ role: "user", content: "exit" });
      addMessage({ role: "assistant", content: "Woof! Goodbye! *curls up to sleep* 💤" });
      setTimeout(
        () => {
          clearMessages();
          onExit();
        },
        800
      );
      return;
    }

    addMessage({ role: "user", content: content.trim() });
    onMessageSent?.(content.trim());
    setInput("");
    // Hand the cursor back when a button did the sending, but leave touch devices
    // alone so the keyboard does not pop up.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      inputRef.current?.focus({ preventScroll: true });
    }

    const musicRequestKind = getMusicRequestKind(content);
    if (musicRequestKind) {
      const station = onPlayMusic(musicRequestKind);
      addMessage({
        role: "assistant",
        content: `*perks ears* Tuning the terminal to ${station.name}. Woof! 🎵`,
      });
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: getRecentMessages([...messages, { role: "user", content: content.trim() }]),
          ...(puzzleToken ? { puzzleToken } : {}),
        }),
      });

      const data = await response.json();
      if (Object.prototype.hasOwnProperty.call(data, "puzzleToken")) {
        setPuzzleToken(typeof data.puzzleToken === "string" ? data.puzzleToken : null);
      }
      if (data.error) {
        addMessage({ role: "assistant", content: data.error });
      } else {
        addMessage({ role: "assistant", content: data.message?.trim() || "*tilts head* ...woof?" });
      }
    } catch (error) {
      addMessage({
        role: "assistant",
        content: "*whimpers* Connection error. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    } else if (e.key === "Escape") {
      onExit();
    }
  };

  return (
    <div className="terminal-chatbot flex h-full min-h-0 flex-col overflow-hidden bg-white text-[#383a42] dark:bg-transparent dark:text-[#D4D4D4]">
      {/* Messages Area */}
      <div
        ref={messagesRef}
        className="terminal-chatbot-messages scrollbar-none min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3"
      >
        {messages.length === 0 && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="flex h-full flex-col items-center justify-center"
          >
            {/* ASCII Dog */}
            <pre className="mb-4 text-[11px] leading-tight text-[#0d7377] dark:text-[#4EC9B0]">
              {`    / \\__
   (    @\\___
   /         O
  /   (_____/
 /_____/   U`}
            </pre>
            <div className="mb-2 text-sm text-[#383a42] dark:text-[#D4D4D4]">
              Woof! I'm <span className="text-[#0d7377] dark:text-[#4EC9B0]">Byte</span>, Aryan's AI
              companion.
            </div>
            <div className="text-xs text-[#64748b] dark:text-[#6A6A6A]">
              Ask me anything or type{" "}
              <span className="text-[#0d7377] dark:text-[#4EC9B0]">'exit'</span> to return.
            </div>
          </m.div>
        )}

        <div className="space-y-3">
          <AnimatePresence>
            {messages.map((msg) => (
              <m.div
                key={msg.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="terminal-message"
              >
                {/* Prompt line */}
                <div className="flex items-start gap-1">
                  <span className="select-none text-[#0d7377] dark:text-[#4EC9B0]">
                    {msg.role === "user" ? "you" : "byte"}
                  </span>
                  <span className="select-none text-[#94a3b8] dark:text-[#6A6A6A]">›</span>
                  <span className="text-[#383a42] dark:text-[#D4D4D4]">{msg.content}</span>
                </div>
              </m.div>
            ))}
          </AnimatePresence>

          {/* Loading state */}
          {isLoading && (
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.15 }}
              className="flex items-start gap-1"
            >
              <span className="select-none text-[#0d7377] dark:text-[#4EC9B0]">byte</span>
              <span className="select-none text-[#94a3b8] dark:text-[#6A6A6A]">›</span>
              <span className="text-[#4078f2] dark:text-[#3794FF]">
                <m.span
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                >
                  *sniffing around*...
                </m.span>
              </span>
            </m.div>
          )}
        </div>
      </div>

      {/* Quick Commands */}
      <div className="border-t border-gray-200 px-3 py-2 dark:border-[#2a2a2a]">
        <div className="mb-2 text-[11px] text-[#64748b] dark:text-[#6A6A6A]">Quick commands:</div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              onClick={() => sendMessage(action.message)}
              disabled={isLoading}
              className="rounded border border-gray-300 bg-gray-50 px-2 py-1 text-[11px] text-[#475569] transition-all duration-150 hover:border-[#0d7377] hover:text-[#0d7377] disabled:opacity-40 dark:border-[#3c3c3c] dark:bg-[#2a2a2a] dark:text-[#D4D4D4] dark:hover:border-[#4EC9B0] dark:hover:text-[#4EC9B0]"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input Area */}
      <div className="border-t border-gray-200 p-3 dark:border-[#2a2a2a]">
        <div className="flex items-center gap-1">
          <span className="select-none whitespace-nowrap text-[#0d7377] dark:text-[#4EC9B0]">
            you ›
          </span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Byte something..."
            maxLength={MAX_MESSAGE_LENGTH}
            readOnly={isLoading}
            className="flex-1 bg-transparent text-[16px] text-[#383a42] placeholder-[#94a3b8] caret-[#383a42] outline-none read-only:opacity-60 dark:text-[#D4D4D4] dark:placeholder-[#6A6A6A] dark:caret-[#D4D4D4] sm:text-[13px]"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoFocus
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={isLoading || !input.trim()}
            className="text-[#64748b] transition-colors duration-150 hover:text-[#0d7377] disabled:opacity-40 dark:text-[#6A6A6A] dark:hover:text-[#4EC9B0]"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
              />
            </svg>
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-[#64748b] dark:text-[#6A6A6A]">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
            <span>Connected</span>
          </div>
          <span>
            Press{" "}
            <kbd className="rounded border border-gray-300 bg-gray-50 px-1 py-0.5 dark:border-[#3c3c3c] dark:bg-[#2a2a2a]">
              Esc
            </kbd>{" "}
            to exit
          </span>
        </div>
      </div>

      <style jsx>{`
        .terminal-chatbot {
          font-family: "Menlo", "Monaco", "Courier New", monospace;
          font-size: 16px;
          line-height: 1.6;
        }

        @media (min-width: 640px) {
          .terminal-chatbot {
            font-size: 13px;
          }
        }

        .terminal-chatbot-messages {
          -webkit-overflow-scrolling: touch;
          overscroll-behavior-y: auto;
          touch-action: pan-y;
        }

        .terminal-message {
          white-space: pre-wrap;
          word-break: break-word;
        }

        /* Scrollbar matching terminal */
        .terminal-chatbot ::-webkit-scrollbar {
          width: 8px;
        }
        .terminal-chatbot ::-webkit-scrollbar-track {
          background: #ffffff;
        }
        .terminal-chatbot ::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 4px;
        }
        .terminal-chatbot ::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }

        :global(.dark) .terminal-chatbot ::-webkit-scrollbar-track {
          background: #1e1e1e;
        }
        :global(.dark) .terminal-chatbot ::-webkit-scrollbar-thumb {
          background: #3c3c3c;
        }
        :global(.dark) .terminal-chatbot ::-webkit-scrollbar-thumb:hover {
          background: #4c4c4c;
        }
      `}</style>
    </div>
  );
};
