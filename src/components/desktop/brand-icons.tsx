// ============================================================
// NikNote 2.0 — brand icon system
//
// Functional icons come from lucide (consistent 2px outline, one
// family, no emoji). These are the *signature* marks that carry the
// NikNote logo DNA into the product:
//
//   CompassStar  — discovery / AI / focus, the logo's 8-point star
//   SunMoon      — the theme control (sun with compass rays, moon
//                  with an electric-blue star)
//   MarkerRule   — the yellow marker underline used in editorial spots
//   EmptyPaper   — the illustrated empty state (paper + star + pencil)
//   SparkNote    — small note-with-star used in compact empty states
//
// All are inline SVG so they inherit currentColor, theme correctly
// in Paper Studio and Midnight Studio, and add no network weight.
// ============================================================

import React from 'react';

type SvgProps = React.SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number, extra?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  'aria-hidden': true as const,
  focusable: false as const,
  className: extra,
});

/** Eight-point compass star — the mark from the logo lockup. */
export const CompassStar: React.FC<SvgProps & { filled?: boolean }> = ({ size = 16, filled = true, ...rest }) => (
  <svg {...base(size)} {...rest}>
    <path
      d="M12 1.6 14.35 8.1 21.4 9.9 16.1 14.35 17.55 21.5 12 17.65 6.45 21.5 7.9 14.35 2.6 9.9 9.65 8.1Z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 1.6}
      strokeLinejoin="round"
    />
  </svg>
);

/** Tiny four-point sparkle (used as a trailing detail, never as an icon). */
export const Spark: React.FC<SvgProps> = ({ size = 12, ...rest }) => (
  <svg {...base(size)} {...rest}>
    <path d="M12 2.5 13.7 9.3 20.5 11 13.7 12.7 12 19.5 10.3 12.7 3.5 11 10.3 9.3Z" fill="currentColor" />
  </svg>
);

/** Sun that is part compass rose: eight soft rays + a small tick ring. */
export const SunCompass: React.FC<SvgProps> = ({ size = 18, ...rest }) => (
  <svg {...base(size)} {...rest} className={rest.className}>
    <circle cx="12" cy="12" r="4.4" fill="currentColor" />
    <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <path d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6" />
      <path d="M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19" opacity=".55" />
    </g>
  </svg>
);

/** Crescent moon carrying one electric-blue compass star. */
export const MoonStar: React.FC<SvgProps> = ({ size = 18, ...rest }) => (
  <svg {...base(size)} {...rest} className={rest.className}>
    <path
      d="M20 14.6A8.5 8.5 0 0 1 9.4 4a8.6 8.6 0 1 0 10.6 10.6Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M17.4 3.4 18.3 6l2.6.9-2.6.9-.9 2.6-.9-2.6L13.9 6l2.6-.9Z" className="nd-moon-star" />
  </svg>
);

/** Monitor with a tiny sun/moon dot set — the "System" preference. */
export const SystemDisplay: React.FC<SvgProps> = ({ size = 18, ...rest }) => (
  <svg {...base(size)} {...rest}>
    <rect x="2.6" y="4.2" width="18.8" height="12.6" rx="2.4" stroke="currentColor" strokeWidth="1.7" />
    <path d="M9 20.4h6M12 16.8v3.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    <circle cx="8.4" cy="10.5" r="2.1" fill="currentColor" />
    <path d="M16.6 8.4a3 3 0 1 0 2.2 4.9 3.6 3.6 0 0 1-2.2-4.9Z" fill="currentColor" />
  </svg>
);

/** The yellow-marker rule: a hand-drawn underline for editorial headings. */
export const MarkerRule: React.FC<{ width?: number; className?: string }> = ({ width = 96, className }) => (
  <svg width={width} height="8" viewBox="0 0 96 8" fill="none" aria-hidden focusable={false} className={className}>
    <path d="M1.5 5.6C18 2.4 44 1.3 94.5 3.6" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

/**
 * Illustrated empty state: a sheet of paper, a compass star and a pencil.
 * `tone` switches the palette so light and dark studios each get a
 * deliberately drawn illustration instead of a recoloured one.
 */
export const EmptyPaper: React.FC<{ size?: number; label?: string; className?: string }> = ({
  size = 96,
  label,
  className,
}) => (
  <svg
    width={size}
    height={size * 0.86}
    viewBox="0 0 112 96"
    fill="none"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    className={className}
  >
    {/* paper */}
    <rect x="14" y="10" width="66" height="78" rx="7" className="nd-ill-paper" strokeWidth="1.8" />
    <path d="M27 30h40M27 42h40M27 54h28" className="nd-ill-rule" strokeWidth="2" strokeLinecap="round" />
    {/* compass star */}
    <path
      d="M76 30 80.6 43.4 94 48 80.6 52.6 76 66 71.4 52.6 58 48 71.4 43.4Z"
      className="nd-ill-star"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {/* pencil */}
    <path d="M46 84 54 76l12-12 8 8-12 12-8 2Z" className="nd-ill-pencil" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="m66 64 5-5a3 3 0 0 1 4.2 0l3.8 3.8a3 3 0 0 1 0 4.2l-5 5" className="nd-ill-pencil-tip" strokeWidth="1.8" />
    {/* coral dot */}
    <circle cx="88" cy="20" r="6.5" className="nd-ill-coral" />
  </svg>
);

/** Compact note-with-star for dense empty states. */
export const SparkNote: React.FC<{ size?: number; className?: string }> = ({ size = 44, className }) => (
  <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden focusable={false} className={className}>
    <rect x="7" y="5" width="26" height="33" rx="4" className="nd-ill-paper" strokeWidth="1.6" />
    <path d="M13 16h14M13 22h14M13 28h9" className="nd-ill-rule" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M33.5 4 35.4 10.1 41.5 12 35.4 13.9 33.5 20 31.6 13.9 25.5 12 31.6 10.1Z" className="nd-ill-star" />
  </svg>
);

/** Brand small mark used beside the greeting. */
export const SignatureMark: React.FC<{ size?: number; className?: string }> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden focusable={false} className={className}>
    <circle cx="17.6" cy="6.4" r="4.1" className="nd-ill-coral" />
    <path d="M4 19.4c3.2-6.6 6.9-10 11-10.6" className="nd-ill-ink" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M6.6 4.6 7.9 8.4 11.7 9.7 7.9 11 6.6 14.8 5.3 11 1.5 9.7 5.3 8.4Z" className="nd-ill-star" />
  </svg>
);
