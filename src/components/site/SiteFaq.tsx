// ============================================================
// NikNote — FAQ
//
// Seven questions a first-time visitor actually asks, answered from the
// product: handwriting stock, export, devices, accounts, AI, plans and
// privacy. Disclosure list, keyboard native, one open at a time.
// ============================================================

import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export interface FaqItem { id: string; question: string; answer: React.ReactNode }

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'styles',
    question: 'How many handwriting styles and papers are there?',
    answer: (
      <>
        Sixteen handwriting families ship in the editor, from Caveat and Kalam to formal
        cursive. Pages can be plain, ruled, wide-ruled, college-ruled, graph, dotted,
        legal, kraft, blueprint and several notebook formats, with twelve ink colours.
        The <Link to="/playground" className="nks-underline">style playground</Link> lets
        you compare them without signing in.
      </>
    ),
  },
  {
    id: 'export',
    question: 'What can I export, and at what quality?',
    answer: (
      <>
        Notes export as print-ready PDFs or as PNG/JPEG images. On a desktop browser the
        render runs at roughly 300 DPI; phones use a lighter scale so the export stays
        quick. Export happens in the browser — the page is not uploaded to a server to
        become a PDF.
      </>
    ),
  },
  {
    id: 'devices',
    question: 'Which devices does NikNote work on?',
    answer: (
      <>
        Any modern phone or desktop browser (Chrome, Edge, Safari, Firefox). NikNote can
        be installed as a Progressive Web App and is available as an Android app. Core
        editing, the handwriting preview and the client-side PDF tools keep working
        offline once loaded; cloud AI needs a connection.
      </>
    ),
  },
  {
    id: 'account',
    question: 'Do I need an account?',
    answer: (
      <>
        No. Opening the editor creates a private guest workspace straight away, and the
        notes stay tied to that device until you choose to sign in. There is no paywall in
        front of the editor or the exports.
      </>
    ),
  },
  {
    id: 'ai',
    question: 'What do the AI features actually do?',
    answer: (
      <>
        NikAI answers study questions in Hindi, English or Hinglish and returns
        structured notes, quizzes and flashcards. The AI writing assistant, voice
        dictation, the handwriting style matcher and handwriting import are the four
        tools that need a Student Pro or Premium pass.
      </>
    ),
  },
  {
    id: 'plans',
    question: 'How do the paid passes work?',
    answer: (
      <>
        Student Pro is ₹49 for 7 days and Premium is ₹99 for 30 days. Both are one-time
        payments through Razorpay in INR — there is no automatic renewal and no
        subscription to cancel. When the period ends, whichever tools you unlocked lock
        again and everything free continues to work.
      </>
    ),
  },
  {
    id: 'privacy',
    question: 'Where do my notes live?',
    answer: (
      <>
        Guest notes are stored on your device and mirrored to your own workspace when you
        sign in. Cloud AI requests are sent to NikNote&apos;s own API routes; provider keys
        never reach the browser. The details are in the{' '}
        <Link to="/privacy" className="nks-underline">privacy policy</Link>.
      </>
    ),
  },
];

export const SiteFaq: React.FC = () => {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section id="faq" className="nks-section" aria-labelledby="nks-faq-heading" style={{ scrollMarginTop: 80 }}>
      <div className="nks-container">
        <div className="nks-faq-layout" style={{ display: 'grid', gap: 28 }}>
          <div>
            <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />Questions</p>
            <h2 id="nks-faq-heading" className="nks-h2" style={{ marginTop: 10 }}>
              Straight <span className="nks-marker" data-reveal="in">answers</span>.
            </h2>
            <p className="nks-lead" style={{ marginTop: 12 }}>
              No fine print games: what the product does today is what this page says it
              does.
            </p>
          </div>

          <div className="nks-faq">
            {FAQ_ITEMS.map((item) => {
              const open = openId === item.id;
              return (
                <div className="nks-faq-item" key={item.id}>
                  <h3 style={{ margin: 0 }}>
                    <button
                      type="button"
                      className="nks-faq-trigger"
                      aria-expanded={open}
                      aria-controls={`nks-faq-panel-${item.id}`}
                      id={`nks-faq-trigger-${item.id}`}
                      onClick={() => setOpenId(open ? null : item.id)}
                    >
                      <span className="nks-faq-q">{item.question}</span>
                      <svg className="nks-faq-icon" width="16" height="16" viewBox="0 0 20 20" aria-hidden focusable={false}>
                        <path d="M10 4 V16 M4 10 H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </button>
                  </h3>
                  <div
                    className="nks-faq-panel"
                    id={`nks-faq-panel-${item.id}`}
                    role="region"
                    aria-labelledby={`nks-faq-trigger-${item.id}`}
                    hidden={!open}
                  >
                    <p>{item.answer}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
