'use client';
import { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import { MessageCircle, ArrowUp, X, RotateCcw, ArrowUpRight } from 'lucide-react';
import { identify, answer, residentAnswer, type Context } from '../lib/shamim';
import './shamim.css';
type Turn = { question: string; reply: ReturnType<typeof answer>; model?: string };
export default function Shamim({
  org,
  property,
  context,
}: {
  org: string;
  property: string;
  context: Context;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState('');
  const suggestions = [
    'Which leases expire in 90 days?',
    'Who is overdue?',
    'Which units are vacant?',
    ...(['owner', 'admin', 'editor'].includes(context.role)
      ? ['Which agreements are unsigned?']
      : []),
    ...(context.role === 'caretaker' ? ['Any open repairs?'] : ['Show expenses']),
  ];
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
    if (!pending && dialog.current?.open) input.current?.focus();
  }, [turns, pending]);
  async function ask(text: string) {
    const question = text.trim();
    if (!question || pending) return;
    setPending(question);
    setQuestion('');
    const resident = residentAnswer(question, context);
    let topic = identify(question);
    let model = '';
    if (!resident && topic === 'unknown') {
      try {
        const res = await fetch('/api/shamim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-organization-id': org },
          body: JSON.stringify({ question }),
        });
        if (res.status === 401 || res.status === 403) {
          location.reload();
          return;
        }
        if (res.ok) {
          const result = await res.json();
          topic = result.topic;
          model = result.model || '';
        }
      } catch {
        /* Built-in answers remain available offline. */
      }
    }
    const reply = resident ?? answer(topic, context, question);
    setTurns((old) => [...old.slice(-19), { question, reply, model }]);
    setPending('');
  }
  return (
    <>
      <button
        className="shamim-launch"
        aria-label="Ask Shamim"
        onClick={() => {
          dialog.current?.showModal();
          input.current?.focus();
        }}
      >
        <MessageCircle size={19} />
        <span>Ask Shamim</span>
      </button>
      <dialog
        className="shamim"
        aria-label="Ask Shamim"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="shamim-inner">
          <div className="shamim-head">
            <span>S</span>
            <div>
              <strong>Shamim</strong>
              <small>
                {property} · {context.period}
              </small>
            </div>
            <button
              aria-label="Clear conversation"
              title="Clear conversation"
              disabled={!!pending}
              onClick={() => {
                setTurns([]);
                setQuestion('');
              }}
            >
              <RotateCcw size={16} />
            </button>
            <button aria-label="Close Shamim" onClick={() => dialog.current?.close()}>
              <X size={20} />
            </button>
          </div>
          <div className="shamim-log" ref={log} role="log" aria-live="polite">
            <div className="shamim-reply">
              Hi, I’m Shamim. I can check records for {property} and show you where to find them.
              What would you like to know?
            </div>
            {!turns.length && !pending && (
              <div className="shamim-choices">
                {suggestions.map((q) => (
                  <button key={q} onClick={() => ask(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i}>
                <div className="shamim-query">{t.question}</div>
                <div className="shamim-reply">
                  {t.reply.text}
                  {t.reply.href && (
                    <Link href={t.reply.href} onClick={() => dialog.current?.close()}>
                      {t.reply.label}
                      <ArrowUpRight size={14} />
                    </Link>
                  )}
                  {t.model && <small>Interpreted by {t.model} locally</small>}
                </div>
              </div>
            ))}
            {pending && (
              <>
                <div className="shamim-query">{pending}</div>
                <small>Checking your question…</small>
              </>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
          >
            <input
              type="text"
              placeholder="Ask about this property…"
              aria-label="Question for Shamim"
              maxLength={320}
              ref={input}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button aria-label="Send question" disabled={!question.trim() || !!pending}>
              <ArrowUp size={18} />
            </button>
          </form>
          <small className="shamim-note">
            Read-only · Answers use your current workspace view.
          </small>
        </div>
      </dialog>
    </>
  );
}
