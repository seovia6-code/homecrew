"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send, X } from "lucide-react";
import { getJobChatAction, sendJobMessageAction } from "@/actions/marketplace/job-chat";
import { containsContactDetails, contactDetailsBlockedMessage } from "@/lib/chat-contact-guard";
import { cn } from "@/lib/utils";

type Msg = {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  senderName: string;
};

type Props = {
  jobId: string;
  traderId: string;
  currentUserId: string;
  otherPartyName: string;
  /** Text on the opener button, e.g. "Message customer". */
  label?: string;
  defaultOpen?: boolean;
  /** Smaller button for list rows. */
  compact?: boolean;
  /** Always-open, taller thread for the Messages page. */
  embedded?: boolean;
};

function merge(current: Msg[], incoming: Msg[]): Msg[] {
  const real = new Map<string, Msg>();
  for (const m of [...current, ...incoming]) if (!m.id.startsWith("temp-")) real.set(m.id, m);
  const temps = current.filter(
    (t) =>
      t.id.startsWith("temp-") &&
      ![...real.values()].some(
        (r) =>
          r.senderId === t.senderId &&
          r.body === t.body &&
          Math.abs(+new Date(r.createdAt) - +new Date(t.createdAt)) < 60_000
      )
  );
  return [...real.values(), ...temps].sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)
  );
}

export function JobChat({
  jobId,
  traderId,
  currentUserId,
  otherPartyName,
  label = "Message",
  defaultOpen = false,
  compact = false,
  embedded = false,
}: Props) {
  const [open, setOpen] = useState(defaultOpen || embedded);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function pull() {
      if (document.hidden) return;
      try {
        const res = await getJobChatAction(jobId, traderId);
        if (cancelled) return;
        if (res.success) setMessages((prev) => merge(prev, res.messages));
        setLoaded(true);
      } catch {
        // A missed poll must not clear what is already on screen.
      }
    }

    void pull();
    const timer = setInterval(pull, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, jobId, traderId]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  useEffect(() => {
    if (defaultOpen && !embedded) {
      rootRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [defaultOpen, embedded]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    if (containsContactDetails(body)) {
      setError(contactDetailsBlockedMessage());
      return;
    }

    setError(null);
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        body,
        createdAt: new Date().toISOString(),
        senderId: currentUserId,
        senderName: "You",
      },
    ]);
    setText("");
    setSending(true);
    try {
      const res = await sendJobMessageAction(jobId, traderId, body);
      if (!res.success) {
        setError(res.message ?? "Failed to send.");
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setText((cur) => cur || body);
      } else {
        setMessages((prev) =>
          merge(
            prev.filter((m) => m.id !== tempId),
            [res.message]
          )
        );
      }
    } catch {
      setError("Failed to send. Please try again.");
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText((cur) => cur || body);
    } finally {
      setSending(false);
    }
  }

  return (
    <div ref={rootRef}>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 font-bold text-orange-700 transition-colors hover:bg-orange-100",
            compact ? "h-8 px-2.5 text-xs" : "h-10 px-4 text-sm"
          )}
        >
          <MessageCircle className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
          {label}
        </button>
      )}

      {open && (
        <div
          className={cn(
            "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm",
            !embedded && "mt-3"
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{otherPartyName}</p>
              <p className="text-[11px] text-slate-400">
                Keep chat on HomeCreww · no mobile or email sharing
              </p>
            </div>
            {!embedded && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div
            ref={listRef}
            className={cn(
              "space-y-2 overflow-y-auto px-4 py-3",
              embedded ? "h-[60vh] min-h-64" : "max-h-72 min-h-32"
            )}
          >
            {!loaded ? (
              <div className="flex h-24 items-center justify-center text-slate-300">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No messages yet. Ask a question about the job before quoting.
              </p>
            ) : (
              messages.map((m) => {
                const mine = m.senderId === currentUserId;
                return (
                  <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
                        mine
                          ? "rounded-br-md bg-orange-500 text-white"
                          : "rounded-bl-md bg-slate-100 text-slate-800"
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p
                        className={cn(
                          "mt-0.5 text-[10px]",
                          mine ? "text-orange-100" : "text-slate-400"
                        )}
                      >
                        {new Date(m.createdAt).toLocaleString("en-GB", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {error && (
            <p className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-600">
              {error}
            </p>
          )}

          <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-100 p-3">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message ${otherPartyName}…`}
              maxLength={2000}
              className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-500/20"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-orange-500 px-4 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
