// ============================================================
// NikNote 2.0 — Workspace Settings
//
// One page for every preference the workspace actually stores, so
// nothing is hidden in a dropdown the user has to rediscover. Each
// control writes the same key its feature already reads, which means
// changing a preference here has the same effect as changing it in
// context — there is no second source of truth.
//
// Nothing here is aspirational: every row maps to a key that is
// already persisted and already honoured by the app.
// ============================================================

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  SunCompass, MoonStar, SystemDisplay, CompassStar,
} from '@/components/desktop/brand-icons';
import { DesktopShell } from '@/components/desktop/DesktopShell';
import { useWorkspaceTheme } from '@/components/desktop/useWorkspaceTheme';
import { useWorkspacePreferences } from '@/components/desktop/useWorkspacePreferences';
import { useLocalStore } from '@/components/desktop/store';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { PluralFormat, ShortcutsList } from '@/components/desktop/SettingsWidgets';

const THEMES = [
  { id: 'light' as const, label: 'Paper Studio', sub: 'Warm ivory, ink & marker', icon: SunCompass },
  { id: 'dark' as const, label: 'Midnight Studio', sub: 'Charcoal, blue & moonlight', icon: MoonStar },
  { id: 'system' as const, label: 'System', sub: 'Follow your device', icon: SystemDisplay },
];

const DesktopSettings: React.FC = () => {
  const navigate = useNavigate();
  const { user, isGuest, signOut } = useAuth();
  const { pref, setPref } = useWorkspaceTheme();
  const { density, setDensity, cursor, setCursor } = useWorkspacePreferences();
  const [collapsed, setCollapsed] = useLocalStore<boolean>('niknote.desktop.sidebar', false);
  const [account, setAccount] = useState<string>('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const name = (user?.user_metadata?.full_name as string | undefined)?.trim();
    setAccount(name || user?.email || (isGuest ? 'Guest workspace' : 'Not signed in'));
  }, [user, isGuest]);

  return (
    <DesktopShell>
      <div className="mx-auto w-full max-w-[900px] px-8 py-7">
        <div className="flex flex-col gap-4">
          <header className="nd-anim">
            <h1 className="font-display text-[25px] font-extrabold tracking-[-0.02em]" style={{ color: 'var(--nd-ink)' }}>
              Settings
            </h1>
            <p className="text-[12.5px] mt-1" style={{ color: 'var(--nd-text-2)' }}>
              Appearance, workspace behaviour and account — everything saved on this device.
            </p>
          </header>

          {/* ---------- Appearance ---------- */}
          <section className="nd-card nd-anim nd-anim-1" aria-labelledby="set-appearance">
            <div className="px-5 pt-4 pb-2">
              <h2 id="set-appearance" className="text-[13.5px] font-bold" style={{ color: 'var(--nd-ink)' }}>
                Appearance
              </h2>
              <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--nd-text-2)' }}>
                Theme changes every surface at once and is remembered after reload.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 px-5 pb-5">
              {THEMES.map((t) => {
                const Ico = t.icon;
                const on = pref === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setPref(t.id)}
                    aria-pressed={on}
                    className={cn('nk-set-theme', on && 'is-on')}
                  >
                    <span className="nk-set-theme-ico"><Ico size={18} /></span>
                    <span className="min-w-0 text-left">
                      <span className="block text-[12.5px] font-bold" style={{ color: 'var(--nd-text)' }}>{t.label}</span>
                      <span className="block text-[11px]" style={{ color: 'var(--nd-text-2)' }}>{t.sub}</span>
                    </span>
                    {on && <span className="nk-set-check" aria-hidden>✓</span>}
                  </button>
                );
              })}
            </div>

            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">Density</span>
                <span className="nk-set-sub">Comfortable is the default. Compact fits more on screen without shrinking text below comfortable reading size.</span>
              </span>
              <span className="nd-seg" role="radiogroup" aria-label="Density">
                {(['comfortable', 'compact'] as const).map((d) => (
                  <button
                    key={d}
                    role="radio"
                    aria-checked={density === d}
                    className={cn(density === d && 'is-on')}
                    onClick={() => setDensity(d)}
                  >
                    {d === 'comfortable' ? 'Comfortable' : 'Compact'}
                  </button>
                ))}
              </span>
            </div>

            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">Cursor</span>
                <span className="nk-set-sub">
                  The Compass Pointer is a 26px SVG arrow from the logo. Typing always keeps the native text caret, and touch devices never see it.
                </span>
              </span>
              <span className="nd-seg" role="radiogroup" aria-label="Cursor">
                {(['compass', 'system'] as const).map((c) => (
                  <button
                    key={c}
                    role="radio"
                    aria-checked={cursor === c}
                    className={cn(cursor === c && 'is-on')}
                    onClick={() => setCursor(c)}
                  >
                    {c === 'compass' ? 'Compass' : 'System'}
                  </button>
                ))}
              </span>
            </div>

            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">Sidebar</span>
                <span className="nk-set-sub">Collapsed shows icons only (64px), with a tooltip on hover. It stays collapsed across reloads.</span>
              </span>
              <span className="nd-seg" role="radiogroup" aria-label="Sidebar">
                {([false, true] as const).map((c) => (
                  <button
                    key={String(c)}
                    role="radio"
                    aria-checked={collapsed === c}
                    className={cn(collapsed === c && 'is-on')}
                    onClick={() => setCollapsed(c)}
                  >
                    {c ? 'Collapsed' : 'Expanded'}
                  </button>
                ))}
              </span>
            </div>
          </section>

          {/* ---------- Workspace ---------- */}
          <section className="nd-card nd-anim nd-anim-2" aria-labelledby="set-workspace">
            <div className="px-5 pt-4 pb-2">
              <h2 id="set-workspace" className="text-[13.5px] font-bold" style={{ color: 'var(--nd-ink)' }}>
                Workspace
              </h2>
              <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--nd-text-2)' }}>
                Where your writing lives, and what happens to it.
              </p>
            </div>
            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">Storage</span>
                <span className="nk-set-sub">
                  {isGuest
                    ? 'This workspace is a guest on this device. Notes are stored in this browser and can be upgraded to a cloud account without losing them.'
                    : 'Notes sync to your NikNote cloud account and stay available offline in this browser.'}
                </span>
              </span>
              {isGuest && (
                <button className="nd-b nd-b--primary nd-b--sm" onClick={() => navigate('/login')}>
                  Create an account
                </button>
              )}
            </div>
            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">Number formatting</span>
                <span className="nk-set-sub">
                  Counts in the interface are written as words, so “1 note” never renders as “1 note(s)”.
                </span>
              </span>
              <PluralFormat />
            </div>
            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">Trash</span>
                <span className="nk-set-sub">Deleted notes rest in Trash until you restore them or delete them forever.</span>
              </span>
              <button className="nd-b nd-b--ghost nd-b--sm" onClick={() => navigate('/trash')}>
                Open Trash
              </button>
            </div>
          </section>

          {/* ---------- Shortcuts ---------- */}
          <section className="nd-card nd-anim nd-anim-3" aria-labelledby="set-keys">
            <div className="px-5 pt-4 pb-2">
              <h2 id="set-keys" className="text-[13.5px] font-bold" style={{ color: 'var(--nd-ink)' }}>
                Keyboard
              </h2>
              <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--nd-text-2)' }}>
                These work anywhere in the desktop workspace.
              </p>
            </div>
            <ShortcutsList />
          </section>

          {/* ---------- Account ---------- */}
          <section className="nd-card nd-anim" aria-labelledby="set-account">
            <div className="px-5 pt-4 pb-2">
              <h2 id="set-account" className="text-[13.5px] font-bold" style={{ color: 'var(--nd-ink)' }}>
                Account
              </h2>
            </div>
            <div className="nk-set-row">
              <span className="nk-set-copy">
                <span className="nk-set-title">{account}</span>
                <span className="nk-set-sub">
                  {isGuest
                    ? 'Guest workspace — signing out clears nothing from this device.'
                    : 'Signed in with email. Profile, billing history and exports live in Account.'}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <button className="nd-b nd-b--secondary nd-b--sm" onClick={() => navigate('/account-details')}>
                  Account page
                </button>
                {isGuest ? (
                  <button className="nd-b nd-b--primary nd-b--sm" onClick={() => navigate('/login')}>Sign in</button>
                ) : (
                  <button
                    className="nd-b nd-b--ghost nd-b--sm"
                    disabled={signingOut}
                    onClick={async () => {
                      setSigningOut(true);
                      await signOut();
                      navigate('/home');
                    }}
                  >
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </button>
                )}
              </span>
            </div>
            <div className="nk-set-row" style={{ borderBottom: 0 }}>
              <span className="nk-set-copy">
                <span className="nk-set-title">Plans</span>
                <span className="nk-set-sub">Free, Student Pro ₹49 for 7 days, Premium ₹99 for 30 days. One-time payment, no automatic renewal.</span>
              </span>
              <button className="nd-b nd-b--ghost nd-b--sm" onClick={() => navigate('/upgrade')}>
                <CompassStar size={12} /> See plans
              </button>
            </div>
          </section>
        </div>
      </div>
    </DesktopShell>
  );
};

export default DesktopSettings;
