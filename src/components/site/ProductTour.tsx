// ============================================================
// NikNote — real product tour
//
// Four tabs, four screenshots captured from the running app by
// scripts/site-screenshots.mjs (no hand-drawn mockups). Each tab also
// links to the real route so a visitor can skip the picture and use the
// thing. When a screenshot has not been generated yet the frame says so
// instead of pretending.
// ============================================================

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

interface TourStop {
  id: string;
  title: string;
  description: string;
  route: string;
  routeLabel: string;
  shot: string;
  caption: string;
}

const STOPS: TourStop[] = [
  {
    id: 'handwriting',
    title: 'Rendered page',
    description: 'The actual handwriting output, not a mockup.',
    route: '/editor/new',
    routeLabel: 'Make a page',
    shot: '/images/site/tour-handwriting.jpg',
    caption: 'The real rendered page this app exports: Caveat on ruled paper, blue ink, A4 at 300 DPI.',
  },
  {
    id: 'editor',
    title: 'Handwriting editor',
    description: 'Type on the left, read the page on the right.',
    route: '/editor/new',
    routeLabel: 'Open the editor',
    shot: '/images/site/tour-editor.jpg',
    caption: 'A real editor session: sample revision note in Caveat on ruled paper, blue ink.',
  },
  {
    id: 'workspace',
    title: 'Notes workspace',
    description: 'Notes, tasks, templates and folders in one place.',
    route: '/home',
    routeLabel: 'Open the workspace',
    shot: '/images/site/tour-workspace.jpg',
    caption: 'The workspace dashboard, captured from the running app in guest mode.',
  },
  {
    id: 'playground',
    title: 'Style playground',
    description: 'Compare 16 hands side by side.',
    route: '/playground',
    routeLabel: 'Open the playground',
    shot: '/images/site/tour-playground.jpg',
    caption: 'The in-app style playground used by the editor.',
  },
  {
    id: 'pdf',
    title: 'PDF studio',
    description: 'Read, annotate and export without leaving the browser.',
    route: '/pdf-editor',
    routeLabel: 'Open PDF studio',
    shot: '/images/site/tour-pdf.jpg',
    caption: 'The PDF studio with an open document, captured from the app.',
  },
];

export const ProductTour: React.FC = () => {
  const [activeId, setActiveId] = useState(STOPS[0].id);
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const [warm, setWarm] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const active = STOPS.find((stop) => stop.id === activeId) ?? STOPS[0];

  // The tour sits far below the fold. Decoding five full screenshots during
  // the first paint would spend bandwidth on images a visitor may never see,
  // so warm the neighbouring frames only once this section is approaching the
  // viewport.
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setWarm(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setWarm(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Preload the neighbouring screenshots so switching tabs is instant.
  useEffect(() => {
    if (!warm) return;
    STOPS.forEach((stop) => {
      const image = new Image();
      image.src = stop.shot;
    });
  }, [warm]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = STOPS.findIndex((stop) => stop.id === activeId);
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % STOPS.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + STOPS.length) % STOPS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = STOPS.length - 1;
    else return;
    event.preventDefault();
    setActiveId(STOPS[next].id);
    tabRefs.current[STOPS[next].id]?.focus();
  };

  return (
    <section ref={sectionRef} className="nks-section" aria-labelledby="nks-tour-heading">
      <div className="nks-container">
        <div style={{ maxWidth: 620, marginBottom: 26 }}>
          <p className="nks-eyebrow"><span className="nks-eyebrow-dot" aria-hidden />Inside the product</p>
          <h2 id="nks-tour-heading" className="nks-h2" style={{ marginTop: 10 }}>
            The <span className="nks-marker" data-reveal="in">actual screens</span>.
          </h2>
          <p className="nks-lead" style={{ marginTop: 12 }}>
            Captured from the running app, not redrawn for the website. If a screen
            changes, the picture changes with it.
          </p>
        </div>

        <div className="nks-tour">
          <div className="nks-tour-tabs" role="tablist" aria-label="Product screens" aria-orientation="vertical" onKeyDown={onKeyDown}>
            {STOPS.map((stop) => (
              <button
                key={stop.id}
                ref={(node) => { tabRefs.current[stop.id] = node; }}
                type="button"
                role="tab"
                id={`nks-tab-${stop.id}`}
                aria-selected={activeId === stop.id}
                aria-controls={`nks-panel-${stop.id}`}
                tabIndex={activeId === stop.id ? 0 : -1}
                className="nks-tour-tab"
                onClick={() => setActiveId(stop.id)}
              >
                <span className="nks-tour-tab-title">
                  <span aria-hidden style={{ width: 6, height: 6, borderRadius: 999, background: activeId === stop.id ? 'var(--nks-coral)' : 'var(--nks-border-strong)' }} />
                  {stop.title}
                </span>
                <span className="nks-tour-tab-desc">{stop.description}</span>
              </button>
            ))}
          </div>

          <div
            className="nks-tour-frame"
            role="tabpanel"
            id={`nks-panel-${active.id}`}
            aria-labelledby={`nks-tab-${active.id}`}
            tabIndex={0}
          >
            <div className="nks-tour-chrome" aria-hidden>
              <span className="nks-tour-dot" />
              <span className="nks-tour-dot" />
              <span className="nks-tour-dot" />
              <span className="nks-tour-url">niknote.online{active.route}</span>
            </div>
            <div
              className="nks-tour-shot-wrap"
              data-pending={missing[active.id] ? 'true' : 'false'}
              data-portrait={active.id === 'handwriting' ? 'true' : 'false'}
            >
              {!missing[active.id] && (
                <img
                  className="nks-tour-shot"
                  src={active.shot}
                  alt={active.caption}
                  width={1440}
                  height={900}
                  loading={active.id === 'handwriting' ? 'eager' : 'lazy'}
                  decoding="async"
                  onError={() => setMissing((value) => ({ ...value, [active.id]: true }))}
                />
              )}
            </div>
            <div className="nks-tour-caption" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
              <span>{active.caption}</span>
              <Link to={active.route} className="nks-underline" style={{ color: 'var(--nks-text-blue)', fontWeight: 600 }}>
                {active.routeLabel} →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
