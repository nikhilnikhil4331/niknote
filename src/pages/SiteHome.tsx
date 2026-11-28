// ============================================================
// NikNote — public homepage (route: /)
//
// nav → hero → real playground → bento → editorial → how it works →
// real screens → pricing → FAQ → final CTA → footer
//
// What this page refuses to do:
//   • no auth wall — the editor auto-provisions a guest workspace
//   • no invented social proof, counts or ratings
//   • no theme leak — the site theme is scoped to data-nks-theme
//   • no dead hand-off — "open in editor" waits for an owner id before
//     writing sessionStorage, because the editor rejects untagged
//     hand-offs for cloud accounts
// ============================================================

import React, { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import '@/styles/niknote-site.css';
import { SiteNav } from '@/components/site/SiteNav';
import { SiteHero } from '@/components/site/SiteHero';
import { PaperPlayground } from '@/components/site/PaperPlayground';
import { FeatureBento } from '@/components/site/FeatureBento';
import { EditorialShowcase } from '@/components/site/EditorialShowcase';
import { HowItWorks } from '@/components/site/HowItWorks';
import { ProductTour } from '@/components/site/ProductTour';
import { SitePricing } from '@/components/site/SitePricing';
import { SiteFaq } from '@/components/site/SiteFaq';
import { FinalCta, SiteFooter } from '@/components/site/FinalCta';
import { BrandedCursor } from '@/components/site/BrandedCursor';
import { useRevealOnScroll } from '@/components/site/useReveal';
import { useSiteTheme } from '@/components/site/useSiteTheme';
import { useSiteOwnerHandoff } from '@/hooks/useSiteOwnerHandoff';
import { trackClickCTA, trackStartNoteCreation } from '@/lib/tracking';

type StartSource = 'hero' | 'pricing' | 'final';

export default function SiteHome() {
  const { theme, transitioning } = useSiteTheme();
  const siteRef = useRef<HTMLDivElement>(null);
  const handoff = useSiteOwnerHandoff();
  const navigate = useNavigate();

  useRevealOnScroll();

  // The theme lives on the site root only; never on <html>.
  useEffect(() => {
    const site = siteRef.current;
    if (!site) return;
    site.setAttribute('data-nks-theme', theme);
    site.setAttribute('data-nks-theme-transition', transitioning ? 'on' : 'off');
  }, [theme, transitioning]);

  const startEditor = useCallback((source: StartSource) => {
    trackClickCTA({
      buttonLocation: `site_${source}_start`,
      conversionSource: 'site_home',
      pageType: 'landing',
      featureName: 'handwriting_editor',
    });
    trackStartNoteCreation({
      conversionSource: 'site_home',
      featureName: 'handwriting_editor',
      pageType: 'landing',
    });
    // A plain "start writing": no hand-off payload, so an existing draft is
    // never overwritten. The editor resumes or starts its own page.
    navigate('/editor/new');
  }, [navigate]);

  return (
    <div className="nks-site" ref={siteRef} data-nks-theme={theme}>
      <BrandedCursor />
      <a href="#nks-main" className="nks-skip">Skip to content</a>

      <SiteNav onStart={() => startEditor('hero')} />

      <main id="nks-main">
        <SiteHero onStart={() => startEditor('hero')} />

        <PaperPlayground
          onOpenInEditor={(selection) => handoff.open(selection)}
          pending={handoff.pending}
          canHandOff={handoff.canHandOff}
        />

        <FeatureBento />
        <EditorialShowcase />
        <HowItWorks />
        <ProductTour />
        <SitePricing onStart={() => startEditor('pricing')} />
        <SiteFaq />
        <FinalCta onStart={() => startEditor('final')} />
      </main>

      <SiteFooter />
    </div>
  );
}
