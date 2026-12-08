import { useEffect, useRef, useState } from "react";
import { customerIdentityTokens, resolveActiveCustomer } from "../../lib/activeCustomer";
import {
  getCachedStateValue,
  hasHydrationAttempted,
  setCachedStateValue,
  syncKeyToDatabase,
} from "../../lib/dbSync";
import { CheckCircleIcon, CloseIcon } from "../icons";
import { SendIcon } from "./DashboardIcons";

export type SecureMessage = {
  id: string;
  from: "team" | "you";
  author: string;
  time: string;
  body: string;
  customerId?: string;
  customerName?: string;
};

export const SECURE_MESSAGES_KEY = "boc-secure-messages-v1";

const DEFAULT_WELCOME_MESSAGE: SecureMessage = {
  id: "m-welcome",
  from: "team",
  author: "Banc Support Team",
  time: "Verified Inbox",
  body: "Welcome to Banc of California Secure Messaging. All account balances, external transfers, and ledger history are synced across your devices.",
};

function nameMatchesActiveCustomer(name?: string): boolean {
  const activeName = resolveActiveCustomer().name?.trim().toLowerCase();
  return Boolean(activeName && activeName !== "account holder" && name && name.trim().toLowerCase() === activeName);
}

function messageBelongsToActiveCustomer(
  message: SecureMessage,
  ownerTokens: Set<string>,
  matchByName: boolean,
): boolean {
  // Untagged legacy messages have no owner: only surface them to the author, so one
  // customer's servicing thread never appears in another inbox.
  if (!message.customerId) {
    if (!message.customerName) return true;
    return matchByName || nameMatchesActiveCustomer(message.customerName);
  }
  const messageTokens = [message.customerId.replace(/^email:/i, "")]
    .filter((token) => Boolean(token))
    .map((token) => token.trim().toLowerCase());
  if (messageTokens.some((token) => ownerTokens.has(token))) return true;
  // Sessions resolved by display name only (legacy session objects) have no strong
  // token to compare, so fall back to the name on the thread.
  return matchByName && nameMatchesActiveCustomer(message.customerName);
}

export function loadSecureMessages(options?: { all?: boolean }): SecureMessage[] {
  const cached = getCachedStateValue<SecureMessage[]>(SECURE_MESSAGES_KEY, []);
  const list = Array.isArray(cached) ? cached : [];
  if (options?.all) {
    return list;
  }
  const ownerTokens = new Set(customerIdentityTokens(resolveActiveCustomer(), { includeName: false }));
  const filtered = list.filter((m) => messageBelongsToActiveCustomer(m, ownerTokens, ownerTokens.size === 0));
  // The welcome note always opens the thread, then real messages follow it.
  return [DEFAULT_WELCOME_MESSAGE, ...filtered.filter((m) => m.id !== DEFAULT_WELCOME_MESSAGE.id)];
}

/**
 * Number of messages in the signed-in customer's own thread (the welcome note excluded), used
 * for the "Messages" badge. Reads the per-customer filter, so another customer's servicing
 * thread never inflates this count.
 */
export function countThreadMessages(): number {
  return loadSecureMessages().filter((m) => m.id !== "m-welcome").length;
}

export function MessagesDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<SecureMessage[]>(() => loadSecureMessages());
  const [draft, setDraft] = useState("");
  const [sentFlash, setSentFlash] = useState(false);
  const [awaitingReply, setAwaitingReply] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const refresh = () => setMessages(loadSecureMessages());
    window.addEventListener("boc-db-hydrated", refresh);
    window.addEventListener("boc-messages-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("boc-db-hydrated", refresh);
      window.removeEventListener("boc-messages-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [open, messages.length]);

  useEffect(() => {
    if (awaitingReply && messages.some((m) => m.from === "team" && m.id !== "m-welcome")) {
      setAwaitingReply(false);
    }
  }, [messages, awaitingReply]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const persistAllMessages = (allNext: SecureMessage[]) => {
    if (setCachedStateValue(SECURE_MESSAGES_KEY, allNext) || hasHydrationAttempted()) {
      syncKeyToDatabase(SECURE_MESSAGES_KEY, allNext);
    }
    setMessages(loadSecureMessages());
    window.dispatchEvent(new Event("boc-messages-updated"));
  };

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const active = resolveActiveCustomer();
    const stamp = new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    const userMsg: SecureMessage = {
      id: `m-${Date.now()}`,
      from: "you",
      author: active.name || "You",
      time: `Today · ${stamp}`,
      body: text,
      // Fall back to the email key when the directory has not resolved an id yet,
      // otherwise the message is untagged and filtered out of the sender's inbox.
      customerId: active.id ?? (active.email ? `email:${active.email.toLowerCase()}` : undefined),
      customerName: active.name,
    };
    const existingAll = loadSecureMessages({ all: true });
    const nextAfterUser = [...existingAll, userMsg];
    persistAllMessages(nextAfterUser);
    setDraft("");
    setSentFlash(true);
    setTimeout(() => setSentFlash(false), 2400);

    // A real person answers from the Client Servicing Inbox. Faking a "reply" here would
    // hide the fact that nobody had read the message, so the thread just shows it as sent
    // until an administrator responds.
    setAwaitingReply(true);
  };

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-[#0c1c26]/45 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="boc-drawer flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Secure messages"
      >
        <header className="flex items-center justify-between border-b border-[#eef1f4] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0b3450] font-display text-[13px] font-bold text-white">
              ST
            </span>
            <div>
              <h2 className="font-display text-[15px] font-bold text-[#12242f]">Messages</h2>
              <p className="text-[11px] text-[#7a8894]">
                Private support thread · Banc Support Team
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close messages"
            className="rounded-full p-2 text-[#5b6770] transition-colors hover:bg-[#eef2f5] hover:text-[#12242f]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.from === "you" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  m.from === "you"
                    ? "rounded-br-md bg-[#007db6] text-white"
                    : "rounded-bl-md bg-[#f0f3f6] text-[#12242f]"
                }`}
              >
                <p className={`text-[10.5px] font-bold ${m.from === "you" ? "text-white/75" : "text-[#7a8894]"}`}>
                  {m.author} · {m.time}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed">{m.body}</p>
              </div>
            </div>
          ))}
          {sentFlash && (
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#1e7b45]">
              <CheckCircleIcon className="h-3.5 w-3.5" /> Message sent to Client Services
            </p>
          )}
          {awaitingReply && (
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#7a8894]">
              A Banc of California representative will reply here. Typical response time is one business day.
            </p>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="border-t border-[#eef1f4] p-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={2}
              placeholder="Write a secure message…"
              className="max-h-32 min-h-[46px] flex-1 resize-none rounded-xl border border-[#d5dde3] bg-[#f7f9fa] px-3.5 py-2.5 text-[13px] text-[#12242f] outline-none transition-colors placeholder:text-[#8fa0aa] focus:border-[#007db6] focus:bg-white focus:ring-2 focus:ring-[#007db6]/15"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#007db6] text-white transition-all hover:bg-[#00608c] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SendIcon className="h-4.5 w-4.5" />
            </button>
          </div>
          <p className="mt-2 text-center text-[10px] text-[#8fa0aa]">Enter to send · Shift+Enter for a new line</p>
        </form>
      </aside>
    </div>
  );
}
