// ============================================================
// NikNote 4.0 — Command Palette (Cmd+K)
// Inspired by Notion, Linear, and VS Code
// Quick access to every action, page, and AI feature
// ============================================================

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, FileText, Sparkles, Plus, Settings, Moon, Trash2,
  BookOpen, Brain, Image, Table, Hash, Code,
  Star, ChevronRight, CalendarDays, CheckSquare, Timer, HeartPulse,
  Wallet, Users, LayoutGrid, Shapes, Minus, Quote,
  Plug, Store, Workflow, Route,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  shortcut?: string;
  category: 'action' | 'page' | 'ai' | 'recent' | 'block' | 'content';
  action: () => void;
}

/**
 * Insert-block commands. Each one opens a fresh note and dispatches a
 * `nik:insert-block` event that the editor listens for — the palette never
 * pretends to edit a document it does not own.
 */
const BLOCK_COMMANDS = {
  h1: { label: 'Heading 1', hint: 'Insert a page title', icon: <Hash className="w-4 h-4" /> },
  h2: { label: 'Heading 2', hint: 'Insert a section heading', icon: <Hash className="w-4 h-4" /> },
  h3: { label: 'Heading 3', hint: 'Insert a sub-heading', icon: <Hash className="w-4 h-4" /> },
  bullet: { label: 'Bullet list', hint: 'Insert a bulleted list', icon: <span className="text-sm font-bold">•</span> },
  todo: { label: 'To-do list', hint: 'Insert a checklist', icon: <CheckSquare className="w-4 h-4" /> },
  code: { label: 'Code block', hint: 'Insert a code block', icon: <Code className="w-4 h-4" /> },
  table: { label: 'Table', hint: 'Insert a table', icon: <Table className="w-4 h-4" /> },
  image: { label: 'Image', hint: 'Insert an image', icon: <Image className="w-4 h-4" /> },
  equation: { label: 'Equation', hint: 'Insert a math block', icon: <span className="text-sm font-semibold">∑</span> },
  divider: { label: 'Divider', hint: 'Insert a divider', icon: <Minus className="w-4 h-4" /> },
  quote: { label: 'Quote', hint: 'Insert a quote', icon: <Quote className="w-4 h-4" /> },
} as const;

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNewNote?: () => void;
  onToggleTheme?: () => void;
  onToggleSidebar?: () => void;
  /**
   * Optional caller-supplied real content results (notes, tasks, spaces…).
   * These only appear once the user types — never in the idle list.
   */
  extraCommands?: CommandItem[];
  /** @deprecated alias of extraCommands */
  content?: CommandItem[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen, onClose, onNewNote, onToggleTheme, onToggleSidebar, extraCommands, content = []
}) => {
  const realContent = extraCommands ?? content;
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // All commands — ONLY actions that are actually wired. Anything that
  // would be a no-op is not listed (see docs/NIKNOTE-2.0.md, audit).
  const commands: CommandItem[] = useMemo(() => [
    // Pages
    { id: 'home', label: 'Go to Home', icon: <FileText className="w-4 h-4" />, category: 'page', action: () => navigate('/home') },
    { id: 'notes', label: 'My Notes', icon: <BookOpen className="w-4 h-4" />, category: 'page', action: () => navigate('/notebooks') },
    { id: 'ai', label: 'NikAI (Astra Core)', icon: <img src="/nikai-mark.png" alt="" aria-hidden="true" className="h-4 w-auto object-contain" />, category: 'page', action: () => navigate('/ai') },
    { id: 'playground', label: 'Playground', description: 'Arrange notes, checklists and ideas on a canvas', icon: <Shapes className="w-4 h-4 text-[#347ff0]" />, category: 'page', action: () => navigate('/playground') },
    { id: 'calendar', label: 'Calendar', icon: <CalendarDays className="w-4 h-4" />, category: 'page', action: () => navigate('/calendar') },
    { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-4 h-4" />, category: 'page', action: () => navigate('/tasks') },
    { id: 'focus', label: 'Focus Timer', icon: <Timer className="w-4 h-4" />, category: 'page', action: () => navigate('/focus') },
    { id: 'habit', label: 'Habit Tracker', icon: <HeartPulse className="w-4 h-4" />, category: 'page', action: () => navigate('/habit') },
    { id: 'money', label: 'Money Tracker', icon: <Wallet className="w-4 h-4" />, category: 'page', action: () => navigate('/money') },
    { id: 'templates', label: 'Templates', icon: <LayoutGrid className="w-4 h-4" />, category: 'page', action: () => navigate('/templates') },
    { id: 'shared', label: 'Shared with me', icon: <Users className="w-4 h-4" />, category: 'page', action: () => navigate('/shared') },
    { id: 'trash', label: 'Trash', icon: <Trash2 className="w-4 h-4" />, category: 'page', action: () => navigate('/trash') },
    { id: 'account', label: 'Account Settings', icon: <Settings className="w-4 h-4" />, category: 'page', action: () => navigate('/account') },
    { id: 'achievements', label: 'Achievements', icon: <Star className="w-4 h-4 text-amber-500" />, category: 'page', action: () => navigate('/achievements') },

    // Actions
    { id: 'new-note', label: 'New Note', description: 'Create a new note', icon: <Plus className="w-4 h-4 text-blue-500" />, shortcut: '⌘N', category: 'action', action: () => { if (onNewNote) onNewNote(); else navigate('/editor/new'); } },
    { id: 'new-task', label: 'New Task', description: 'Add a task to today', icon: <CheckSquare className="w-4 h-4" />, category: 'action', action: () => navigate('/tasks') },
    { id: 'toggle-theme', label: 'Cycle appearance', description: 'Paper → Midnight → System', icon: <Moon className="w-4 h-4" />, category: 'action', action: () => onToggleTheme?.() },
    { id: 'toggle-sidebar', label: 'Toggle Sidebar', icon: <LayoutGrid className="w-4 h-4" />, shortcut: '⌘\\', category: 'action', action: () => onToggleSidebar?.() },

    // NikAI — every entry lands on a real screen
    { id: 'ai-write', label: 'NikAI Smart Notes', description: 'Generate multi-ink notes & flashcards', icon: <Sparkles className="w-4 h-4 text-[#347ff0]" />, category: 'ai', action: () => navigate('/ai') },
    { id: 'ai-solve', label: 'NikAI Solver & Pro Reasoning', description: 'Solve math, science & coding step by step', icon: <Brain className="w-4 h-4 text-[#347ff0]" />, category: 'ai', action: () => navigate('/ai-solver') },
    { id: 'ai-flashcards', label: 'Flashcards', description: 'Study with generated cards', icon: <BookOpen className="w-4 h-4 text-blue-500" />, category: 'ai', action: () => navigate('/flashcards') },
    { id: 'ai-docs', label: 'Document Intelligence', description: 'Ask questions about documents', icon: <FileText className="w-4 h-4" />, category: 'ai', action: () => navigate('/documents') },

    // Extensibility surfaces — every entry opens a page that exists in this build
    { id: 'skills', label: 'Skill Studio', description: 'Run, author and share reusable AI skills', icon: <Sparkles className="w-4 h-4 text-[#347ff0]" />, category: 'ai', action: () => navigate('/skills') },
    { id: 'integrations', label: 'Connect', description: 'GitHub is live; other providers list what is missing', icon: <Plug className="w-4 h-4" />, category: 'action', action: () => navigate('/integrations') },
    { id: 'marketplace', label: 'Marketplace', description: 'Browse skills, plugins, agents and workflows', icon: <Store className="w-4 h-4" />, category: 'page', action: () => navigate('/marketplace') },
    { id: 'workflows', label: 'Workflow builder', description: 'Wire nodes on a canvas and run them', icon: <Workflow className="w-4 h-4" />, category: 'ai', action: () => navigate('/workflows') },
    { id: 'planner', label: 'Plan with several agents', description: 'Chain agents and skills, preview the plan first', icon: <Route className="w-4 h-4" />, category: 'ai', action: () => navigate('/agents/plan') },

    // Insert blocks — these post a real event that the note editor consumes
    ...(['h1','h2','h3','bullet','todo','code','table','image','equation','divider','quote'] as const).map((kind) => ({
      id: `block-${kind}`,
      label: BLOCK_COMMANDS[kind].label,
      description: BLOCK_COMMANDS[kind].hint,
      icon: BLOCK_COMMANDS[kind].icon,
      category: 'block' as const,
      action: () => {
        navigate('/editor/new');
        // Give the editor route a beat to mount, then hand it the request.
        window.setTimeout(() => window.dispatchEvent(new CustomEvent('nik:insert-block', { detail: kind })), 480);
      },
    })),
  ], [navigate, onNewNote, onToggleTheme, onToggleSidebar]);

  // Filter commands based on query
  const filteredCommands = useMemo(() => {
    const all = realContent.length > 0 ? [...realContent, ...commands] : commands;
    if (!query.trim()) {
      // idle: never show content items — just the static command list
      return all.filter((c) => c.category !== 'content');
    }
    const q = query.toLowerCase();
    return all.filter(cmd =>
      cmd.label.toLowerCase().includes(q) ||
      cmd.description?.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q)
    );
  }, [commands, query, realContent]);

  // Group filtered commands by category
  const grouped = useMemo(() => {
    const groups: { category: string; items: CommandItem[] }[] = [];
    const categoryOrder = ['content', 'page', 'action', 'ai', 'block'];
    const categoryLabels: Record<string, string> = {
      content: 'Your content',
      page: 'Pages',
      action: 'Actions',
      ai: 'NikAI',
      block: 'Insert block',
      recent: 'Recent',
    };

    for (const cat of categoryOrder) {
      const items = filteredCommands.filter(c => c.category === cat);
      if (items.length > 0) {
        groups.push({ category: categoryLabels[cat] || cat, items });
      }
    }
    return groups;
  }, [filteredCommands]);

  // Reset state on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => Math.min(prev + 1, filteredCommands.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const cmd = filteredCommands[selectedIndex];
        if (cmd) { cmd.action(); onClose(); }
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, onClose]);

  // Scroll selected item into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] nd-cmd-scrim"
            onClick={onClose}
          />

          {/* Palette */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="nd-cmd-backed fixed inset-x-0 top-[14%] z-[101] mx-auto w-[580px] max-w-[92vw] overflow-hidden"
          >
            {/* Search Input */}
            <div className="nd-cmd-input-row">
              <Search className="w-4 h-4 flex-none opacity-60" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Type a command or search..."
                value={query}
                onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
                className="nd-cmd-input"
              />
              <kbd className="nd-cmd-kbd">ESC</kbd>
            </div>

            {/* Results */}
            <div ref={listRef} className="nd-cmd-list">
              {grouped.length === 0 ? (
                <div className="nd-cmd-empty">
                  No results for “{query}”
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.category}>
                    <div className="nd-cmd-group">
                      {group.category}
                    </div>
                    {group.items.map((item) => {
                      const flatIndex = filteredCommands.indexOf(item);
                      return (
                        <button
                          key={item.id}
                          data-index={flatIndex}
                          onClick={() => { item.action(); onClose(); }}
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          className={cn(
                            "nd-cmd-row",
                            flatIndex === selectedIndex && "is-on"
                          )}
                        >
                          <span className="nd-cmd-row-ico">{item.icon}</span>
                          <span className="min-w-0 flex-1">
                            <span className="nd-cmd-row-label truncate">{item.label}</span>
                            {item.description && (
                              <span className="nd-cmd-row-desc truncate">{item.description}</span>
                            )}
                          </span>
                          {item.shortcut && <kbd className="nd-cmd-row-kbd">{item.shortcut}</kbd>}
                          {flatIndex === selectedIndex && (
                            <ChevronRight className="w-3.5 h-3.5 flex-none opacity-70" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-2 border-t border-gray-100 text-[10px] text-gray-400">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">↑↓ Navigate</span>
                <span className="flex items-center gap-1">↵ Select</span>
                <span className="flex items-center gap-1">ESC Close</span>
              </div>
              <span className="text-[#347ff0] font-medium">NikNote</span>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
