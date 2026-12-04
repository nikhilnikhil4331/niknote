// ============================================================
// /features — the whole product on one page.
//
// This page exists because the site could describe one feature well
// (text-to-handwriting) and the other forty badly or not at all. Somebody
// searching "PDF to video with narration", "compress PDF under 2 MB" or
// "habit tracker for students" had no page to land on: the routes worked, but
// no public page named them, so search engines had nothing to match and
// nothing to rank.
//
// It is built from `src/content/features.ts` rather than from prose, so the
// list cannot drift from what actually ships. The same catalogue feeds
// structured data and the crawlable prerendered body, which means adding a
// feature in one place makes it findable in three.
//
// What the page does NOT do: invent. Every feature here opens a real route
// with real behaviour behind it. Where a capability is limited (illustrative
// handwriting styles, AI output that needs checking, on-device processing with
// its size limits) the copy says so, because a page that overclaims earns a
// bounce and a bad reputation with the people who matter — readers.
// ============================================================

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  Layers,
  ListChecks,
  PenLine,
  Search,
  Sparkles,
  Timer,
  Wallet,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import { FEATURE_GROUPS } from '@/content/features';
import { cn } from '@/lib/utils';
import './features.css';

/** One icon per group, chosen for the noun not the verb. */
const GROUP_ICON: Record<string, LucideIcon> = {
  handwriting: PenLine,
  notes: BookOpen,
  pdf: FileText,
  study: Sparkles,
  organise: ListChecks,
  tools: Layers,
};

/** The four things people come for, stated plainly above the fold. */
const HEADLINE_CAPABILITIES = [
  { icon: PenLine, title: 'Type it, get handwriting', body: 'Real pen strokes on real paper, exported as PDF.' },
  { icon: FileText, title: 'PDF work without uploads', body: 'Edit, merge, convert, compress — on your device.' },
  { icon: Sparkles, title: 'A chapter, as a video', body: 'Narrated walkthroughs with diagrams, made from your PDF.' },
  { icon: ListChecks, title: 'Notes that get used', body: 'Tasks, focus sessions and habits beside the page.' },
];

export default function FeaturesPage() {
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FEATURE_GROUPS;
    // Search matches the feature name, its summary and its keywords: a person
    // looking for "PDF to video" should find it by typing either.
    return FEATURE_GROUPS.map((group) => ({
      ...group,
      features: group.features.filter((f) =>
        `${f.name} ${f.summary} ${f.keywords.join(' ')} ${group.name}`.toLowerCase().includes(q),
      ),
    })).filter((g) => g.features.length > 0);
  }, [query]);

  const total = FEATURE_GROUPS.reduce((n, g) => n + g.features.length, 0);
  const shown = groups.reduce((n, g) => n + g.features.length, 0);

  return (
    <div className="nn-features">
      <header className="nn-features-head">
        <Link to="/" className="nn-features-back">
          ← NikNote
        </Link>
        <p className="nn-features-eyebrow">Everything in one workspace</p>
        <h1 className="nn-features-title">
          {total} tools for writing, PDFs and study — <span>all in the browser</span>
        </h1>
        <p className="nn-features-lede">
          NikNote turns typed text into handwriting, works on PDFs without uploading them, builds a
          narrated video from a chapter, and keeps notes, tasks, focus sessions and habits in the same
          place. Nothing here is a demo: every item opens a working tool.
        </p>

        <div className="nn-features-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools — try “video”, “PDF”, “flashcards”"
            aria-label="Search NikNote features"
          />
          {query && (
            <span className="nn-features-count" aria-live="polite">
              {shown} of {total}
            </span>
          )}
        </div>

        <ul className="nn-features-capabilities">
          {HEADLINE_CAPABILITIES.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Icon size={18} aria-hidden="true" />
              <div>
                <strong>{title}</strong>
                <span>{body}</span>
              </div>
            </li>
          ))}
        </ul>
      </header>

      <main className="nn-features-main">
        {groups.map((group) => {
          const Icon = GROUP_ICON[group.id] ?? Layers;
          return (
            <section key={group.id} id={group.id} className="nn-features-group">
              <div className="nn-features-group-head">
                <Icon size={20} aria-hidden="true" />
                <div>
                  <h2>{group.name}</h2>
                  <p>{group.blurb}</p>
                </div>
              </div>

              <ul className="nn-features-list">
                {group.features.map((feature) => (
                  <li key={feature.id} id={feature.id} className="nn-feature">
                    <div className="nn-feature-text">
                      <h3>
                        <Link to={feature.href}>{feature.name}</Link>
                      </h3>
                      <p>{feature.summary}</p>
                      <ul className="nn-feature-keywords" aria-label={`Search terms for ${feature.name}`}>
                        {feature.keywords.slice(0, 3).map((k) => (
                          <li key={k}>{k}</li>
                        ))}
                      </ul>
                    </div>
                    <Link to={feature.href} className="nn-feature-open" aria-label={`Open ${feature.name}`}>
                      Open <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        {groups.length === 0 && (
          <p className="nn-features-empty">
            Nothing matches “{query}”. Try <button type="button" onClick={() => setQuery('')}>clearing the search</button> —
            all {total} tools are listed above.
          </p>
        )}
      </main>

      <section className="nn-features-honest">
        <h2>What to expect — and what not to</h2>
        <ul>
          <li>
            <Check size={15} aria-hidden="true" />
            <span>
              <strong>On-device by default.</strong> PDF edits, OCR and handwriting rendering happen in
              your browser. A file does not reach a server unless you explicitly sync or share it.
            </span>
          </li>
          <li>
            <Timer size={15} aria-hidden="true" />
            <span>
              <strong>Free tier is real.</strong> Notes, handwriting export, PDF tools, flashcards,
              focus and habit tracking work without paying. Premium adds larger AI runs and extra
              passes; it is a one-time purchase, not a subscription.
            </span>
          </li>
          <li>
            <Sparkles size={15} aria-hidden="true" />
            <span>
              <strong>AI output needs a human.</strong> Summaries, generated videos and answers are a
              first draft. Check anything you intend to submit against the original source.
            </span>
          </li>
          <li>
            <Wallet size={15} aria-hidden="true" />
            <span>
              <strong>Big files have limits.</strong> Very large PDFs are slower to process locally and
              some browsers cap memory. Compress first if a file is over ~50 MB.
            </span>
          </li>
          <li>
            <CalendarDays size={15} aria-hidden="true" />
            <span>
              <strong>No dark patterns.</strong> No auto-renewing subscription, no export paywall on
              your own notes, and the delete button is in the app, not in a support ticket.
            </span>
          </li>
          <li>
            <Wand2 size={15} aria-hidden="true" />
            <span>
              <strong>Handwriting is stylised, not forensic.</strong> Styles imitate real note-taking;
              they are not a copy of any specific person’s hand.
            </span>
          </li>
        </ul>
      </section>

      <footer className="nn-features-foot">
        <h2>Start with the thing you came for</h2>
        <div className="nn-features-cta">
          <Link to="/editor/new" className="nn-features-cta-primary">
            Make handwritten notes
          </Link>
          <Link to="/pdf-tools" className="nn-features-cta-secondary">
            Open the PDF studio
          </Link>
          <Link to="/study" className="nn-features-cta-secondary">
            Turn a chapter into a video
          </Link>
        </div>
        <p className={cn('nn-features-fineprint')}>
          Every tool listed on this page is part of NikNote’s browser workspace. Some tools need an
          account; the handwriting editor and PDF utilities work without one.
        </p>
      </footer>
    </div>
  );
}
