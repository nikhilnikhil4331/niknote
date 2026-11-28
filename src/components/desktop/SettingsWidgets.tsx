// Small building blocks for the workspace Settings page.
//
// Kept separate so DesktopSettings.tsx stays readable, and so these can be
// unit-tested without mounting the whole shell (which needs auth + routing).

import React from 'react';
import { plural } from '@/lib/plural';

export const PluralFormat: React.FC = () => (
  <span className="nk-set-demo" aria-label="Example: 1 note, 5 notes">
    <span>{plural(1, 'note')}</span>
    <span aria-hidden>·</span>
    <span>{plural(5, 'note')}</span>
  </span>
);

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['Ctrl', 'K'], label: 'Open the command palette and search your workspace' },
  { keys: ['Esc'], label: 'Close a menu, dialog or the palette' },
  { keys: ['Ctrl', 'N'], label: 'New note' },
  { keys: ['Tab'], label: 'Move between controls; every control shows a focus ring' },
  { keys: ['J', 'K'], label: 'In My Notes, move down and up the list — Enter opens the row' },
  { keys: ['↑', '↓'], label: 'Same as J and K. Home and End jump to the first and last row' },
];

export const ShortcutsList: React.FC = () => (
  <ul className="nk-set-keys">
    {SHORTCUTS.map((s) => (
      <li key={s.label}>
        <span className="nk-set-keys-combo">
          {s.keys.map((k) => <kbd key={k}>{k}</kbd>)}
        </span>
        <span className="nk-set-keys-label">{s.label}</span>
      </li>
    ))}
  </ul>
);
