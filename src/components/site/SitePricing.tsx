// ============================================================
// NikNote — pricing on the public homepage
//
// Facts are copied from the checkout, not written for the page:
//   pages/Payment.tsx  → weekly ₹49 / 7 days, monthly ₹99 / 30 days
//   src/config/features → the four tools that are actually gated
// Free features are the ones that were never locked. No countdown, no
// invented discount, no annual tier that is not purchasable.
// ============================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { CheckMark } from './art';

interface Plan {
  code: 'free' | 'weekly' | 'monthly';
  name: string;
  price: string;
  period: string;
  tagline: string;
  features: string[];
  cta: string;
  to: string;
  featured?: boolean;
}

export const PLANS: Plan[] = [
  {
    code: 'free',
    name: 'Free',
    price: '₹0',
    period: 'forever',
    tagline: 'Everything the handwriting editor can do.',
    features: [
      'All 16+ handwriting styles',
      'Ruled, graph, dotted and legal paper',
      '12 ink colours',
      'AI teacher, notes and flashcards',
      'PDF export and PDF tools',
      'Works in the browser and offline as an installed app',
    ],
    cta: 'Start writing',
    to: '/editor/new',
  },
  {
    code: 'weekly',
    name: 'Student Pro',
    price: '₹49',
    period: 'for 7 days',
    tagline: 'The four tools that need a pass.',
    features: [
      'AI writing assistant — rewrite and summarise',
      'Voice dictation',
      'AI style matcher from your handwriting',
      'Handwriting import from a photo',
      'One payment, no automatic renewal',
    ],
    cta: 'Try 7 days',
    to: '/payment?plan=weekly',
  },
  {
    code: 'monthly',
    name: 'Premium',
    price: '₹99',
    period: 'for 30 days',
    tagline: 'The same pass, about half the daily rate.',
    features: [
      'Everything in Student Pro',
      '30 days of access',
      'About half the weekly daily rate',
      'One payment, no automatic renewal',
    ],
    cta: 'Get 30 days',
    to: '/payment?plan=monthly',
    featured: true,
  },
];

export const SitePricing: React.FC<{ onStart: () => void }> = ({ onStart }) => (
  <section id="pricing" className="nks-section" aria-labelledby="nks-pricing-heading" style={{ scrollMarginTop: 80 }}>
    <div className="nks-container">
      <div style={{ maxWidth: 640, marginBottom: 28 }}>
        <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />Pricing</p>
        <h2 id="nks-pricing-heading" className="nks-h2" style={{ marginTop: 10 }}>
          Start free. <span className="nks-marker" data-reveal="in">Pay once if you need more.</span>
        </h2>
        <p className="nks-lead" style={{ marginTop: 12 }}>
          The editor, all styles, export and the study tools are free. Student Pro and
          Premium are one-time passes for four tools, paid through Razorpay.
        </p>
      </div>

      <div className="nks-price-grid">
        {PLANS.map((plan) => (
          <article
            key={plan.code}
            className="nks-price-card nks-reveal"
            data-featured={plan.featured ? 'true' : 'false'}
            aria-labelledby={`nks-plan-${plan.code}`}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h3 className="nks-h3" id={`nks-plan-${plan.code}`}>{plan.name}</h3>
                {plan.featured && <span className="nks-tag nks-tag--blue">Best daily value</span>}
              </div>
              <p className="nks-small" style={{ marginTop: 4 }}>{plan.tagline}</p>
            </div>

            <div className="nks-price-head">
              <span className="nks-price-amount">{plan.price}</span>
              <span className="nks-price-period">{plan.period}</span>
            </div>

            <ul className="nks-price-list">
              {plan.features.map((feature) => (
                <li key={feature}>
                  <CheckMark />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="nks-price-foot">
              {plan.code === 'free' ? (
                <button type="button" className="nks-btn nks-btn--ghost" style={{ width: '100%' }} onClick={onStart}>
                  {plan.cta}
                </button>
              ) : (
                <Link to={plan.to} className={`nks-btn ${plan.featured ? 'nks-btn--primary' : 'nks-btn--ghost'}`} style={{ width: '100%' }}>
                  {plan.cta}
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>

      <p className="nks-small" style={{ marginTop: 16, maxWidth: '70ch' }}>
        Access ends after the chosen period; nothing renews automatically. Payments run
        through Razorpay over UPI, cards or wallets, and refund requests are reviewed
        under the <Link to="/refunds" className="nks-underline">refund policy</Link>.
      </p>
    </div>
  </section>
);
