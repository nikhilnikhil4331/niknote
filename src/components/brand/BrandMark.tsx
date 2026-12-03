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
 * The wordmark, set in NikNote Display — the logo's own lettering — rather
 * than shipped as a 54 KB image.
 *
 * SIZE IS A LEGIBILITY CONSTRAINT, NOT A STYLE CHOICE.
 * Rendered at the 19px the old lockup produced, the lettering collapsed into
 * "NikN»te" — the i and k columns fused and the word stopped being a word.
 * At 34px every glyph reads. So the wordmark has a floor of
 * WORDMARK_FLOOR px and a lockup that would go below it gets the symbol
 * alone; shrinking the mark instead would just make the text smaller than the
 * picture, which looks like a rendering bug.
 *
 * `--nn-font-logo` resolves to NikNote Display first, so a browser that has
 * not loaded the face yet falls back to Fraunces rather than a system serif.
 * `aria-hidden` because it sits beside the mark inside one link, whose
 * accessible name already says "NikNote".
 */
export const WORDMARK_FLOOR = 30;

export function BrandWordmark({ size = WORDMARK_FLOOR, className }: { size?: number; className?: string }) {
  // Never let a caller set the lettering below the size it can be read at.
  const resolved = Math.max(size, WORDMARK_FLOOR);
  return (
    <span
      className={cn('truncate leading-none', className)}
      style={{
        fontFamily: 'var(--nn-font-logo)',
        fontSize: resolved,
        fontWeight: 400,
        letterSpacing: '-0.005em',
        lineHeight: 1,
        color: 'var(--nn-ink)',
        // The face is narrow and tall; its cap sits high, so nudge it down to
        // sit optically level with the symbol beside it.
        display: 'inline-block',
        transform: 'translateY(0.04em)',
      }}
      aria-hidden="true"
    >
      NikNote
    </span>
  );
}

/** Mark + wordmark, the shape used in headers and the sidebar. */
export function BrandLockup({
  size = 26,
  wordmark = true,
  onDark = false,
  className,
}: {
  size?: number;
  wordmark?: boolean;
  onDark?: boolean;
  className?: string;
}) {
  // The wordmark needs WORDMARK_FLOOR of its own; the symbol is sized so the
  // two are optically matched (cap heights, not box heights), and the whole
  // lockup is then as tall as the larger of them.
  // Size the mark from the wordmark it sits beside, using the 0.72 ratio the
  // lockup was drawn with, but never let it fall under the size its details
  // need. The rendered height is the taller of the two, not their sum.
  const markSize = Math.max(Math.round(WORDMARK_FLOOR / 0.72), size);
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
      <BrandMark size={markSize} onDark={onDark} />
      {wordmark && <BrandWordmark size={WORDMARK_FLOOR} className="flex-none" />}
    </span>
  );
}
