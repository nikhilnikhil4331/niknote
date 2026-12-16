import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, BookOpen, Loader2, MessageCircleQuestion, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { askDocument, suggestQuestions, type DocumentAnswer } from '@/lib/study/askDocument';
import type { StudyAI } from '@/lib/study/aiStudy';

/**
 * Ask the document.
 *
 * The rest of the deck is a broadcast: it decided what mattered and put it on
 * the page. This is the other direction — the reader asks, the page answers out
 * of the same text, and every answer says which page it came from.
 *
 * Design decisions that are not cosmetic:
 *
 *   - it sits at the BOTTOM. The deck reads top to bottom, and a question is
 *     what you have after reading. Putting a chat box at the top would ask the
 *     reader to talk before they have listened.
 *   - suggested questions are real. They come from the digest's own questions
 *     and this document's key terms, so clicking one always returns an answer.
 *     A generic "Ask me anything" box gets used once and then ignored.
 *   - the failed case is stated plainly. "This document does not cover that" is
 *     a usable answer for a student; a confident paragraph assembled from the
 *     nearest words is not.
 */
export interface StudyAskProps {
  /** Full extracted text, with form feeds between pages. */
  source: string;
  title: string;
  /** Present when the digest ran; used for real suggested questions. */
  aiStudy: StudyAI | null;
  className?: string;
}

interface Turn {
  id: number;
  question: string;
  answer: DocumentAnswer | null;
  pending: boolean;
}

export function StudyAsk({ source, title, aiStudy, className }: StudyAskProps) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(
    () =>
      suggestQuestions({
        title,
        keyTerms: aiStudy?.keyTerms.map((t) => t.term),
        concepts: aiStudy?.keyPoints.map((p) => p.heading).filter(Boolean),
        questions: aiStudy?.questions,
      }),
    [aiStudy, title],
  );

  const ask = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q || busy) return;
      const id = Date.now();
      setBusy(true);
      setQuestion('');
      setTurns((prev) => [...prev, { id, question: q, answer: null, pending: true }]);
      try {
        const answer = await askDocument({ source, title, question: q });
        setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, answer, pending: false } : t)));
      } catch {
        // askDocument already falls back to the passage; reaching here means
        // something unexpected, and saying so is better than a spinner forever
        setTurns((prev) =>
          prev.map((t) =>
            t.id === id
              ? {
                  ...t,
                  pending: false,
                  answer: {
                    answer: 'That question could not be answered just now. Try wording it differently.',
                    citations: [],
                    usedModel: false,
                    note: '',
                    passages: [],
                  },
                }
              : t,
          ),
        );
      } finally {
        setBusy(false);
      }
    },
    [busy, source, title],
  );

  // A new answer should bring itself into view: the reader is at the bottom of a
  // long page and would otherwise never see that it arrived.
  useEffect(() => {
    logRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [turns.length]);

  const empty = turns.length === 0;

  return (
    <section className={cn('nn-ask', className)} aria-label="Ask about this document">
      <header className="nn-ask-head">
        <span className="nn-ask-kicker">
          <MessageCircleQuestion size={13} /> Ask the document
        </span>
        <span className="nn-ask-pages">
          <BookOpen size={12} /> answers cite a page
        </span>
      </header>

      {empty && (
        <div className="nn-ask-empty">
          <p>
            Anything you did not follow — ask it here and the answer comes out of
            this document, with the page it came from.
          </p>
          {suggestions.length > 0 && (
            <div className="nn-ask-chips">
              {suggestions.map((s) => (
                <button key={s} type="button" className="nn-ask-chip" onClick={() => ask(s)}>
                  <Sparkles size={11} /> {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!empty && (
        <div className="nn-ask-log" ref={logRef}>
          {turns.map((turn) => (
            <div key={turn.id} className="nn-ask-turn">
              <p className="nn-ask-q">{turn.question}</p>

              {turn.pending && (
                <p className="nn-ask-thinking">
                  <Loader2 size={13} className="nn-ask-spin" /> reading the pages…
                </p>
              )}

              {turn.answer && (
                <div className="nn-ask-a">
                  <p className="nn-ask-text">{turn.answer.answer}</p>

                  {turn.answer.citations.length > 0 && (
                    <ul className="nn-ask-cites">
                      {turn.answer.citations.map((c) => (
                        <li key={`${c.page}-${c.quote.slice(0, 12)}`}>
                          <span className="nn-ask-page">p{c.page}</span>
                          <span className="nn-ask-quote">“{c.quote}”</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {turn.answer.note && <p className="nn-ask-note">{turn.answer.note}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <form
        className="nn-ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <input
          ref={inputRef}
          className="nn-ask-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={empty ? 'Ask anything about this PDF…' : 'Ask a follow-up…'}
          aria-label="Your question about this document"
          disabled={busy}
        />
        <button type="submit" className="nn-ask-send" aria-label="Ask" disabled={busy || !question.trim()}>
          {busy ? <Loader2 size={15} className="nn-ask-spin" /> : <ArrowUp size={15} />}
        </button>
      </form>
    </section>
  );
}

export default StudyAsk;
