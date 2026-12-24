// ============================================================
// NikNote — public site navigation
//
// Links are in-page anchors to real sections plus the product routes that
// exist in App.tsx. No invented destinations, no dead ends: "Sign in"
// shows only while sign-in is enabled (features.SIGNUP_ENABLED), so the
// nav never offers a door that the product keeps locked.
// ============================================================

import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThemeSwitcher } from './ThemeSwitcher';
import { brandAssets } from './art';
import { SIGNUP_ENABLED } from '@/config/features';

const SECTIONS = [
  { label: 'Product', href: '#product' },
  { label: 'Features', href: '#features' },
  { label: 'Playground', href: '#playground' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
];

export const SiteNav: React.FC<{ onStart: () => void }> = ({ onStart }) => {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string>('');
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Highlight the section the reader is actually in.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const targets = SECTIONS
      .map((section) => document.querySelector<HTMLElement>(section.href))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActive(`#${visible.target.id}`);
      },
      { rootMargin: '-96px 0px -55% 0px', threshold: [0.05, 0.25, 0.5] },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  // Escape closes the mobile panel and returns focus to its trigger.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href.startsWith('#')) return;
    const target = document.querySelector<HTMLElement>(href);
    if (!target) return;
    event.preventDefault();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    setOpen(false);
    // Keep the URL honest without a full navigation, and keep focus with
    // the reader (anchors to headings are announced, not skipped).
    window.history.replaceState(null, '', href);
  };

  return (
    <header className="nks-nav" data-scrolled={scrolled ? 'true' : 'false'}>
      <div className="nks-container">
        <div className="nks-nav-inner">
          <Link to="/" className="nks-brand" aria-label="NikNote home">
            <img src={brandAssets.logo} alt="" width={132} height={36} decoding="async" />
          </Link>

          <nav className="nks-nav-links" aria-label="Sections">
            {SECTIONS.map((section) => (
              <a
                key={section.href}
                href={section.href}
                className="nks-nav-link"
                data-active={active === section.href ? 'true' : 'false'}
                aria-current={active === section.href ? 'true' : undefined}
                onClick={(event) => go(event, section.href)}
              >
                {section.label}
              </a>
            ))}
          </nav>

          <div className="nks-nav-actions">
            <ThemeSwitcher />
            <Link to="/download" className="nks-btn nks-btn--ghost nks-btn--sm nks-nav-signin">Install</Link>
            {SIGNUP_ENABLED && (
              <Link to="/login" className="nks-btn nks-btn--ghost nks-btn--sm nks-nav-signin">Sign in</Link>
            )}
            <button type="button" className="nks-btn nks-btn--primary nks-btn--sm" onClick={onStart}>
              Start writing
            </button>
            <button
              ref={toggleRef}
              type="button"
              className="nks-btn nks-btn--ghost nks-btn--sm nks-nav-toggle"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={open ? 'Close menu' : 'Open menu'}
              onClick={() => setOpen((value) => !value)}
            >
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden focusable={false}>
                {open ? (
                  <path d="M4 4 L16 16 M16 4 L4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                ) : (
                  <path d="M3 6 H17 M3 10 H17 M3 14 H17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div className="nks-mobile-panel" id={panelId} hidden={!open}>
        {SECTIONS.map((section) => (
          <a key={section.href} href={section.href} className="nks-mobile-link" onClick={(event) => go(event, section.href)}>
            {section.label}
            <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden focusable={false}>
              <path d="M4 10 H16 M11 5 L16 10 L11 15" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 16 }}>
          <ThemeSwitcher />
          <Link to="/download" className="nks-btn nks-btn--ghost nks-btn--sm">Install NikNote</Link>
          {SIGNUP_ENABLED && <Link to="/login" className="nks-btn nks-btn--ghost nks-btn--sm">Sign in</Link>}
        </div>
      </div>
    </header>
  );
};
