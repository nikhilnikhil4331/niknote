// ============================================================
// NikNote — one shared scroll-reveal observer
//
// Sections mark themselves with .nks-reveal; this hook flips
// data-hidden="false" once, as they enter the viewport. When motion is
// reduced (or IntersectionObserver is missing) the content is simply
// visible — the reveal is never a prerequisite for reading the page.
// ============================================================

import { useEffect } from 'react';

export function useRevealOnScroll(selector = '.nks-reveal'): void {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));

    if (reduced || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => node.setAttribute('data-hidden', 'false'));
      return;
    }

    nodes.forEach((node) => {
      if (node.dataset.revealed === 'true') return;
      node.setAttribute('data-hidden', 'true');
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const node = entry.target as HTMLElement;
          node.dataset.revealed = 'true';
          node.setAttribute('data-hidden', 'false');
          observer.unobserve(node);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );

    nodes.forEach((node) => {
      if (node.dataset.revealed !== 'true') observer.observe(node);
    });

    // A hidden page (tab in background) can miss the first observation.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        observer.takeRecords().forEach((entry) => {
          if (entry.isIntersecting) entry.target.setAttribute('data-hidden', 'false');
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    void root;

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [selector]);
}
