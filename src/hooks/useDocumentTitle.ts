// ============================================================
// NikNote — Dynamic Document Title & Meta Hook
// Updates page title + meta description + canonical cleanly
// ============================================================

import { useEffect } from 'react';
import { getCanonicalUrl, resolveRouteSeo } from '@/lib/seoConfig';

interface PageMeta {
  title: string;
  description?: string;
}

/**
 * The fallback title.
 *
 * Taken from the route registry rather than written out here. It used to be a
 * hard-coded copy of the homepage title, which meant that changing the
 * homepage's SEO — as this branch does, to name the PDF studio and the study
 * video alongside handwriting — silently left the client-side title pointing
 * at the old one. Two titles for one page is exactly the drift this file
 * exists to prevent; deriving it makes drift impossible.
 */
const DEFAULT_META: PageMeta = (() => {
  const home = resolveRouteSeo('/');
  return { title: home.title, description: home.description };
})();

export function useDocumentTitle(meta: PageMeta) {
  useEffect(() => {
    const descEl = document.querySelector('meta[name="description"]');
    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    const canonical = document.querySelector('link[rel="canonical"]');

    document.title = meta.title;
    if (meta.description && descEl) {
      descEl.setAttribute('content', meta.description);
    }
    ogTitle?.setAttribute('content', meta.title);
    if (meta.description) ogDescription?.setAttribute('content', meta.description);

    if (canonical && typeof window !== 'undefined') {
      const seo = resolveRouteSeo(window.location.pathname);
      canonical.setAttribute('href', getCanonicalUrl(seo.canonicalPath));
    }
  }, [meta.title, meta.description]);
}

export { DEFAULT_META };
