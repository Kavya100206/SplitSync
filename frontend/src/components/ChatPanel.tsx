import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSocket } from '../hooks/useSocket';
import * as messagesApi from '../api/messages';
import { extractApiError } from '../api/client';
import { Avatar } from './layout/Avatar';
import { InboxIcon } from './ui/Icons';
import type { Message } from '../types';

type Props = {
  expenseId: string;
  currentUserId: string;
};

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatDay(d: Date) {
  const now = new Date();
  if (sameDay(d, now)) return 'Today';
  const yesterday = new Date(now.getTime() - 86400000);
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatPanel({ expenseId, currentUserId }: Props) {
  const { socket, connected } = useSocket();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoaded(false);
    messagesApi
      .getMessages(expenseId)
      .then((m) => {
        if (!cancelled) setMessages(m);
      })
      .catch((err) => {
        if (!cancelled) setError(extractApiError(err));
      })
      .finally(() => {
        if (!cancelled) setHistoryLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [expenseId]);

  useEffect(() => {
    if (!socket || !connected) return;
    socket.emit('expense:join', { expenseId });

    const onMessage = (msg: Message) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };
    const onError = (err: { message: string }) => setError(err.message);

    socket.on('message:new', onMessage);
    socket.on('error', onError);

    return () => {
      socket.emit('expense:leave', { expenseId });
      socket.off('message:new', onMessage);
      socket.off('error', onError);
    };
  }, [socket, connected, expenseId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const content = input.trim();
    if (!content || !socket) return;
    setError(null);
    socket.emit('message:send', { expenseId, content });
    setInput('');
  }

  const days = useMemo(() => {
    const byDay: Array<{ key: string; label: string; messages: Message[] }> = [];
    for (const m of messages) {
      const d = new Date(m.createdAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const last = byDay[byDay.length - 1];
      if (last && last.key === key) last.messages.push(m);
      else byDay.push({ key, label: formatDay(d), messages: [m] });
    }
    return byDay;
  }, [messages]);

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center justify-between px-4 h-14 border-b border-stone-100 shrink-0 bg-white">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 tracking-tight">Chat</h3>
          <p className="text-[11px] text-stone-500 mt-0.5">Visible to group members</p>
        </div>
        <span
          className={`flex items-center gap-1.5 text-[11px] font-medium ${
            connected ? 'text-emerald-700' : 'text-stone-400'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              connected ? 'bg-emerald-500 ring-2 ring-emerald-100' : 'bg-stone-300'
            }`}
          />
          {connected ? 'Live' : 'Connecting'}
        </span>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 bg-stone-50/60">
        {!historyLoaded && (
          <p className="text-sm text-stone-400 text-center py-4">Loading messages…</p>
        )}
        {historyLoaded && messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 flex items-center justify-center text-emerald-600 mb-3">
              <InboxIcon size={22} />
            </div>
            <p className="text-sm font-semibold text-stone-800">No messages yet</p>
            <p className="text-xs text-stone-500 mt-1 max-w-[220px]">
              Start the conversation about this expense.
            </p>
          </div>
        )}

        {days.map((day) => (
          <div key={day.key} className="mb-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="flex-1 h-px bg-stone-200" />
              <span className="text-[10px] font-semibold text-stone-400 uppercase tracking-wider px-2">
                {day.label}
              </span>
              <div className="flex-1 h-px bg-stone-200" />
            </div>
            <ul className="space-y-1">
              {day.messages.map((m, idx) => {
                const isSelf = m.userId === currentUserId;
                const prev = day.messages[idx - 1];
                const next = day.messages[idx + 1];
                const isFirstInRun = !prev || prev.userId !== m.userId;
                const isLastInRun = !next || next.userId !== m.userId;
                return (
                  <li key={m.id} className={`flex gap-2 ${isSelf ? 'flex-row-reverse' : ''} ${isFirstInRun ? 'mt-3' : ''}`}>
                    <div className="w-7 shrink-0">
                      {!isSelf && isFirstInRun && <Avatar name={m.userName} size="sm" />}
                    </div>
                    <div className={`flex flex-col max-w-[78%] ${isSelf ? 'items-end' : 'items-start'}`}>
                      {isFirstInRun && (
                        <div className={`flex items-baseline gap-2 mb-0.5 px-1 ${isSelf ? 'flex-row-reverse' : ''}`}>
                          <span className="text-xs font-semibold text-stone-700">
                            {isSelf ? 'You' : m.userName}
                          </span>
                          <span className="text-[10px] text-stone-400">{formatTime(m.createdAt)}</span>
                        </div>
                      )}
                      <div
                        className={`px-3.5 py-2 text-sm leading-snug whitespace-pre-wrap break-words ${
                          isSelf
                            ? `bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 rounded-2xl ${isFirstInRun ? 'rounded-tr-md' : 'rounded-tr-md'} ${isLastInRun ? 'rounded-br-2xl' : 'rounded-br-md'}`
                            : `bg-white ring-1 ring-stone-200 text-stone-800 rounded-2xl ${isFirstInRun ? 'rounded-tl-md' : 'rounded-tl-md'} ${isLastInRun ? 'rounded-bl-2xl' : 'rounded-bl-md'}`
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {error && <div className="mx-4 mb-2 text-xs text-rose-600">{error}</div>}

      <form onSubmit={onSubmit} className="border-t border-stone-100 p-3 flex gap-2 shrink-0 bg-white">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={connected ? 'Send a message…' : 'Connecting…'}
          disabled={!connected}
          maxLength={2000}
          className="flex-1 h-10 rounded-full bg-stone-100 px-4 text-sm placeholder:text-stone-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 transition-all disabled:bg-stone-50"
        />
        <button
          type="submit"
          disabled={!connected || !input.trim()}
          className="h-10 px-4 rounded-full bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 shadow-sm shadow-emerald-600/20"
        >
          Send
        </button>
      </form>
    </div>
  );
}
