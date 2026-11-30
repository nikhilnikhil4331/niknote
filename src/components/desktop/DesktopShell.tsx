// ============================================================
// NikNote 2.0 — Signature Workspace shell
//
// One shell for every logged-in desktop route:
//   • categorised, collapsible sidebar (Workspace / Plan & Focus /
//     Tools / Spaces / Library) with persisted open-groups;
//   • icon-only collapsed mode with tooltips;
//   • a command bar that keeps breadcrumb, ⌘K search, quick create,
//     theme control and profile in one predictable row;
//   • quick create wired only to actions that already exist.
//
// Nothing here changes routing or permissions: NAV entries map to
// the exact routes the app already served.
// ============================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Home, NotebookPen, Sparkles, CalendarDays, CheckSquare, HeartPulse,
  Wallet, LayoutTemplate, Users, Trash2, Search, Plus, Folder, Timer, FileText,
  ChevronsLeft, ChevronsRight, ChevronUp, ChevronDown, ChevronRight, User, Trophy, Crown,
  LogOut, LogIn, Check, MoreHorizontal, Pencil, Shapes, Archive, Settings2,
  Keyboard, PanelLeft, Palette, HelpCircle, HardDrive,
  Plug, Store, Workflow,
} from 'lucide-react';
import { CommandPalette, type CommandItem } from '@/components/command-palette/CommandPalette';
import { useAuth } from '@/contexts/AuthContext';
import { useAccountName } from '@/hooks/useAccountName';
import { usePremiumContext } from '@/contexts/PremiumContext';
import { niceDate, useLocalStore, useSpaces, useTasks } from './store';
import { QuickCapture } from './QuickCapture';
import { isGuestUser, useDesktopNotes } from './notes';
import { useWorkspaceTheme } from './useWorkspaceTheme';
import { useWorkspacePreferences } from './useWorkspacePreferences';
import { SunCompass, MoonStar, SystemDisplay, CompassStar } from './brand-icons';
import { cn } from '@/lib/utils';
import './desktop.css';
import './desktop-brand.css';
import './signature.css';
import './workspace-ui.css';

interface ShellProps {
  children: React.ReactNode;
  counts?: { notes?: number; trash?: number };
  folders?: string[];
  /** Optional page title used in the command bar breadcrumb. */
  pageTitle?: string;
}

type NavItem = {
  label: string;
  icon: React.ElementType;
  to: string;
  match: (p: string, search: string) => boolean;
  countKey?: 'notes' | 'trash';
  /** shown as a keyboard hint in the quick-create menu / palette */
  shortcut?: string;
};

const WORKSPACE: NavItem[] = [
  { label: 'Home', icon: Home, to: '/home', match: (p) => p === '/home' || p === '/', shortcut: 'H' },
  { label: 'My Notes', icon: NotebookPen, to: '/notebooks', match: (p) => p === '/notebooks' || p === '/notes', countKey: 'notes', shortcut: 'N' },
  { label: 'Playground', icon: Shapes, to: '/playground', match: (p) => p === '/playground' },
  { label: 'AI Assistant', icon: Sparkles, to: '/ai', match: (p) => p === '/ai' },
];

const PLAN: NavItem[] = [
  { label: 'Calendar', icon: CalendarDays, to: '/calendar', match: (p) => p === '/calendar' },
  { label: 'Tasks', icon: CheckSquare, to: '/tasks', match: (p) => p === '/tasks' },
  { label: 'Habit Tracker', icon: HeartPulse, to: '/habit', match: (p) => p === '/habit' },
  { label: 'Focus Timer', icon: Timer, to: '/focus', match: (p) => p === '/focus' },
];

const TOOLS: NavItem[] = [
  { label: 'Money Tracker', icon: Wallet, to: '/money', match: (p) => p === '/money' },
  { label: 'Templates', icon: LayoutTemplate, to: '/templates', match: (p) => p === '/templates' },
  { label: 'Shared with me', icon: Users, to: '/shared', match: (p) => p === '/shared' },
];

// Extensibility surfaces. Kept as their own group so the workspace list above
// keeps its original length and muscle memory.
const EXTEND: NavItem[] = [
  { label: 'Skill Studio', icon: Sparkles, to: '/skills', match: (p) => p === '/skills' },
  { label: 'Connect', icon: Plug, to: '/integrations', match: (p) => p === '/integrations' },
  { label: 'Marketplace', icon: Store, to: '/marketplace', match: (p) => p === '/marketplace' },
  { label: 'Workflows', icon: Workflow, to: '/workflows', match: (p) => p === '/workflows' },
];

const LIBRARY: NavItem[] = [
  { label: 'Archive', icon: Archive, to: '/notebooks?archived=1', match: (p, s) => p === '/notebooks' && s.includes('archived=1') },
  { label: 'Trash', icon: Trash2, to: '/trash', match: (p) => p === '/trash', countKey: 'trash' },
];

const GROUPS: { id: string; label: string; items: NavItem[]; collapsible?: boolean }[] = [
  { id: 'workspace', label: 'Workspace', items: WORKSPACE },
  { id: 'plan', label: 'Plan & Focus', items: PLAN },
  { id: 'tools', label: 'Tools', items: TOOLS },
  { id: 'extend', label: 'Extend', items: EXTEND },
  { id: 'library', label: 'Library', items: LIBRARY, collapsible: true },
];

type QuickCreate = { label: string; hint?: string; icon: React.ElementType } & (
  { kind: 'link'; to: string } | { kind: 'task' }
);

const QUICK_CREATE: QuickCreate[] = [
  { kind: 'link', label: 'New note', hint: 'N', to: '/editor/new', icon: PenIcon },
  { kind: 'task', label: 'New task', hint: 'T', icon: CheckSquare },
  { kind: 'link', label: 'New event', to: '/calendar', icon: CalendarDays },
  { kind: 'link', label: 'Start focus session', to: '/focus', icon: Timer },
  { kind: 'link', label: 'Open playground', to: '/playground', icon: Palette },
];

function PenIcon(props: { size?: number }) {
  return <Pencil {...props} />;
}

export const DesktopShell: React.FC<ShellProps> = ({ children, counts, folders = [], pageTitle }) => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { user, signOut } = useAuth();
  const account = useAccountName();
  const { isPremium } = usePremiumContext();
  const guest = isGuestUser(user);
  const { spaces, addSpace, renameSpace, removeSpace, isCustom } = useSpaces(folders);
  const { active: searchNotes, openNote: openSearchNote } = useDesktopNotes();
  const { tasks: searchTasks } = useTasks();
  const { pref, theme, setPref, cycle } = useWorkspaceTheme();

  const [collapsed, setCollapsed] = useLocalStore<boolean>('niknote.desktop.sidebar', false);
  /** Which sidebar groups are open. Persisted; workspace is always open. */
  const [openGroups, setOpenGroups] = useLocalStore<Record<string, boolean>>('niknote.desktop.navGroups', {
    workspace: true, plan: true, tools: true, library: true, spaces: true,
  });
  const { density, setDensity, cursor, setCursor, compassOn, touch } = useWorkspacePreferences();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const [spaceName, setSpaceName] = useState('');
  const spaceInputRef = useRef<HTMLInputElement>(null);
  const [spaceMenuFor, setSpaceMenuFor] = useState<string | null>(null);
  const [renamingSpace, setRenamingSpace] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  /** Real content results for ⌘K: notes open straight in the editor. */
  const contentCommands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];
    for (const n of searchNotes.slice(0, 50)) {
      items.push({
        id: `note-${n.id}`,
        label: n.title,
        description: (n.preview || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || undefined,
        icon: <FileText size={14} />,
        category: 'content',
        action: () => { void openSearchNote(n); },
      });
    }
    for (const t of searchTasks.filter((x) => x.status !== 'done').slice(0, 30)) {
      items.push({
        id: `task-${t.id}`,
        label: `Task: ${t.title}`,
        description: t.due ? `Due ${niceDate(t.due)}` : undefined,
        icon: <CheckSquare size={14} />,
        category: 'content',
        action: () => navigate('/tasks'),
      });
    }
    for (const sp of spaces) {
      items.push({
        id: `space-${sp.name}`,
        label: `Space: ${sp.name}`,
        icon: <Folder size={14} />,
        category: 'content',
        action: () => navigate(`/notebooks?space=${encodeURIComponent(sp.name)}`),
      });
    }
    return items;
  }, [searchNotes, searchTasks, spaces, navigate, openSearchNote]);

  const params = new URLSearchParams(search);
  const activeSpace = pathname === '/notebooks' || pathname === '/notes' ? params.get('space') : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      // ⌘⇧Space / Ctrl+Shift+Space — capture a thought from any surface.
      // Checked before the palette so the two never fight over the key.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'Space') {
        e.preventDefault();
        setCaptureOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setThemeOpen(false);
        setCaptureOpen(false);
      }
    };
    const onOpen = () => setPaletteOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('nik:open-command-palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('nik:open-command-palette', onOpen);
    };
  }, []);

  /** Escape closes any open popover — keyboard parity with the click-away layer. */
  useEffect(() => {
    if (!themeOpen && !createOpen && !menuOpen && !spaceMenuFor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setThemeOpen(false);
      setCreateOpen(false);
      setMenuOpen(false);
      setSpaceMenuFor(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [themeOpen, createOpen, menuOpen, spaceMenuFor]);

  useEffect(() => { if (newSpaceOpen) spaceInputRef.current?.focus(); }, [newSpaceOpen]);
  useEffect(() => {
    if (renamingSpace) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renamingSpace]);

  const submitSpace = () => {
    const created = addSpace(spaceName);
    setSpaceName('');
    setNewSpaceOpen(false);
    if (created) navigate(`/notebooks?space=${encodeURIComponent(created.name)}`);
  };

  const submitRenameSpace = (oldName: string) => {
    const clean = renameDraft.trim();
    if (clean && renameSpace(oldName, clean)) {
      if (activeSpace === oldName) navigate(`/notebooks?space=${encodeURIComponent(clean)}`);
    }
    setRenamingSpace(null);
  };

  const deleteSpace = (name: string) => {
    if (!window.confirm(`Delete the “${name}” space? Notes inside keep their folder until you move them.`)) return;
    removeSpace(name);
    setSpaceMenuFor(null);
    if (activeSpace === name) navigate('/notebooks');
  };

  const toggleGroup = (id: string) =>
    setOpenGroups({ ...openGroups, [id]: !(openGroups[id] ?? true) });

  const initial = (account.fullName || user?.email || 'N').charAt(0).toUpperCase();
  const displayName = guest ? 'Guest' : account.fullName || user?.email?.split('@')[0] || 'NikNote User';

  /** Breadcrumb: group / page. Derived from the same NAV table. */
  const crumb = useMemo(() => {
    const all = [...GROUPS.map((g) => ({ group: g.label, items: g.items }))];
    for (const g of all) {
      const hit = g.items.find((i) => i.match(pathname, search));
      if (hit) return { group: g.group, page: hit.label };
    }
    // Routes that are not primary nav entries still deserve an honest crumb —
    // otherwise Settings and Account both claim to be "Home".
    const extra: Record<string, { group: string; page: string }> = {
      '/settings': { group: 'Workspace', page: 'Settings' },
      '/appearance': { group: 'Workspace', page: 'Settings' },
      '/account-details': { group: 'Workspace', page: 'Account' },
      '/notebooks': { group: 'Workspace', page: 'My Notes' },
      '/notes': { group: 'Workspace', page: 'My Notes' },
      '/archive': { group: 'Library', page: 'Archive' },
      '/upgrade': { group: 'Workspace', page: 'Plans' },
      '/payment': { group: 'Workspace', page: 'Checkout' },
      '/playground': { group: 'Workspace', page: 'Playground' },
      '/board': { group: 'Tools', page: 'Draw board' },
      '/pdf-editor': { group: 'Tools', page: 'PDF editor' },
      '/scan-notes': { group: 'Tools', page: 'Scan notes' },
      '/achievements': { group: 'Workspace', page: 'Achievements' },
    };
    if (pageTitle) return { group: 'Workspace', page: pageTitle };
    const extraHit = extra[pathname];
    if (extraHit) return extraHit;
    return { group: 'Workspace', page: 'Home' };
  }, [pathname, search, pageTitle]);

  const themeLabel = pref === 'system' ? `System · ${theme === 'dark' ? 'Midnight' : 'Paper'}` : pref === 'dark' ? 'Midnight Studio' : 'Paper Studio';

  return (
    <div
      className="nik-desktop flex h-screen w-full overflow-hidden"
      data-density={density}
      data-cursor={compassOn ? 'compass' : 'system'}
    >
      {/* ------------ Sidebar ------------ */}
      <aside
        className={cn('nd-sidebar flex flex-col flex-none h-full transition-[width] duration-200 ease-out', collapsed && 'is-collapsed')}
        style={{ width: collapsed ? 64 : 248 }}
        aria-label="Workspace"
      >
        {/* Brand row */}
        <div className={cn('flex items-center gap-2 px-3 pt-3 pb-2', collapsed && '!px-0 !justify-center')}>
          <button
            onClick={() => navigate('/home')}
            className={cn('nd-logo-button flex items-center gap-2 min-w-0 rounded-lg px-1 py-1 transition-colors', collapsed && '!px-0')}
            title="NikNote Home"
            aria-label="NikNote Home"
          >
            <span className="nd-logo-lockup" aria-hidden="true">
              {/* Collapsed: the mark alone. Expanded: the full lockup. */}
              <img
                src={theme === 'dark' ? '/images/brand/niknote-primary-mark.png' : '/images/brand/niknote-primary-mark.png'}
                alt=""
                className={cn('nd-logo-full', collapsed ? 'nd-logo-mark-only' : 'nd-logo-mark-only-hidden')}
                style={{ height: 26 }}
              />
              <img
                src={theme === 'dark' ? '/images/brand/niknote-primary-lockup-dark.png' : '/images/brand/niknote-primary-lockup.png'}
                alt=""
                className={cn('nd-logo-full', collapsed && 'nd-logo-full-hidden')}
                style={{ height: 28 }}
              />
            </span>
          </button>
          {!collapsed && (
            <button
              className="nd-b nd-b--icon nd-b--sm ml-auto flex-none"
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar (⌘\)"
              aria-label="Collapse sidebar"
            >
              <ChevronsLeft size={15} />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            className="nd-b nd-b--icon nd-b--sm mx-auto mb-1.5 flex-none"
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <ChevronsRight size={15} />
          </button>
        )}

        {/* Search row */}
        {!collapsed ? (
          <button className="nd-cmd-trigger" onClick={() => setPaletteOpen(true)} title="Search notes, tasks, commands (Ctrl K)">
            <Search size={14} />
            <span className="truncate">Search or jump to…</span>
            <kbd>⌘K</kbd>
          </button>
        ) : (
          <button className="nd-b nd-b--icon nd-b--sm mx-auto my-1" onClick={() => setPaletteOpen(true)} title="Search (Ctrl K)" aria-label="Search">
            <Search size={16} />
          </button>
        )}

        {/* Nav groups */}
        <nav className="nd-nav flex-1 overflow-y-auto" aria-label="Primary">
          {GROUPS.map((group) => {
            const open = collapsed || (openGroups[group.id] ?? true);
            return (
              <section key={group.id} className="nd-nav-group" aria-labelledby={`ndg-${group.id}`}>
                {!collapsed && (
                  <button
                    id={`ndg-${group.id}`}
                    className="nd-nav-label"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={open}
                  >
                    <span>{group.label}</span>
                    {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>
                )}
                {open && (
                  <ul className="nd-nav-list">
                    {group.items.map((item) => {
                      const active = item.match(pathname, search) && !(activeSpace && item.label === 'My Notes');
                      const Icon = item.icon;
                      const count = item.countKey ? counts?.[item.countKey] : undefined;
                      return (
                        <li key={item.label}>
                          <button
                            className={cn('nd-nav-item', active && 'is-active', collapsed && 'is-icon')}
                            onClick={() => navigate(item.to)}
                            title={collapsed ? item.label : undefined}
                            aria-current={active ? 'page' : undefined}
                          >
                            <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className="flex-none" />
                            {!collapsed && <span className="truncate">{item.label}</span>}
                            {!collapsed && count !== undefined && count > 0 && <span className="nd-cnt">{count}</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}

          {/* Spaces */}
          {!collapsed && (
            <section className="nd-nav-group" aria-labelledby="ndg-spaces">
              {/* The group header is a toggle; "new space" is a *sibling*
                  control, never nested inside it (a11y: nested-interactive). */}
              <div className="nd-nav-label-row">
                <button
                  id="ndg-spaces"
                  className="nd-nav-label as-sibling"
                  onClick={() => toggleGroup('spaces')}
                  aria-expanded={openGroups.spaces ?? true}
                >
                  <span>Spaces</span>
                  <span className="nd-nav-chev">
                    {(openGroups.spaces ?? true) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </span>
                </button>
                <button
                  className="nd-nav-add"
                  aria-label="New space"
                  title="New space"
                  onClick={() => setNewSpaceOpen(true)}
                >
                  <Plus size={13} />
                </button>
              </div>
              {(openGroups.spaces ?? true) && (
                <ul className="nd-nav-list">
                  {spaces.map((sp) => {
                    const active = activeSpace === sp.name;
                    const custom = isCustom(sp.name);
                    if (renamingSpace === sp.name) {
                      return (
                        <li key={sp.name} className="flex items-center gap-1.5 mx-2 mt-1">
                          <input
                            ref={renameInputRef}
                            className="nd-field !h-7 !text-[12.5px]"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') submitRenameSpace(sp.name);
                              if (e.key === 'Escape') setRenamingSpace(null);
                            }}
                            aria-label={`Rename space ${sp.name}`}
                          />
                          <button className="nd-b nd-b--icon nd-b--sm flex-none" onClick={() => submitRenameSpace(sp.name)} title="Save name">
                            <Check size={14} />
                          </button>
                        </li>
                      );
                    }
                    return (
                      <li key={sp.name}>
                        <div
                          className={cn('nd-nav-item nd-nav-space group', active && 'is-active')}
                          onClick={() => navigate(`/notebooks?space=${encodeURIComponent(sp.name)}`)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/notebooks?space=${encodeURIComponent(sp.name)}`); }}
                        >
                          <span className="nd-space-dot flex-none" style={{ background: sp.color }} aria-hidden />
                          <span className="truncate">{sp.name}</span>
                          {custom && (
                            <span className="ml-auto relative">
                              <button
                                className="nd-b nd-b--icon nd-b--xs opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                                title={`Manage ${sp.name}`}
                                aria-label={`Manage space ${sp.name}`}
                                aria-expanded={spaceMenuFor === sp.name}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSpaceMenuFor((v) => (v === sp.name ? null : sp.name));
                                }}
                              >
                                <MoreHorizontal size={13} />
                              </button>
                              {spaceMenuFor === sp.name && (
                                <>
                                  <div className="fixed inset-0 z-50" onClick={(e) => { e.stopPropagation(); setSpaceMenuFor(null); }} />
                                  <div className="nd-menu" style={{ position: 'absolute', right: 0, top: 26, zIndex: 60, minWidth: 150 }}>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setRenameDraft(sp.name);
                                        setRenamingSpace(sp.name);
                                        setSpaceMenuFor(null);
                                      }}
                                    >
                                      <Pencil size={13} /> Rename
                                    </button>
                                    <button className="nd-danger" onClick={(e) => { e.stopPropagation(); deleteSpace(sp.name); }}>
                                      <Trash2 size={13} /> Delete space
                                    </button>
                                  </div>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}

                  {newSpaceOpen ? (
                    <li className="flex items-center gap-1.5 mx-2 mt-1.5">
                      <input
                        ref={spaceInputRef}
                        className="nd-field !h-7 !text-[12.5px]"
                        placeholder="Space name…"
                        value={spaceName}
                        onChange={(e) => setSpaceName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') submitSpace();
                          if (e.key === 'Escape') setNewSpaceOpen(false);
                        }}
                      />
                      <button className="nd-b nd-b--primary nd-b--sm !w-7 !px-0 flex-none" onClick={submitSpace} title="Create space">
                        <Check size={14} />
                      </button>
                    </li>
                  ) : null}
                </ul>
              )}
            </section>
          )}
        </nav>

        {/* Premium — an understated row, not a banner */}
        {!collapsed && (
          <button className="nd-premium-row flex-none" onClick={() => navigate('/upgrade')} title="Upgrade to NikNote Premium">
            <span className="nd-premium-badge"><Crown size={13} /></span>
            <span className="min-w-0 flex-1 text-left">
              <span className="nd-premium-title">{isPremium ? 'Premium active' : 'NikNote Premium'}</span>
              <span className="nd-premium-sub">{isPremium ? 'All features unlocked' : 'Unlock the studio'}</span>
            </span>
            <ChevronRight size={13} className="flex-none opacity-60" />
          </button>
        )}

        {/* Profile footer */}
        <div className="relative flex-none nd-profile-wrap">
          <button
            className={cn('nd-profile-button flex items-center gap-2.5 w-full text-left px-3 py-2.5', collapsed && 'justify-center px-0')}
            onClick={() => setMenuOpen((v) => !v)}
            title={collapsed ? displayName : undefined}
            aria-expanded={menuOpen}
            aria-label={collapsed ? `Account menu — ${displayName}` : undefined}
          >
            <span className="nd-avatar flex-none">{initial}</span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="nd-profile-name truncate">{displayName}</span>
                  <span className="nd-profile-sub truncate">{guest ? 'Guest workspace' : isPremium ? 'Premium' : 'Free plan'}</span>
                </span>
                <ChevronUp size={14} className="flex-none opacity-50" />
              </>
            )}
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-50" onClick={() => setMenuOpen(false)} />
              <div className="nd-menu" style={{ left: 10, bottom: 60 }}>
                {!guest && (
                  <div className="nd-menu-head">
                    <div className="nd-menu-name">{displayName}</div>
                    <div className="nd-menu-mail truncate">{user?.email}</div>
                  </div>
                )}
                <button onClick={() => { setMenuOpen(false); navigate('/settings'); }}><Settings2 size={15} /> Settings</button>
                <button onClick={() => { setMenuOpen(false); navigate('/account-details'); }}><User size={15} /> Account</button>
                <button onClick={() => { setMenuOpen(false); navigate('/achievements'); }}><Trophy size={15} /> Achievements</button>
                <button onClick={() => { setMenuOpen(false); setPaletteOpen(true); }}><Keyboard size={15} /> Command palette <kbd className="ml-auto">⌘K</kbd></button>
                {!isPremium && (
                  <button onClick={() => { setMenuOpen(false); navigate('/upgrade'); }}>
                    <Crown size={15} /> Upgrade to Premium
                  </button>
                )}
                {guest ? (
                  <button onClick={() => { setMenuOpen(false); navigate('/login'); }}><LogIn size={15} /> Sign in</button>
                ) : (
                  <button className="nd-danger" onClick={async () => { setMenuOpen(false); await signOut(); navigate('/home'); }}>
                    <LogOut size={15} /> Sign out
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </aside>

      {/* ------------ Main ------------ */}
      <main className="flex-1 min-w-0 h-full overflow-y-auto" style={{ background: 'var(--nd-bg)' }} id="nd-main">
        {/* Command bar */}
        <div className="nd-cmdbar">
          <button
            className="nd-cmdbar-toggle nd-b nd-b--icon nd-b--sm"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <PanelLeft size={15} />
          </button>
          <nav className="nd-crumbs" aria-label="Breadcrumb">
            <span className="nd-crumb-group">{crumb.group}</span>
            <ChevronRight size={11} />
            <span className="nd-crumb-page" aria-current="page">{crumb.page}</span>
          </nav>

          <button className="nd-cmdbar-search" onClick={() => setPaletteOpen(true)} title="Search and commands (Ctrl K)">
            <Search size={13} />
            <span className="truncate">Search notes, tasks, templates…</span>
            <kbd>⌘K</kbd>
          </button>

          <div className="nd-cmdbar-actions">
            {/* Honest storage state. Guest notes live in this browser only;
                saying so up front is the counterpart to the upgrade prompt
                in Settings, not a second sales banner. */}
            {guest && (
              <span
                className="nk-local-chip"
                title="Notes in this workspace are stored in this browser. Creating an account moves them to the cloud."
              >
                <HardDrive size={12} aria-hidden />
                On this device only
              </span>
            )}
            {/* Theme control */}
            <div className="relative">
              <button
                className="nd-b nd-b--icon nd-theme-btn"
                onClick={() => setThemeOpen((v) => !v)}
                title={`Appearance — ${themeLabel}`}
                aria-label={`Appearance: ${themeLabel}. Open theme options.`}
                aria-expanded={themeOpen}
                data-theme-pref={pref}
              >
                {pref === 'system' ? <SystemDisplay size={17} /> : pref === 'dark' ? <MoonStar size={17} /> : <SunCompass size={17} />}
              </button>
              {themeOpen && (
                <>
                  <div className="fixed inset-0 z-50" onClick={() => setThemeOpen(false)} />
                  <div className="nd-menu nd-theme-menu" role="menu" aria-label="Appearance">
                    <div className="nd-menu-eyebrow">Appearance</div>
                    {([
                      { id: 'light' as const, label: 'Paper Studio', sub: 'Warm ivory, ink & marker', icon: SunCompass },
                      { id: 'dark' as const, label: 'Midnight Studio', sub: 'Charcoal, blue & moonlight', icon: MoonStar },
                      { id: 'system' as const, label: 'System', sub: 'Follow your device', icon: SystemDisplay },
                    ]).map((t) => {
                      const Ico = t.icon;
                      return (
                        <button
                          key={t.id}
                          role="menuitemradio"
                          aria-checked={pref === t.id}
                          className={cn('nd-theme-opt', pref === t.id && 'is-on')}
                          onClick={() => { setPref(t.id); setThemeOpen(false); }}
                        >
                          <span className="nd-theme-ico"><Ico size={17} /></span>
                          <span className="min-w-0 flex-1">
                            <span className="nd-theme-name">{t.label}</span>
                            <span className="nd-theme-sub">{t.sub}</span>
                          </span>
                          {pref === t.id && <Check size={14} />}
                        </button>
                      );
                    })}
                    <div className="nd-menu-divider" />
                    <div className="nd-pref-row">
                      <span className="nd-pref-label">Density</span>
                      <span className="nd-seg" role="radiogroup" aria-label="Density">
                        {(['comfortable', 'compact'] as const).map((d) => (
                          <button
                            key={d}
                            role="radio"
                            aria-checked={density === d}
                            className={cn(density === d && 'is-on')}
                            onClick={() => setDensity(d)}
                            title={d === 'comfortable' ? 'Comfortable spacing' : 'Compact spacing'}
                          >
                            {d === 'comfortable' ? 'Comfortable' : 'Compact'}
                          </button>
                        ))}
                      </span>
                    </div>
                    <div className="nd-pref-row">
                      <span className="nd-pref-label">Cursor</span>
                      <span className="nd-seg" role="radiogroup" aria-label="Cursor">
                        {(['compass', 'system'] as const).map((c) => (
                          <button
                            key={c}
                            role="radio"
                            aria-checked={cursor === c}
                            disabled={c === 'compass' && touch}
                            className={cn(cursor === c && 'is-on')}
                            onClick={() => setCursor(c)}
                            title={
                              c === 'compass'
                                ? touch ? 'Compass Pointer needs a mouse or trackpad' : 'NikNote Compass Pointer'
                                : 'System cursor'
                            }
                          >
                            {c === 'compass' ? 'Compass' : 'System'}
                          </button>
                        ))}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Quick create */}
            <div className="relative">
              <button
                className="nd-b nd-b--primary nd-b--sm"
                onClick={() => setCreateOpen((v) => !v)}
                aria-expanded={createOpen}
                aria-haspopup="menu"
                title="Quick create"
              >
                <Plus size={14} /> <span className="hidden lg:inline">New</span>
              </button>
              {createOpen && (
                <>
                  <div className="fixed inset-0 z-50" onClick={() => setCreateOpen(false)} />
                  <div className="nd-menu nd-create-menu" role="menu" aria-label="Quick create">
                    <div className="nd-menu-eyebrow">Create</div>
                    {QUICK_CREATE.map((a) => {
                      const Ico = a.icon;
                      return (
                        <button
                          key={a.label}
                          role="menuitem"
                          onClick={() => {
                            setCreateOpen(false);
                            if (a.kind === 'task') {
                              // The dashboard owns the task composer; everywhere else
                              // we go to the real task workspace.
                              if (pathname === '/home' || pathname === '/') {
                                window.dispatchEvent(new CustomEvent('nik:new-task'));
                              } else navigate('/tasks');
                            } else {
                              navigate(a.to);
                            }
                          }}
                        >
                          <Ico size={14} /> {a.label}
                          {a.hint && <kbd className="ml-auto">{a.hint}</kbd>}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Profile avatar (also reachable from the sidebar) */}
            <button className="nd-avatar nd-avatar--cmdbar" title={displayName} aria-label="Account" onClick={() => navigate('/account-details')}>
              {initial}
            </button>
          </div>
        </div>

        {children}
      </main>

      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewNote={() => navigate('/editor/new')}
        extraCommands={contentCommands}
      />

      <QuickCapture open={captureOpen} onClose={() => setCaptureOpen(false)} />
    </div>
  );
};

/** Small helper exported for pages that need the theme hook without the shell. */
export { CompassStar, MoonStar, SunCompass, SystemDisplay, Settings2, HelpCircle };
