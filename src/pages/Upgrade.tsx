// ============================================================
// The upgrade page.
//
// WHAT THIS PAGE HAS TO DO
//
// Three questions, in this order, because a reader decides in about four
// seconds whether to keep reading:
//
//   1. What do I get that I do not have now?
//   2. What does it cost, and what happens after?
//   3. What is free, so I know this is not a hostage situation?
//
// The previous version answered them in a different order, buried the free
// tier inside an eight-tile grid where it read as marketing, and dressed the
// whole thing in the app's generic slate/purple theme — so a pricing page
// looked like every other SaaS pricing page.
//
// WHAT CHANGED
//
//   · The page is drawn from the logo. Warm paper, 2px ink outlines, hard
//     offset shadows, the coral disc, the blue wave. Colours and geometry come
//     from brand/brand.tokens.css; nothing here invents a hue.
//   · The free tier is stated plainly and first. A page that hides what is
//     free is a page that gets closed.
//   · The video quota is shown as three film frames, because that is the
//     limit people actually hit, and "3 videos, then Premium" is a shape,
//     not a sentence they have to hold in their head.
//   · Every claim is checkable. Anything the code does not enforce is not on
//     this page — see the TRUTH CHECK block below, which is why half the
//     earlier feature list is gone.
//
// COPY RULES (brand/brand.voice.md)
//
// Short, human, no exclamation marks in product chrome, no hype. "Unlock your
// limitless potential" is on the banned list and the old hero said almost
// exactly that. The replacement says what the product does.
// ============================================================

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, CreditCard, GraduationCap, Lock, ShieldCheck, Sparkles,
  Star, Video, Zap,
} from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { usePremium } from '@/hooks/usePremium';
import { trackPricingViewed } from '@/utils/analytics';
import { trackPremiumUpgradeClick } from '@/lib/tracking';
import { BrandMark } from '@/components/brand/BrandMark';

type PlanCode = 'weekly' | 'monthly';

interface Plan {
  code: PlanCode;
  label: string;
  price: number;
  days: number;
  perDay: string;
  badge?: string;
  save?: string;
  icon: typeof Zap;
  note: string;
}

const PLANS: Plan[] = [
  {
    code: 'weekly',
    label: 'Student Pro',
    price: 49,
    days: 7,
    perDay: '₹7 / day',
    icon: Zap,
    note: 'Try it through one exam week.',
  },
  {
    code: 'monthly',
    label: 'Premium',
    price: 99,
    days: 30,
    perDay: '₹3.30 / day',
    badge: 'Best value',
    save: 'Save ₹111 vs weekly',
    icon: Star,
    note: 'The whole month, for less than a coffee a week.',
  },
];

// TRUTH CHECK (2026-12-06). This grid was wrong in both directions once, so
// here is exactly what the code enforces, read from the editor:
//
//   premium  — PenPalette passes `premiumLocked={!premium.isPremium}` to the AI
//              writing assistant and gates its Dictate button the same way.
//              ControlPanel receives `premiumLocked` and overlays a lock on the
//              AI Style Matcher and Handwriting Import panels.
//   free     — handwriting styles, AI notes, AI solver, flashcards, PDF tools
//              and exports have no `isPremium` check in the editor.
//
// The study video is the one limit that is stated as a number rather than a
// lock, because it is a quota: three per account, then Premium. It is
// enforced in the editor's study panel, not here, so the copy says "3 free"
// and does not promise unlimited anything.
//
// A feature that is not in this list is not sold on this page. Adding one back
// requires finding the `isPremium` (or quota) check that backs it.
const FREE_FEATURES = [
  { name: '16+ handwriting styles', desc: 'Every hand, in the editor.' },
  { name: 'AI note generator', desc: 'Start from a topic or a chapter.' },
  { name: 'AI solver', desc: 'Work through a problem, step by step.' },
  { name: 'Flashcards', desc: 'Make them from anything you wrote.' },
  { name: 'PDF tools & exports', desc: 'Merge, split, export to PDF.' },
];

const PREMIUM_FEATURES = [
  { name: 'AI writing assistant', desc: 'Rewrite, shorten, change the tone.' },
  { name: 'Voice dictation', desc: 'Speak a sentence; get a clean note.' },
  { name: 'AI style matcher', desc: 'Learn the hand from your own writing.' },
  { name: 'Handwriting import', desc: 'A photo of paper notes, as text.' },
];

const QUOTA_ROWS = [
  { name: 'Study videos from a PDF', free: '3 per account', premium: 'Unlimited' },
  { name: 'AI writing assistant', free: 'Not included', premium: 'Unlimited' },
  { name: 'Voice dictation', free: 'Not included', premium: 'Unlimited' },
  { name: 'AI style matcher', free: 'Not included', premium: 'Unlimited' },
  { name: 'Handwriting import', free: 'Not included', premium: 'Unlimited' },
  { name: 'Handwriting styles, notes, solver, flashcards, PDF tools', free: 'Free forever', premium: 'Free forever' },
];

const Upgrade = () => {
  useDocumentTitle({
    title: 'Premium — NikNote | ₹49 for 7 days or ₹99 for 30 days',
    description:
      'AI writing assistant, voice dictation, style matching and handwriting import. ₹49 for 7 days or ₹99 for 30 days, one-time, no auto-renewal.',
  });

  const navigate = useNavigate();
  const { isPremium } = usePremium();
  const [selected, setSelected] = useState<PlanCode>('monthly');

  const activePlan = useMemo(() => PLANS.find((p) => p.code === selected)!, [selected]);

  useEffect(() => {
    trackPricingViewed(selected);
  }, [selected]);

  const goToCheckout = (location: 'upgrade_cta' | 'upgrade_sticky' | 'upgrade_plan') => {
    trackPremiumUpgradeClick({
      planName: activePlan.label,
      buttonLocation: location,
      conversionSource: 'upgrade_page',
      pageType: 'pricing',
    });
    navigate(`/payment?plan=${activePlan.code}`);
  };

  // ---------------------------------------------------------------- header --
  const header = (
    <header className="nn-up-header">
      <div className="nn-up-header-inner">
        <button
          type="button"
          className="nn-up-back"
          onClick={() => navigate('/home')}
          aria-label="Go back"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="nn-up-brand">
          <BrandMark size={30} />
          <span className="nn-up-brand-text">
            <strong>Premium</strong>
            <span>NikNote</span>
          </span>
        </div>
      </div>
    </header>
  );

  // ------------------------------------------------------------- already in --
  if (isPremium) {
    return (
      <div className="nn-up">
        {header}
        <main className="nn-up-wrap">
          <section className="nn-up-active">
            <span className="nn-up-active-badge" aria-hidden="true">
              <BrandMark size={40} />
            </span>
            <h1>Premium is on.</h1>
            <p>
              Everything below is already yours: the writing assistant, dictation,
              style matching, handwriting import, and as many study videos as your
              PDFs can feed it.
            </p>
            <button type="button" className="nn-up-button" onClick={() => navigate('/editor/new')}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Open the editor
            </button>
          </section>
        </main>
      </div>
    );
  }

  // ------------------------------------------------------------------ page --
  return (
    <div className="nn-up">
      {header}

      <main className="nn-up-wrap">
        {/* ------------------------------------------------------------ hero */}
        <section className="nn-up-hero">
          <div>
            <span className="nn-up-eyebrow">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Free is free. This is the rest.
            </span>
            <h1>Make room for more ideas.</h1>
            <p className="nn-up-hero-lead">
              The AI that writes with you, listens while you talk, learns your own
              handwriting, and reads the notes you already took on paper.
            </p>
          </div>
          <span className="nn-up-hero-mark" aria-hidden="true">
            <BrandMark size={62} />
          </span>
        </section>

        {/* ---------------------------------------------------------- plans */}
        <section aria-labelledby="nn-up-plans-head">
          <div className="nn-up-section-head">
            <h2 id="nn-up-plans-head">Pick your window</h2>
            <span>One payment. Nothing renews.</span>
          </div>

          <div className="nn-up-plans" role="group" aria-label="Choose a plan">
            {PLANS.map((plan) => {
              const Icon = plan.icon;
              const active = selected === plan.code;
              return (
                <button
                  key={plan.code}
                  type="button"
                  className="nn-up-plan"
                  aria-pressed={active}
                  onClick={() => {
                    setSelected(plan.code);
                    trackPremiumUpgradeClick({
                      planName: plan.label,
                      buttonLocation: 'upgrade_plan',
                      conversionSource: 'upgrade_page',
                      pageType: 'pricing',
                    });
                  }}
                >
                  {plan.badge && <span className="nn-up-badge">{plan.badge}</span>}
                  <span className="nn-up-plan-head">
                    <span className="nn-up-plan-icon" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="nn-up-plan-name">{plan.label}</span>
                  </span>
                  <span className="nn-up-plan-price">
                    ₹{plan.price}
                    <small>/ {plan.days} days</small>
                  </span>
                  {plan.save ? (
                    <span className="nn-up-save">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      {plan.save}
                    </span>
                  ) : (
                    <span className="nn-up-save" style={{ background: 'var(--up-blue-soft)', color: 'var(--up-text-blue)' }}>
                      {plan.perDay}
                    </span>
                  )}
                  <span className="nn-up-plan-note">{plan.note}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* --------------------------------------------------------- quota */}
        <section className="nn-up-quota" aria-labelledby="nn-up-quota-head">
          <div className="nn-up-quota-head">
            <Video className="h-4 w-4" aria-hidden="true" style={{ color: 'var(--up-text-blue)' }} />
            <h2 id="nn-up-quota-head">PDF to study video</h2>
            <span className="nn-up-quota-pill">3 free</span>
          </div>
          <p className="nn-up-quota-lead">
            Drop in a chapter. NikNote reads it, writes a script, and narrates a
            walkthrough with diagrams. Your first three are on the house.
          </p>

          <div className="nn-up-frames" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="nn-up-frame">
                <Check className="h-4 w-4" />
              </span>
            ))}
            <span className="nn-up-frame is-locked">
              <Lock className="h-4 w-4" />
            </span>
            <span className="nn-up-frames-note">
              Three videos are free. After that, <strong>Premium makes it unlimited</strong>.
            </span>
          </div>

          <div className="nn-up-quota-rows">
            {QUOTA_ROWS.map((row) => (
              <div key={row.name} className="nn-up-quota-row">
                <span className="nn-up-quota-row-name">{row.name}</span>
                <span className="nn-up-quota-row-free">{row.free}</span>
                <span className="nn-up-quota-row-prem">{row.premium}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------ features */}
        <section aria-labelledby="nn-up-free-head">
          <div className="nn-up-section-head">
            <h2 id="nn-up-free-head">Free for everyone, forever</h2>
            <span>No account required to try</span>
          </div>
          <div className="nn-up-features">
            {FREE_FEATURES.map((f) => (
              <div key={f.name} className="nn-up-feature">
                <span className="nn-up-feature-icon" aria-hidden="true">
                  <span
                    style={{
                      width: 12, height: 12, display: 'block',
                      background: 'currentColor',
                      clipPath: 'polygon(50% 0%,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0% 50%,39% 39%)',
                    }}
                  />
                </span>
                <span className="nn-up-feature-body">
                  <span className="nn-up-feature-name">{f.name}</span>
                  <span className="nn-up-feature-desc">{f.desc}</span>
                  <span className="nn-up-tag free">
                    <Star className="h-2.5 w-2.5" aria-hidden="true" />
                    Free
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="nn-up-premium-head">
          <div className="nn-up-section-head">
            <h2 id="nn-up-premium-head">What Premium adds</h2>
            <span>Everything free, plus four</span>
          </div>
          <div className="nn-up-features">
            {PREMIUM_FEATURES.map((f) => (
              <div key={f.name} className="nn-up-feature is-premium">
                <span className="nn-up-feature-icon" aria-hidden="true">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="nn-up-feature-body">
                  <span className="nn-up-feature-name">{f.name}</span>
                  <span className="nn-up-feature-desc">{f.desc}</span>
                  <span className="nn-up-tag premium">
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    Premium
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------------------------------------------------- cta */}
        <section className="nn-up-cta" aria-label="Checkout">
          <div className="nn-up-cta-row">
            <span>
              {activePlan.label} · {activePlan.days} days
            </span>
            <strong>₹{activePlan.price}</strong>
          </div>
          <button
            type="button"
            className="nn-up-button"
            onClick={() => goToCheckout('upgrade_cta')}
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            Continue with {activePlan.label}
          </button>
          <div className="nn-up-fine">
            <span>
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Secured by Razorpay
            </span>
            <span>
              <Lock className="h-3 w-3" aria-hidden="true" />
              No auto-renewal
            </span>
            <span>UPI, cards, netbanking</span>
          </div>
        </section>

        {/* ---------------------------------------------------- for schools */}
        <section className="nn-up-edu">
          <span className="nn-up-edu-icon" aria-hidden="true">
            <GraduationCap className="h-5 w-5" />
          </span>
          <div>
            <h3>Teaching a class?</h3>
            <p>Seats for schools and coaching centres, billed per term.</p>
          </div>
          <a href="/schools">Teacher plans</a>
        </section>
      </main>

      {/* ------------------------------------------------------- sticky cta */}
      <div className="nn-up-sticky">
        <div className="nn-up-sticky-inner">
          <span className="nn-up-sticky-price">
            <strong>₹{activePlan.price}</strong>
            <span>{activePlan.days} days · {activePlan.label}</span>
          </span>
          <button
            type="button"
            className="nn-up-button"
            onClick={() => goToCheckout('upgrade_sticky')}
          >
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};

export default Upgrade;
