// ============================================================
// NikNote Desktop — shared UI widgets
// ============================================================

import React from 'react';
import { cn } from '@/lib/utils';
import { ArrowRight, Pin, Star } from 'lucide-react';
import type { DNote } from './notes';
import { timeAgo, type TaskStatus } from './store';

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  right,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between mb-3.5">
      <h2 className="text-[15px] font-bold tracking-[-0.01em]" style={{ color: 'var(--nd-text)' }}>
        {title}
      </h2>
      {right ??
        (actionLabel && (
          <button
            onClick={onAction}
            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--nd-brand-deep)] hover:underline transition-colors"
          >
            {actionLabel} <ArrowRight size={13} />
          </button>
        ))}
    </div>
  );
}

/**
 * Status colours resolve from the studio tokens, so Paper and Midnight each get
 * a designed pairing instead of a light chip dropped onto a dark surface.
 */
export const STATUS_STYLE: Record<TaskStatus, { label: string; bg: string; fg: string }> = {
  todo: { label: 'To Do', bg: 'var(--nd-info-soft)', fg: 'var(--nd-info)' },
  doing: { label: 'In Progress', bg: 'var(--nd-error-soft)', fg: 'var(--nd-error)' },
  done: { label: 'Done', bg: 'var(--nd-success-soft)', fg: 'var(--nd-success)' },
};

export function StatusChip({ status }: { status: TaskStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span className="nd-chip" style={{ background: s.bg, color: s.fg }}>
      {s.label}
    </span>
  );
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Mini A4 "handwritten paper" preview used on note cards (matches mockup thumbnails). */
export function PaperPreview({
  title,
  preview,
  cover,
  height = 118,
  idSeed,
}: {
  title: string;
  preview?: string;
  cover: string;
  height?: number;
  idSeed: string;
}) {
  const lines = (preview || '')
    .replace(/^#+\s?/gm, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && l.toLowerCase() !== title.toLowerCase())
    .slice(0, 3)
    .join('\n');
  const h = hashStr(idSeed);
  const barWidths = [62 + (h % 30), 40 + (h % 38), 55 + ((h >> 3) % 28)];

  return (
    <div className="nd-paper" style={{ height }}>
      <div
        style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 5,
          background: `linear-gradient(90deg, ${cover}, ${cover}99)`,
          opacity: 0.85,
        }}
      />
      <div className="nd-paper-title">{title}</div>
      {lines ? (
        <div className="nd-paper-lines" style={{ whiteSpace: 'pre-line' }}>{lines}</div>
      ) : (
        <div style={{ padding: '4px 14px 0 34px' }}>
          {barWidths.map((w, i) => (
            <div
              key={i}
              style={{
                height: 6, borderRadius: 99, width: `${w}%`,
                background: 'rgba(91,102,144,.28)', marginBottom: 10 + (22 - 6 - 10),
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function NoteCard({
  note,
  fav,
  pinnedBadge,
  listMode,
  onOpen,
  footerMeta,
}: {
  note: DNote;
  fav?: boolean;
  /** Show the magenta pin badge on the paper preview. */
  pinnedBadge?: boolean;
  /** Horizontal layout for the home list view. */
  listMode?: boolean;
  onOpen: (n: DNote) => void;
  footerMeta?: React.ReactNode;
}) {
  return (
    <button
      className="nd-note-card"
      onClick={() => onOpen(note)}
      title={note.title}
      style={listMode ? { display: 'flex', alignItems: 'stretch' } : undefined}
    >
      <div style={listMode ? { width: 132, flex: 'none', position: 'relative' } : { position: 'relative' }}>
        <PaperPreview title={note.title} preview={note.preview} cover={note.cover} idSeed={note.id} height={listMode ? 92 : 118} />
        {pinnedBadge && (
          <span
            className="grid place-items-center rounded-full"
            style={{
              position: 'absolute', top: 8, left: 8, width: 22, height: 22,
              background: '#fff', boxShadow: '0 2px 8px rgba(217,44,155,0.35)',
            }}
            aria-label="Pinned"
          >
            <Pin size={11} color="var(--nd-brand-deep)" fill="var(--nd-brand-deep)" />
          </span>
        )}
      </div>
      <div className="px-3.5 py-3" style={listMode ? { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' } : undefined}>
        <div className="flex items-center gap-1.5">
          <span
            className="text-[13px] font-semibold truncate"
            style={{ color: 'var(--nd-text)' }}
          >
            {note.title}
          </span>
          {fav && <Star size={12} className="flex-none" fill="#d2a90b" color="#8a6900" />}
        </div>
        <div className="text-[11.5px] mt-0.5 truncate" style={{ color: 'var(--nd-text-3)' }}>
          {footerMeta ?? timeAgo(note.updatedAt)}
          {note.folder ? ` · ${note.folder}` : ''}
        </div>
      </div>
    </button>
  );
}

/** Circular progress ring (habit tracker, mockup style). */
export function Ring({
  value,
  target,
  color,
  size = 68,
  stroke = 6,
  label,
  onClick,
  title,
}: {
  value: number;
  target: number;
  color: string;
  size?: number;
  stroke?: number;
  label: string;
  onClick?: () => void;
  title?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(1, value / target) : 0;
  const done = value >= target && target > 0;
  return (
    <button
      onClick={onClick}
      title={title || `${label}: ${value}/${target} — click to log`}
      className="flex flex-col items-center gap-1.5 group"
      style={{ background: 'none', border: 'none', cursor: onClick ? 'pointer' : 'default', padding: 0 }}
    >
      <span className="relative inline-flex transition-transform group-hover:scale-105" style={{ width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle className="nd-ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
          <circle
            className="nd-ring-bar"
            cx={size / 2} cy={size / 2} r={r} fill="none"
            stroke={color} strokeWidth={stroke}
            strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center text-[13px] font-bold"
          style={{ color: done ? color : 'var(--nd-text)' }}
        >
          {done ? '✓' : `${value}/${target}`}
        </span>
      </span>
      <span className="text-[12px] font-semibold" style={{ color: 'var(--nd-text-2)' }}>
        {label}
      </span>
    </button>
  );
}

/**
 * Empty state with an original illustration instead of an OS emoji.
 *
 * The old API took an `emoji` string. That is exactly how the notes page
 * ended up rendering a tofu box on systems without an emoji font: the
 * character was in the string, the glyph was not in the renderer. `art`
 * selects a drawn SVG, and any legacy `emoji` prop is ignored on purpose.
 */
export type EmptyArt = 'notes' | 'trash' | 'search' | 'generic';

export function EmptyState({
  art = 'generic',
  title,
  sub,
  action,
  compact = false,
}: {
  /** @deprecated emoji are no longer used — kept only so old call sites type-check */
  emoji?: string;
  art?: EmptyArt;
  title: string;
  sub?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn('nk-empty', compact && 'nk-empty--compact')}>
      <span className="nk-empty-art flex-none" aria-hidden>
        <EmptyArtwork kind={art} />
      </span>
      <div className="nk-empty-copy">
        <div className="nk-empty-title">{title}</div>
        {sub && <div className="nk-empty-sub">{sub}</div>}
        {action && <div className="nk-empty-actions">{action}</div>}
      </div>
    </div>
  );
}

/** Illustrations drawn for the empty states — no platform emoji anywhere. */
function EmptyArtwork({ kind }: { kind: EmptyArt }) {
  if (kind === 'trash') {
    return (
      <svg viewBox="0 0 72 68" width="72" height="68" fill="none" aria-hidden focusable={false}>
        <path d="M18 20h36l-3 38a6 6 0 0 1-6 5.6H27a6 6 0 0 1-6-5.6L18 20Z" className="nd-ill-paper" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M14 19h44M28 19v-6h16v6M30 31v20M36 31v20M42 31v20" className="nd-ill-rule" strokeWidth="2" strokeLinecap="round" />
        <path d="M58 8 60 14.6 66.6 16.6 60 18.6 58 25 56 18.6 49.4 16.6 56 14.6Z" className="nd-ill-star" />
      </svg>
    );
  }
  if (kind === 'search') {
    return (
      <svg viewBox="0 0 72 68" width="72" height="68" fill="none" aria-hidden focusable={false}>
        <circle cx="30" cy="28" r="15" className="nd-ill-paper" strokeWidth="2.2" />
        <path d="m41 39 12 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".55" />
        <path d="M22 24h16M22 30h11" className="nd-ill-rule" strokeWidth="2" strokeLinecap="round" />
        <path d="M57 6 58.6 11.4 64 13 58.6 14.6 57 20 55.4 14.6 50 13 55.4 11.4Z" className="nd-ill-star" />
      </svg>
    );
  }
  if (kind === 'notes') {
    return (
      <svg viewBox="0 0 72 68" width="72" height="68" fill="none" aria-hidden focusable={false}>
        <rect x="12" y="7" width="40" height="52" rx="5" className="nd-ill-paper" strokeWidth="1.8" />
        <path d="M20 19h24M20 27h24M20 35h16" className="nd-ill-rule" strokeWidth="2" strokeLinecap="round" />
        <path d="M38 51 45 44l10-10 6 6-10 10-7 1Z" className="nd-ill-pencil" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="62" cy="13" r="5.4" className="nd-ill-coral" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 72 68" width="72" height="68" fill="none" aria-hidden focusable={false}>
      <rect x="14" y="10" width="34" height="42" rx="5" className="nd-ill-paper" strokeWidth="1.8" />
      <path d="M22 21h18M22 28h18" className="nd-ill-rule" strokeWidth="2" strokeLinecap="round" />
      <path d="M40 52 46 46h12v-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".5" />
      <path d="M53 8 55 14 61 16 55 18 53 24 51 18 45 16 51 14Z" className="nd-ill-star" />
    </svg>
  );
}
