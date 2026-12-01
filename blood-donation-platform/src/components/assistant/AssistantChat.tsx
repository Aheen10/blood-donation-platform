"use client";

import { useEffect, useRef, useState } from "react";

interface Msg {
  role: "user" | "assistant";
  text: string;
}

const SUGGESTIONS = [
  "When can I donate blood again?",
  "Which blood groups can I donate to?",
  "What should I eat before donating?",
  "আমার কাছাকাছি কোন রক্তের request আছে?",
];

export default function AssistantChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || loading) return;
    setError("");
    setInput("");
    const history = messages.slice(-10);
    setMessages((m) => [...m, { role: "user", text: msg }]);
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "The assistant could not answer right now.");
      } else {
        setMessages((m) => [...m, { role: "assistant", text: data.reply }]);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
              <path d="M12 2.5s6 6.2 6 10.7a6 6 0 1 1-12 0C6 8.7 12 2.5 12 2.5z" />
            </svg>
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">BloodConnect Assistant</p>
            <p className="text-xs text-emerald-600">Online</p>
          </div>
        </div>

        <div className="min-h-[360px] space-y-3 bg-slate-50 p-4">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Ask me about donating blood, your eligibility, or open requests. I can see your own donation data.
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-brand-200 bg-white px-3.5 py-1.5 text-xs font-medium text-brand-700 transition hover:bg-brand-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <p
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                  m.role === "user"
                    ? "rounded-br-md bg-brand-600 text-white"
                    : "rounded-bl-md border border-slate-200 bg-white text-slate-800"
                }`}
              >
                {m.text}
              </p>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <p className="rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-500">
                <span className="animate-pulse">Thinking...</span>
              </p>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          placeholder="Type your question..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
        />
        <button type="submit" disabled={loading || !input.trim()} className="btn-primary px-5 disabled:opacity-50">
          Send
        </button>
      </form>
      <p className="text-xs text-slate-400">
        This assistant gives general information, not medical advice. In an emergency call 999.
      </p>
    </div>
  );
}