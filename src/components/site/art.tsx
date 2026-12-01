// ============================================================
// NikNote — original site artwork
//
// Every illustration here is built from the logo's own vocabulary:
// the coral disc, the blue writing sheet with its folded corner, the
// black ink line, the sunshine compass star and a yellow accent.
// Stroke colour is `currentColor` so the art re-inks itself for the
// dark theme without a second asset (theme-aware artwork, one source).
//
// No random stock icons: each drawing explains the feature beside it.
// ============================================================

import React from 'react';

interface ArtProps {
  className?: string;
  /** Decorative by default; pass a title to expose it to assistive tech. */
  title?: string;
  width?: number | string;
  height?: number | string;
}

const svgProps = ({ className, title, width = '100%', height = '100%' }: ArtProps, box = '0 0 120 120') => ({
  viewBox: box,
  className,
  width,
  height,
  role: (title ? 'img' : 'presentation') as 'img' | 'presentation',
  'aria-hidden': title ? undefined : true,
  'aria-label': title,
  focusable: false as const,
});

/** The compass star — the logo's discovery mark. Reused as a signature motif. */
export const CompassStar: React.FC<ArtProps & { points?: number }> = ({
  className, title, width = 24, height = 24, points = 4,
}) => {
  const long = 50;
  const short = 15;
  const arms = new Array(points * 2).fill(0).map((_, i) => {
    const r = i % 2 === 0 ? long : short;
    const a = (Math.PI / points) * i - Math.PI / 2;
    return `${(60 + Math.cos(a) * r).toFixed(2)},${(60 + Math.sin(a) * r).toFixed(2)}`;
  });
  return (
    <svg viewBox="0 0 120 120" className={className} width={width} height={height}
      role={title ? 'img' : 'presentation'} aria-hidden={title ? undefined : true} aria-label={title} focusable={false}>
      <polygon points={arms.join(' ')} fill="var(--nks-coral, #FF8884)" stroke="var(--nks-outline, #100c0a)" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="60" cy="60" r="9" fill="var(--nks-yellow, #FFDF72)" stroke="var(--nks-outline, #100c0a)" strokeWidth="4" />
    </svg>
  );
};

/** Hero companion art: a paper sheet being written on, with the star above it. */
export const HeroArt: React.FC<ArtProps> = (props) => (
  <svg {...svgProps({ width: props.width ?? 420, height: props.height ?? 460, className: props.className, title: props.title }, '0 0 420 460')}>
    {props.title ? <title>{props.title}</title> : null}
    {/* soft lighting discs behind the sheet */}
    <circle cx="300" cy="120" r="96" fill="var(--nks-light-blue, rgba(50, 133, 237,.16))" />
    <circle cx="120" cy="360" r="86" fill="var(--nks-light-coral, rgba(255, 136, 132,.2))" />

    {/* coral disc peeking out from the sheet */}
    <circle cx="330" cy="330" r="62" fill="var(--nks-coral, #FF8884)" stroke="currentColor" strokeWidth="4" />

    {/* the sheet */}
    <g transform="rotate(-4 200 230)">
      <rect x="66" y="86" width="262" height="316" rx="14" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="4" />
      <path d="M66 116 H328" stroke="currentColor" strokeWidth="3" opacity="0.35" />
      <path d="M66 116 V102 a16 16 0 0 1 16-16 h230 a16 16 0 0 1 16 16 v14" fill="var(--nks-marker, #FFDF72)" opacity="0.55" />
      {/* ruled lines */}
      {[156, 190, 224, 258, 292, 326].map((y) => (
        <path key={y} d={`M92 ${y} H${y % 68 === 0 ? 286 : 302}`} stroke="currentColor" strokeWidth="2.5" opacity="0.16" strokeLinecap="round" />
      ))}
      {/* handwriting strokes — real cursive gesture, not lorem boxes */}
      <g stroke="var(--nks-blue, #3285ED)" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M100 162 c8-14 16-6 18 4 s-10 14-14 4" />
        <path d="M128 158 q10-2 14 6 q-8 12-16 2" />
        <path d="M156 154 q6 12 2 16 q12-2 18-10" />
        <path d="M190 152 q-4 14 4 18 q10-4 12-14" />
      </g>
      <g stroke="var(--nks-coral, #FF8884)" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M100 196 q14-10 20 0 q-6 12-18 6" />
        <path d="M132 192 q10 6 8 16 q-14 2-16-8" />
        <path d="M164 190 q12 10 6 20" />
      </g>
      <g stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" opacity="0.8">
        <path d="M100 240 q16-12 28 0 t28 0" />
        <path d="M100 274 q16-12 28 0 t28 0" />
        <path d="M100 308 q12-10 22-2" />
      </g>
      {/* pen nib resting on the page */}
      <g transform="translate(236 236) rotate(38)">
        <path d="M0 0 h26 l10 44 -23 26 -23-26z" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
        <path d="M13 34 v22" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        <circle cx="13" cy="26" r="5" fill="currentColor" />
      </g>
    </g>

    {/* compass star floating above the sheet */}
    <g transform="translate(258 40) rotate(8)">
      <polygon
        points="60,8 72,48 112,60 72,72 60,112 48,72 8,60 48,48"
        fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="4" strokeLinejoin="round"
      />
      <circle cx="60" cy="60" r="7" fill="var(--nks-coral, #FF8884)" stroke="currentColor" strokeWidth="3.5" />
    </g>

    {/* sprig of dots for rhythm */}
    <circle cx="38" cy="128" r="7" fill="var(--nks-blue, #3285ED)" />
    <circle cx="24" cy="164" r="4" fill="currentColor" opacity="0.5" />
    <circle cx="360" cy="240" r="5" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="2.5" />
  </svg>
);

/** 16+ handwriting styles — a nib with a flourish of style strokes. */
export const ArtHandwriting: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <circle cx="38" cy="40" r="26" fill="var(--nks-light-coral, rgba(255, 136, 132,.22))" />
    <g transform="translate(48 34) rotate(-16)">
      <path d="M0 0 h22 l8 38 -19 22 -19-22z" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" />
      <path d="M11 30 v20" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="11" cy="22" r="4" fill="currentColor" />
    </g>
    <g fill="none" strokeLinecap="round">
      <path d="M18 84 q14-12 24 0 t24 0" stroke="var(--nks-blue, #3285ED)" strokeWidth="4" />
      <path d="M22 98 q12-10 20 0 t20 0" stroke="currentColor" strokeWidth="3.4" opacity="0.55" />
      <path d="M32 110 q10-8 16 0 t16 0" stroke="var(--nks-coral, #FF8884)" strokeWidth="3.4" />
    </g>
  </svg>
);

/** NikAI chat — a speech bubble whose tail is the blue writing sheet. */
export const ArtNikAI: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <rect x="18" y="22" width="84" height="58" rx="14" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" />
    <path d="M38 80 l-6 18 20-18" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" />
    <circle cx="44" cy="51" r="5" fill="var(--nks-blue, #3285ED)" />
    <circle cx="60" cy="51" r="5" fill="var(--nks-coral, #FF8884)" />
    <circle cx="76" cy="51" r="5" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="2" />
    <g transform="translate(74 74)">
      <polygon points="16,0 21,11 32,16 21,21 16,32 11,21 0,16 11,11" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    </g>
  </svg>
);

/** AI Teacher — an open book with a compass star rising from the page. */
export const ArtAITeacher: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <path d="M14 44 q24-12 46 0 v46 q-22-10-46 0z" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" />
    <path d="M106 44 q-24-12-46 0 v46 q22-10 46 0z" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" />
    <path d="M60 44 v46" stroke="currentColor" strokeWidth="3.2" />
    <g stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.4">
      <path d="M26 58 h22" /><path d="M26 70 h18" />
      <path d="M74 58 h22" /><path d="M74 70 h18" />
    </g>
    <g transform="translate(46 6)">
      <polygon points="14,0 19,9 28,14 19,19 14,28 9,19 0,14 9,9" fill="var(--nks-coral, #FF8884)" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
    </g>
  </svg>
);

/** PDF Studio — a document with a folded paper corner and a pen mark. */
export const ArtPdfStudio: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <path d="M30 14 h40 l20 20 v72 a8 8 0 0 1 -8 8 H30 a8 8 0 0 1 -8-8 V22 a8 8 0 0 1 8-8z" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" />
    <path d="M70 14 v20 h20" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round" />
    <g stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.35">
      <path d="M36 54 h40" /><path d="M36 66 h40" /><path d="M36 78 h28" /><path d="M36 90 h34" />
    </g>
    <path d="M36 52 q12 6 24 0" stroke="var(--nks-coral, #FF8884)" strokeWidth="6" strokeLinecap="round" opacity="0.7" fill="none" />
  </svg>
);

/** Flashcards — two cards, one flipped. */
export const ArtFlashcards: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <g transform="rotate(-10 54 62)">
      <rect x="18" y="26" width="60" height="76" rx="9" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="3.4" />
      <path d="M30 46 h36 M30 58 h28" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.5" />
    </g>
    <g transform="rotate(7 70 66)">
      <rect x="46" y="30" width="60" height="76" rx="9" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" />
      <circle cx="76" cy="66" r="13" fill="var(--nks-blue, #3285ED)" opacity="0.9" />
      <path d="M70 66 l5 5 9-10" stroke="var(--nks-bg, #FFFDF5)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  </svg>
);

/** Notes workspace — stacked sheets with a punch of coral. */
export const ArtWorkspace: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <rect x="24" y="18" width="72" height="88" rx="10" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.4" opacity="0.9" transform="rotate(-6 60 62)" />
    <rect x="30" y="24" width="72" height="88" rx="10" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" transform="rotate(3 66 68)" />
    <circle cx="88" cy="34" r="14" fill="var(--nks-coral, #FF8884)" stroke="currentColor" strokeWidth="3.2" />
    <g stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity="0.4">
      <path d="M42 50 h40" /><path d="M42 62 h46" /><path d="M42 74 h26" />
    </g>
    <path d="M42 92 q14-8 26 0" stroke="var(--nks-blue, #3285ED)" strokeWidth="4.4" strokeLinecap="round" fill="none" />
  </svg>
);

/** Export — the sheet leaving the window with a 300 DPI badge. */
export const ArtExport: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <path d="M20 96 v-14" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
    <path d="M14 40 h44 l14 14 v42 H14z" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round" opacity="0.85" />
    <g transform="translate(48 34)">
      <rect x="0" y="0" width="56" height="72" rx="8" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="3.6" />
      <path d="M16 24 h24 M16 38 h24 M16 52 h14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" opacity="0.6" />
    </g>
    <path d="M78 24 l0 -14 m-7 7 l7 -7 7 7" stroke="var(--nks-blue, #3285ED)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <circle cx="98" cy="92" r="18" fill="var(--nks-coral, #FF8884)" stroke="currentColor" strokeWidth="3.4" />
  </svg>
);

/** Study tools — a timetable + a star. */
export const ArtStudy: React.FC<ArtProps> = (props) => (
  <svg {...svgProps(props)}>
    {props.title ? <title>{props.title}</title> : null}
    <rect x="16" y="24" width="88" height="76" rx="10" fill="var(--nks-surface, #FFF)" stroke="currentColor" strokeWidth="3.6" />
    <path d="M16 44 h88" stroke="currentColor" strokeWidth="3" />
    <path d="M40 16 v16 M80 16 v16" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    <rect x="26" y="54" width="16" height="12" rx="3" fill="var(--nks-blue, #3285ED)" />
    <rect x="48" y="54" width="16" height="12" rx="3" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="2" />
    <rect x="70" y="54" width="22" height="12" rx="3" fill="var(--nks-coral, #FF8884)" />
    <rect x="26" y="72" width="16" height="12" rx="3" fill="currentColor" opacity="0.18" />
    <rect x="48" y="72" width="16" height="12" rx="3" fill="var(--nks-coral, #FF8884)" opacity="0.8" />
    <g transform="translate(84 74)">
      <polygon points="10,0 14,8 22,10 14,12 10,20 6,12 -2,10 6,8" fill="var(--nks-marker, #FFDF72)" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
    </g>
  </svg>
);

/** Small inline check used by pricing lists and feature bullets. */
export const CheckMark: React.FC<{ className?: string; size?: number }> = ({ className, size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden focusable={false}>
    <path d="M4 10.5 L8.2 15 L16 4.6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Decorative geometric furniture: arrows, circles and doodles from Reference B. */
export const DoodleArrow: React.FC<{ className?: string; flip?: boolean }> = ({ className, flip }) => (
  <svg viewBox="0 0 90 60" className={className} aria-hidden focusable={false} style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M4 46 C 26 10, 52 8, 82 24" fill="none" stroke="var(--nks-blue, #3285ED)" strokeWidth="4" strokeLinecap="round" />
    <path d="M66 14 L84 25 L64 34" fill="none" stroke="var(--nks-blue, #3285ED)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DoodleCircle: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden focusable={false}>
    <circle cx="50" cy="50" r="42" fill="none" stroke="var(--nks-coral, #FF8884)" strokeWidth="4" />
  </svg>
);

export const DoodleDots: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 80 80" className={className} aria-hidden focusable={false}>
    {[8, 26, 44, 62].map((x) => [8, 26, 44, 62].map((y) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="3.2" fill="var(--nks-blue, #3285ED)" opacity={(x + y) % 3 === 0 ? 0.9 : 0.35} />
    )))}
  </svg>
);

export const DoodleSquiggle: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 120 24" className={className} aria-hidden focusable={false}>
    <path d="M2 16 q10-14 20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="var(--nks-marker, #FFDF72)" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

/** Illustration lookup by semantic key (used by the bento + showcase grids). */
export const featureArt = {
  handwriting: ArtHandwriting,
  nikai: ArtNikAI,
  teacher: ArtAITeacher,
  pdf: ArtPdfStudio,
  flashcards: ArtFlashcards,
  workspace: ArtWorkspace,
  export: ArtExport,
  study: ArtStudy,
} as const;

export type FeatureArtKey = keyof typeof featureArt;

/** Image assets that already exist in the repo (brand-supplied illustrations). */
export const brandAssets = {
  // Site-only, palette-optimised copies (same artwork, 14 kB vs 188 kB and
  // 9 kB vs 130 kB). The originals stay in place for the in-app surfaces that
  // already reference them; nothing about the logo itself changes.
  logo: '/images/site/niknote-lockup.png',
  mark: '/images/site/niknote-mark.png',
  writeItDown: '/images/brand/niknote-write-it-down.png',
  sparkNote: '/images/brand/niknote-spark-note.png',
} as const;
