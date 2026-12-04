// ============================================================
// NikNote — one brand mark, used everywhere.
//
// Before this file the product loaded four different logo PNGs:
//   /images/brand/niknote-primary-mark.png        (136 KB)
//   /images/brand/niknote-primary-lockup.png      (184 KB)
//   /images/brand/niknote-primary-lockup-dark.png (391 KB)
//   /niknote-logo.png                             (184 KB)
// Every sidebar render at 26 px pulled the big ones. Two of the `src`
// expressions were even identical, so the "dark" branch was dead code.
//
// Now there is one inline SVG. It scales to any size without blur, inherits
// the theme, costs no network request, and cannot drift between screens
// because there is only one definition.
// ============================================================

import { cn } from '@/lib/utils';
import { MARK_PATHS, MARK_VIEWBOX } from './markPaths';
import { WORDMARK_ASPECT, WORDMARK_INK, WORDMARK_PATHS } from './wordmarkPaths';

export type BrandMarkVariant = 'full' | 'compact';

interface BrandMarkProps {
  /** `full` = scroll + disc + star. `compact` = disc + N, legible at 16 px. */
  variant?: BrandMarkVariant;
  /** Rendered box, in CSS pixels. */
  size?: number;
  /** Draws the ivory scroll surface as the panel colour instead, for dark UI. */
  onDark?: boolean;
  className?: string;
  /** Decorative by default; pass a label when the mark stands alone as the link. */
  title?: string;
}

/**
 * The mark itself. Two shapes, one palette
 * (coral #FF8884 · blue #3285ED · sun #FFDF72 · ink #100C0A · ivory #FFFDF5),
 * sampled from the master logo artwork and mirrored in
 * src/components/desktop/signature.css.
 */
export function BrandMark({ variant = 'full', size = 28, onDark = false, className, title }: BrandMarkProps) {
  const paper = onDark ? 'var(--nn-surface, #1E1E1C)' : 'var(--nn-ivory, #FFFDF5)';
  const labelled = Boolean(title);

  if (variant === 'compact') {
    return (
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        className={cn('flex-none', className)}
        role={labelled ? 'img' : undefined}
        aria-label={title}
        aria-hidden={labelled ? undefined : true}
        focusable="false"
      >
        {labelled && <title>{title}</title>}
        <circle cx="32" cy="32" r="29" fill="#FF8884" stroke="#100C0A" strokeWidth="6" />
        <path
          d="M20 42 L25 24 L32 40 L39 24 L44 42"
          fill="none"
          stroke="#3285ED"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox={MARK_VIEWBOX}
      width={size}
      height={size}
      className={cn('flex-none', className)}
      role={labelled ? 'img' : undefined}
      aria-label={title}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled && <title>{title}</title>}
      {/* Same path data as public/brand/niknote-mark.svg — see markPaths.ts.
          Draw order is baked into the array: paper base, colour fills, then
          the ink outline last so it always reads as an outline. */}
      {MARK_PATHS.map((path, i) => (
        <path
          key={i}
          d={path.d}
          fill={path.fill === '#fffdf5' && onDark ? 'var(--nn-surface, #1E1E1C)' : path.fill}
          fillRule="evenodd"
        />
      ))}
    </svg>
  );

}

/**
 * The wordmark — the logotype itself, drawn, not typeset.
 *
 * WHY THIS IS AN SVG AND NOT TEXT
 *
 * "NikNote" used to be typed in a font cut from this same artwork. That
 * cannot work, and the failures were visible on every screen: the master is
 * ONE CONNECTED DRAWING. The k's upper wedge runs underneath the i's stem, the
 * N's diagonal crosses the i's dot, and all seven letters are welded together
 * along the baseline. Slicing that drawing into glyphs left the k as an arrow,
 * the o and e as solid blobs with no counters at all, and the word set as
 * "NikNate".
 *
 * The lettering is gorgeous; the trace-to-type conversion is what was broken.
 * So the artwork is rendered as artwork. Four traced paths, one <svg>, exact
 * at every size, no font needed, no 54 KB PNG.
 *
 * `size` is the cap-to-baseline box height in CSS pixels, which is what a
 * caller expects a logo's height to mean. The width follows the drawing's own
 * 4.148 aspect ratio, so the wordmark can never be stretched out of shape.
 */
export const WORDMARK_FLOOR = 18;

/**
 * Width of the inked lettering at `size`, in CSS pixels.
 *
 * Left unrounded on purpose: rounding to whole pixels changes the ratio at
 * small sizes (18px would land on 4.17 instead of 4.148), and the one thing a
 * logo must never do is drift out of its drawing's proportions.
 */
export function wordmarkWidth(size: number): number {
  return Math.max(size, WORDMARK_FLOOR) * WORDMARK_ASPECT;
}

/** Re-exported so layout code can reason about the lockup without the paths. */
export const MARK_ASPECT_RATIO = WORDMARK_ASPECT;

export function BrandWordmark({
  size = 30,
  className,
  onDark = false,
  title,
}: {
  /** Height of the lettering, in CSS pixels. Width follows the artwork. */
  size?: number;
  className?: string;
  /** Inks the drawing in the dark theme's foreground instead of brand ink. */
  onDark?: boolean;
  /** Give it a name when it stands alone; it is decorative beside the mark. */
  title?: string;
}) {
  const height = Math.max(size, WORDMARK_FLOOR);
  const labelled = Boolean(title);
  // The trace's ink box, expressed as a viewBox crop, so the rendered box is
  // the lettering and nothing else.
  const viewBox = `${WORDMARK_INK.x} ${WORDMARK_INK.y} ${WORDMARK_INK.width} ${WORDMARK_INK.height}`;

  return (
    <svg
      viewBox={viewBox}
      height={height}
      width={wordmarkWidth(height)}
      className={cn('flex-none', className)}
      role={labelled ? 'img' : undefined}
      aria-label={title}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
      // The drawing is ink, so it takes the theme's ink. One fill for the
      // whole mark: the four paths are the same colour by design.
      fill={onDark ? 'var(--nn-dark-ink, #FFFDF5)' : 'var(--nn-ink, #100C0A)'}
    >
      {labelled && <title>{title}</title>}
      {WORDMARK_PATHS.map((d, i) => (
        <path key={i} d={d} fillRule="evenodd" />
      ))}
    </svg>
  );
}

/**
 * Mark + wordmark, the shape used in headers and the sidebar.
 *
 * The two are matched on CAP HEIGHT, not on box height. The symbol's cap is
 * its disc; the lettering's cap is the top of the N. In the master artwork the
 * disc is 1.35× the cap height of the lettering, so that is the ratio used
 * here — measured from the drawing, not chosen.
 */
export function BrandLockup({
  size = 26,
  wordmark = true,
  onDark = false,
  className,
}: {
  /** Height of the symbol, in CSS pixels. */
  size?: number;
  wordmark?: boolean;
  onDark?: boolean;
  className?: string;
}) {
  // The wordmark's cap height is the symbol's disc divided by 1.35 — the
  // ratio the master drawing uses. It is clamped at WORDMARK_FLOOR so the
  // lettering never goes below the size it reads at.
  const lettering = Math.max(WORDMARK_FLOOR, Math.round(size / 1.35));
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
      <BrandMark size={Math.max(size, WORDMARK_FLOOR)} onDark={onDark} />
      {wordmark && <BrandWordmark size={lettering} onDark={onDark} className="flex-none" />}
    </span>
  );
}
