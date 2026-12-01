// ============================================================
// NikNote — FAQ
//
// Seven questions a first-time visitor actually asks, answered from the
// product: handwriting stock, export, devices, accounts, AI, plans and
// privacy. Disclosure list, keyboard native, one open at a time.
// ============================================================

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FAQ_ENTRIES } from '@/content/faq';

export interface FaqItem { id: string; question: string; answer: React.ReactNode }

export const FAQ_ITEMS: FaqItem[] = FAQ_ENTRIES.map((entry) => {
  // The answer is rendered from the same plain string the FAQPage JSON-LD
  // uses. If the copy changes it changes in one place — structured data that
  // drifts from visible content is a policy violation, not a stale detail.
  let answer: React.ReactNode = entry.answer;
  if (entry.link) {
    const [before, after] = entry.answer.split(entry.link.label);
    answer = (
      <>
        {before}
        <Link to={entry.link.to} className="nks-underline">
          {entry.link.label}
        </Link>
        {after}
      </>
    );
  }
  return { id: entry.id, question: entry.question, answer };
});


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
