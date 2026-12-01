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
 * (coral #F47F82 · blue #3285F4 · sun #FFE17A · ink #090707 · ivory #FFFDF5),
 * taken from the design tokens in src/components/desktop/signature.css.
 */
export function BrandMark({ variant = 'full', size = 28, onDark = false, className, title }: BrandMarkProps) {
  const paper = onDark ? '#1B1E25' : '#FFFDF5';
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
        <circle cx="32" cy="32" r="29" fill="#F47F82" stroke="#090707" strokeWidth="6" />
        <path
          d="M20 42 L25 24 L32 40 L39 24 L44 42"
          fill="none"
          stroke="#3285F4"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 720 720"
      width={size}
      height={size}
      className={cn('flex-none', className)}
      role={labelled ? 'img' : undefined}
      aria-label={title}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled && <title>{title}</title>}

      {/* scroll */}
      <g>
        <path
          d="M120 236 C120 214 137 197 159 197 L520 197 C544 197 561 216 557 240 L516 556 C513 577 496 592 475 590 L152 567 C128 565 113 546 116 522 Z"
          fill={paper}
          stroke="#090707"
          strokeWidth="18"
          strokeLinejoin="round"
        />
        <path
          d="M120 236 C113 207 132 182 159 182 L520 182 C548 182 566 205 559 233 L552 258 C548 236 533 224 512 224 L168 224 C147 224 132 236 127 258 Z"
          fill={paper}
          stroke="#090707"
          strokeWidth="18"
          strokeLinejoin="round"
        />
        <path
          d="M127 258 C106 262 94 284 101 305 C108 326 130 337 151 330 C167 324 176 307 172 290"
          fill={paper}
          stroke="#090707"
          strokeWidth="18"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* disc + N */}
      <g>
        <circle cx="268" cy="392" r="132" fill="#F47F82" stroke="#090707" strokeWidth="18" />
        <path
          d="M196 444 L228 330 L268 428 L308 330 L340 444"
          fill="none"
          stroke="#3285F4"
          strokeWidth="36"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* eight-point compass star */}
      <g stroke="#090707" strokeWidth="13" strokeLinejoin="round">
        <path d="M430 250 L378.4 191.5 L430 78 Z" fill="#FFE17A" />
        <path d="M430 250 L430 78 L481.6 191.5 Z" fill="#E0B93F" />
        <path d="M430 250 L481.6 308.5 L430 422 Z" fill="#FFE17A" />
        <path d="M430 250 L430 422 L378.4 308.5 Z" fill="#E0B93F" />
        <path d="M430 250 L488.5 198.4 L602 250 Z" fill="#3285F4" />
        <path d="M430 250 L602 250 L488.5 301.6 Z" fill="#1F5FC4" />
        <path d="M430 250 L371.5 198.4 L258 250 Z" fill="#3285F4" />
        <path d="M430 250 L258 250 L371.5 301.6 Z" fill="#1F5FC4" />
        <path d="M430 250 L397.2 227.2 L430 154 Z" fill="#3285F4" />
        <path d="M430 250 L430 154 L462.8 227.2 Z" fill="#1F5FC4" />
        <path d="M430 250 L452.8 282.8 L430 346 Z" fill="#FFE17A" />
        <path d="M430 250 L430 346 L397.2 282.8 Z" fill="#E0B93F" />
        <path d="M430 250 L462.8 217.2 L526 250 Z" fill="#FFE17A" />
        <path d="M430 250 L526 250 L462.8 282.8 Z" fill="#E0B93F" />
        <path d="M430 250 L397.2 217.2 L334 250 Z" fill="#3285F4" />
        <path d="M430 250 L334 250 L397.2 282.8 Z" fill="#1F5FC4" />
      </g>
      <circle cx="430" cy="250" r="19" fill="#090707" />
      <circle cx="430" cy="250" r="8" fill={paper} />
    </svg>
  );
}

/**
 * The wordmark, set in the product's display face rather than shipped as a
 * 54 KB image. `aria-hidden` because it sits beside the mark inside one link.
 */
export function BrandWordmark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn('truncate font-bold leading-none tracking-tight', className)}
      style={{
        fontFamily: 'var(--nd-font-display)',
        fontSize: size,
        color: 'var(--nd-ink)',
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
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      <BrandMark size={size} onDark={onDark} />
      {wordmark && <BrandWordmark size={Math.round(size * 0.72)} />}
    </span>
  );
}
