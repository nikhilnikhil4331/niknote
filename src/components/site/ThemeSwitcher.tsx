// ============================================================
// NikNote — signature theme control
//
// Three radio-like buttons (Light / System / Dark) in one group.
// • aria-checked + role="radio" so the choice is announced, not just seen
// • a dot under the active button, so state is never colour-only
// • icons are the logo's own marks: a compass sun and a crescent with a
//   yellow star; "system" is a split disc
// • arrow keys / Home / End move between choices
// ============================================================

import React, { useRef } from 'react';
import type { ThemePreference } from '@/design-system/niknote';
import { useSiteTheme } from './useSiteTheme';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Paper Studio (light)' },
  { value: 'system', label: 'Match system' },
  { value: 'dark', label: 'Midnight Studio (dark)' },
];

const SunIcon: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden focusable={false}>
    <circle cx="12" cy="12" r="4.4" fill="currentColor" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
      <path
        key={deg}
        d="M12 1.6 L12 4.6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        transform={`rotate(${deg} 12 12)`}
      />
    ))}
  </svg>
);

const MoonIcon: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden focusable={false}>
    <path
      d="M15.6 3.2a9 9 0 1 0 5.2 11.9A7.2 7.2 0 0 1 15.6 3.2Z"
      fill="currentColor"
    />
    <polygon points="19.4,3.4 20.4,5.7 22.7,6.6 20.4,7.5 19.4,9.8 18.5,7.5 16.2,6.6 18.5,5.7" fill="#FFDF72" stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round" />
  </svg>
);

const SystemIcon: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden focusable={false}>
    <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
  </svg>
);

const ICONS: Record<ThemePreference, React.ReactNode> = {
  light: <SunIcon />,
  system: <SystemIcon />,
  dark: <MoonIcon />,
};

export const ThemeSwitcher: React.FC<{ className?: string }> = ({ className }) => {
  const { preference, setPreference } = useSiteTheme();
  const groupRef = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = OPTIONS.findIndex((option) => option.value === preference);
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % OPTIONS.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + OPTIONS.length) % OPTIONS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = OPTIONS.length - 1;
    else return;
    event.preventDefault();
    setPreference(OPTIONS[next].value);
    const buttons = groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[next]?.focus();
  };

  return (
    <div
      ref={groupRef}
      data-nks-theme-group="true"
      id={undefined}
      className={`nks-theme ${className ?? ''}`}
      role="radiogroup"
      aria-label="Site appearance"
      onKeyDown={onKeyDown}
    >
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={preference === option.value}
          aria-label={option.label}
          title={option.label}
          tabIndex={preference === option.value ? 0 : -1}
          className="nks-theme-btn"
          data-nks-theme-option={option.value}
          onClick={() => setPreference(option.value)}
        >
          {ICONS[option.value]}
        </button>
      ))}
    </div>
  );
};
