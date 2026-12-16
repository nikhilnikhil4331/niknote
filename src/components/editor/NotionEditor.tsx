// ============================================================
// NikNote 5.0 — World-Class Block Editor V5
// / commands → Block type selector (categorized, fuzzy search)
// @ mentions → AI actions (8 agents + mentions)
// # hashtags → Topic tags (18 subjects)
// Block Context Menu → Right-click / Long-press operations
// Undo/Redo, Auto-save, Block duplicate/move/convert
// CRITICAL: onMouseDown+preventDefault on all menu items
// ============================================================

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, ChevronRight, Check, Copy, Loader2,
  Trash2, Hash, AtSign, Slash, X, Search, MoreHorizontal, Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Block, BlockType, createBlock, detectBlockPrefix, SLASH_COMMANDS, generateBlockId } from '@/types/block';
import { LineInkColor, LINE_INK_COLORS } from '@/types/noteLine';
import { toast } from 'sonner';
import { BlockContextMenu } from './BlockContextMenu';
import { Button } from '@/components/ui/button';
import { EditableBlockTable } from './blocks/EditableBlockTable';
import { DataChartBlock } from './blocks/DataChartBlock';
import { SketchPad } from './SketchPad';
import { STICKY_TONES } from '@/lib/stickies';
import type { AgentType } from '@/agents/orchestrator';
import type { NoteSettings } from '@/types/notes';

interface NotionEditorProps {
  blocks: Block[];
  onBlocksChange: (blocks: Block[]) => void;
  currentColor?: LineInkColor;
  onColorChange?: (color: LineInkColor) => void;
  onAIAction?: (action: string) => void;
  onOCRAction?: () => void;
  onExport?: () => void;
  settings?: Partial<NoteSettings>;
  textPlaceholder?: string;
}

const BLOCK_TEMPLATES: Partial<Record<BlockType, { content: string; extra?: Partial<Block> }>> = {
  text: { content: '' }, heading1: { content: '' }, heading2: { content: '' }, heading3: { content: '' },
  bullet: { content: '' }, numbered: { content: '' }, todo: { content: '', extra: { checked: false } },
  quote: { content: '' }, callout: { content: '', extra: { emoji: '💡' } }, divider: { content: '' },
  code: { content: '', extra: { language: 'javascript' } }, toggle: { content: '', extra: { collapsed: true } },
  equation: { content: '' }, image: { content: '', extra: { url: '', caption: '' } },
  bookmark: { content: '', extra: { url: '' } }, video: { content: '', extra: { url: '' } },
  audio: { content: '', extra: { url: '' } }, embed: { content: '', extra: { url: '' } },
  pdf: { content: '', extra: { url: '' } }, file: { content: '', extra: { url: '' } },
  table: { content: '' }, chart: { content: '' },
  'ai-generated': { content: '' }, mermaid: { content: '' },
  synced: { content: '', extra: { syncId: `sync-${Date.now()}` } },
  breadcrumb: { content: '' }, 'table_of_contents': { content: '' }, mention: { content: '' }, comment: { content: '' },
};

const BLOCK_CONFIG: Record<string, { icon: string; placeholder: string; textClass: string }> = {
  text: { icon: '📝', placeholder: "Type '/' for commands, '@' for AI, '#' for tags...", textClass: '' },
  heading1: { icon: 'H₁', placeholder: 'Heading 1', textClass: 'text-2xl font-bold' },
  heading2: { icon: 'H₂', placeholder: 'Heading 2', textClass: 'text-xl font-semibold' },
  heading3: { icon: 'H₃', placeholder: 'Heading 3', textClass: 'text-lg font-semibold' },
  bullet: { icon: '•', placeholder: 'List item', textClass: '' },
  numbered: { icon: '1.', placeholder: 'List item', textClass: '' },
  todo: { icon: '☐', placeholder: 'To-do', textClass: '' },
  quote: { icon: '❝', placeholder: 'Quote', textClass: 'italic text-[color:var(--nn-text-secondary)]' },
  callout: { icon: '💡', placeholder: 'Callout', textClass: 'bg-amber-50/80 rounded-lg px-3 py-1.5 border border-amber-200/50' },
  code: { icon: '<>', placeholder: 'Code', textClass: 'font-mono bg-[color:var(--nn-surface-secondary)] rounded-lg px-3 py-1.5 text-xs border border-[color:var(--nn-border)]' },
  toggle: { icon: '▶', placeholder: 'Toggle heading...', textClass: 'font-medium' },
  equation: { icon: '∑', placeholder: 'LaTeX equation...', textClass: 'font-mono bg-blue-50/80 rounded-lg px-3 border border-blue-200/50' },
  divider: { icon: '—', placeholder: '', textClass: '' },
  image: { icon: '🖼️', placeholder: 'Paste image URL...', textClass: '' },
  bookmark: { icon: '🔗', placeholder: 'Paste URL...', textClass: '' },
  'ai-generated': { icon: '✨', placeholder: 'AI will generate...', textClass: 'bg-blue-50/60 rounded-lg px-3 border border-blue-200/50' },
  mermaid: { icon: '🔀', placeholder: 'Diagram code…', textClass: 'font-mono text-xs' },
  table: { icon: '📊', placeholder: '', textClass: '' },
  chart: { icon: '▥', placeholder: '', textClass: '' },
  video: { icon: '🎥', placeholder: 'Video URL...', textClass: '' },
  audio: { icon: '🎵', placeholder: 'Audio URL...', textClass: '' },
  pdf: { icon: '📄', placeholder: 'PDF URL...', textClass: '' },
  file: { icon: '📎', placeholder: 'File attachment URL...', textClass: '' },
  embed: { icon: '📦', placeholder: 'Embed URL...', textClass: '' },
  column: { icon: '▦', placeholder: 'Multi-column layout', textClass: '' },
  'table_of_contents': { icon: '📑', placeholder: 'Auto Table of Contents', textClass: 'text-sm text-[color:var(--nn-text-secondary)] italic' },
  mention: { icon: '@', placeholder: '@mention...', textClass: '' },
  comment: { icon: '💬', placeholder: 'Comment...', textClass: 'text-sm text-[color:var(--nn-text-secondary)] bg-yellow-50/60 rounded-lg px-2 border border-yellow-200/50' },
};

// @ AI actions
const MENTION_ITEMS = [
  { id: 'ai-teacher', icon: '🧠', label: 'AI Guru', desc: 'Hinglish mein samjhao', category: 'ai' },
  { id: 'ai-notes', icon: '📝', label: 'AI Notes', desc: 'Exam-ready notes banao', category: 'ai' },
  { id: 'ai-quiz', icon: '🎯', label: 'AI Quiz', desc: 'MCQs generate karo', category: 'ai' },
  { id: 'ai-flashcards', icon: '🃏', label: 'Flashcards', desc: 'Revision cards banao', category: 'ai' },
  { id: 'ai-revision', icon: '📖', label: 'Quick Revision', desc: 'Revision sheet banao', category: 'ai' },
  { id: 'ai-summarize', icon: '📋', label: 'Summarize', desc: 'Content ko short karo', category: 'ai' },
  { id: 'ai-translate', icon: '🌐', label: 'Translate', desc: 'Hindi ↔ English karo', category: 'ai' },
  { id: 'ai-explain', icon: '💡', label: 'Explain Like 5', desc: 'Baccho jaisa samjhao', category: 'ai' },
  { id: 'date', icon: '📅', label: 'Aaj ki Date', desc: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), category: 'insert' },
  { id: 'page', icon: '📄', label: 'Page Link', desc: 'Doosre page ka link', category: 'insert' },
  { id: 'template', icon: '📋', label: 'Template', desc: 'Pre-made note template', category: 'insert' },
];

// # Topic tags
const HASHTAG_ITEMS = [
  { id: 'physics', icon: '⚡', label: 'Physics', desc: 'Bhautiki' },
  { id: 'chemistry', icon: '🧪', label: 'Chemistry', desc: 'Rasayan' },
  { id: 'math', icon: '📐', label: 'Mathematics', desc: 'Ganit' },
  { id: 'biology', icon: '🧬', label: 'Biology', desc: 'Jeev Vigyan' },
  { id: 'english', icon: '📖', label: 'English', desc: 'Grammar, literature' },
  { id: 'hindi', icon: '📝', label: 'Hindi', desc: 'Vyakaran, sahitya' },
  { id: 'history', icon: '🏛️', label: 'History', desc: 'Itihas' },
  { id: 'geography', icon: '🌍', label: 'Geography', desc: 'Bhugol' },
  { id: 'cs', icon: '💻', label: 'Computer Science', desc: 'Programming' },
  { id: 'economics', icon: '📊', label: 'Economics', desc: 'Arthashastra' },
  { id: 'jee', icon: '🎯', label: 'JEE Prep', desc: 'IIT-JEE' },
  { id: 'neet', icon: '🩺', label: 'NEET Prep', desc: 'NEET' },
  { id: 'upsc', icon: '🏛️', label: 'UPSC', desc: 'Civil services' },
  { id: 'cbse', icon: '📚', label: 'CBSE', desc: 'Board exam' },
  { id: 'formula', icon: '🔢', label: 'Formulas', desc: 'Quick reference' },
  { id: 'important', icon: '⭐', label: 'Important', desc: 'Must-remember' },
  { id: 'exam', icon: '📝', label: 'Exam Tips', desc: 'Strategies' },
  { id: 'assignment', icon: '📋', label: 'Assignment', desc: 'Homework notes' },
];

// Slash command categories
const CATEGORY_ORDER = ['basic', 'media', 'database', 'advanced', 'ai'];
const CATEGORY_LABELS: Record<string, { label: string; emoji: string }> = {
  basic: { label: 'Basic Blocks', emoji: '📝' },
  media: { label: 'Media & Embeds', emoji: '🖼️' },
  database: { label: 'Database', emoji: '📊' },
  advanced: { label: 'Advanced', emoji: '⚙️' },
  ai: { label: 'AI Powered', emoji: '✨' },
};

const blockEditorFontFamily = (font?: string, customFont?: string): string | undefined => {
  const selectedFont = font === 'custom' ? customFont : font;
  if (!selectedFont) return undefined;
  if (selectedFont === 'roman-regular') return 'Inter, sans-serif';
  if (selectedFont === 'roman-serif') return 'Georgia, serif';
  if (selectedFont === 'roman-mono') return '"JetBrains Mono", monospace';
  const family = selectedFont.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return `"${family}", cursive`;
};

function consecutiveNumberedIndex(blocks: Block[], index: number): number {
  let number = 1;
  for (let previous = index - 1; previous >= 0 && blocks[previous].type === 'numbered'; previous -= 1) number += 1;
  return number;
}

// ============================================================
// COMPONENT
// ============================================================
const NotionEditorView: React.FC<NotionEditorProps> = ({
  blocks, onBlocksChange, currentColor = 'black', onColorChange,
  onAIAction, onOCRAction, onExport, settings, textPlaceholder,
}) => {
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [slashMenu, setSlashMenu] = useState<{ blockId: string; query: string } | null>(null);
  const [mentionMenu, setMentionMenu] = useState<{ blockId: string; query: string } | null>(null);
  const [hashtagMenu, setHashtagMenu] = useState<{ blockId: string; query: string } | null>(null);
  const [showInlineColor, setShowInlineColor] = useState<string | null>(null);
  const [typingBlockId, setTypingBlockId] = useState<string | null>(null);
  const [aiLoadingBlock, setAiLoadingBlock] = useState<string | null>(null);
  const inputRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const typingTimerRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const editorRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  // Block Context Menu state
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean;
    blockId: string | null;
    position: { x: number; y: number };
  }>({ isOpen: false, blockId: null, position: { x: 0, y: 0 } });

  const handleContextMenu = useCallback((e: React.MouseEvent, blockId: string) => {
    e.preventDefault();
    setContextMenu({ isOpen: true, blockId, position: { x: e.clientX, y: e.clientY } });
  }, []);

  const handleLongPress = useCallback((blockId: string) => {
    const el = inputRefs.current.get(blockId);
    if (el) {
      const rect = el.getBoundingClientRect();
      setContextMenu({ isOpen: true, blockId, position: { x: rect.left, y: rect.bottom } });
    }
  }, []);

  // CRITICAL FIX: Use ref to always have latest blocks (prevents stale closure)
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;

  useEffect(() => {
    const check = () => setIsMobile('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Close menus on outside click/touch — but NOT on menu item clicks
  useEffect(() => {
    const handleDocClick = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      // Don't close if clicking inside a popup menu
      if (target.closest('[data-menu-popup]')) return;
      if (target.closest('[data-inline-color]')) return;
      if (editorRef.current && !editorRef.current.contains(target)) {
        setSlashMenu(null); setMentionMenu(null); setHashtagMenu(null); setShowInlineColor(null);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('touchstart', handleDocClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('touchstart', handleDocClick);
    };
  }, []);

  const focusBlock = useCallback((id: string, cursorPos?: number) => {
    requestAnimationFrame(() => {
      const el = inputRefs.current.get(id);
      if (el) { el.focus(); if (cursorPos !== undefined) el.setSelectionRange(cursorPos, cursorPos); }
    });
  }, []);

  // CRITICAL FIX: Always use blocksRef for latest state
  const updateBlock = useCallback((id: string, updates: Partial<Block>) => {
    const currentBlocks = blocksRef.current;
    onBlocksChange(currentBlocks.map(b => b.id === id ? { ...b, ...updates } : b));
  }, [onBlocksChange]);

  const addBlockAfter = useCallback((afterId: string, type: BlockType = 'text', content = ''): string => {
    const currentBlocks = blocksRef.current;
    const template = BLOCK_TEMPLATES[type];
    const newBlock = createBlock(type, content || template?.content || '');
    newBlock.color = currentColor;
    if (template?.extra) Object.assign(newBlock, template.extra);
    const idx = currentBlocks.findIndex(b => b.id === afterId);
    const newBlocks = [...currentBlocks];
    newBlocks.splice(idx + 1, 0, newBlock);
    onBlocksChange(newBlocks);
    focusBlock(newBlock.id, 0);
    return newBlock.id;
  }, [onBlocksChange, focusBlock, currentColor]);

  const removeBlock = useCallback((id: string) => {
    const currentBlocks = blocksRef.current;
    if (currentBlocks.length <= 1) { updateBlock(id, { content: '', type: 'text' }); return; }
    const idx = currentBlocks.findIndex(b => b.id === id);
    const prev = currentBlocks[idx - 1];
    onBlocksChange(currentBlocks.filter(b => b.id !== id));
    if (prev) focusBlock(prev.id, prev.content.length);
  }, [onBlocksChange, updateBlock, focusBlock]);

  const duplicateBlock = useCallback((id: string) => {
    const currentBlocks = blocksRef.current;
    const idx = currentBlocks.findIndex(b => b.id === id);
    if (idx === -1) return;
    const original = currentBlocks[idx];
    const dup: Block = { ...original, id: generateBlockId(), createdAt: Date.now(), updatedAt: Date.now() };
    const next = [...currentBlocks];
    next.splice(idx + 1, 0, dup);
    onBlocksChange(next);
    focusBlock(dup.id, 0);
  }, [onBlocksChange, focusBlock]);

  const moveBlock = useCallback((id: string, direction: 'up' | 'down') => {
    const currentBlocks = blocksRef.current;
    const idx = currentBlocks.findIndex(b => b.id === id);
    if (idx === -1) return;
    const newIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= currentBlocks.length) return;
    const next = [...currentBlocks];
    [next[idx], next[newIdx]] = [next[newIdx], next[idx]];
    onBlocksChange(next);
  }, [onBlocksChange]);

  // ============================================================
  // TEXT CHANGE — Detect / @ # triggers
  // ============================================================
  const handleTextChange = useCallback((blockId: string, text: string) => {
    setTypingBlockId(blockId);
    const existing = typingTimerRef.current.get(blockId);
    if (existing) clearTimeout(existing);
    typingTimerRef.current.set(blockId, setTimeout(() => setTypingBlockId(null), 800));

    // / slash command trigger
    if (text === '/') {
      setSlashMenu({ blockId, query: '' });
      updateBlock(blockId, { content: text });
      return;
    }

    // @ mention trigger
    if (text === '@') {
      setMentionMenu({ blockId, query: '' });
      updateBlock(blockId, { content: text });
      return;
    }

    // # hashtag trigger
    if (text === '#') {
      setHashtagMenu({ blockId, query: '' });
      updateBlock(blockId, { content: text });
      return;
    }

    // Slash menu query update
    if (slashMenu?.blockId === blockId && text.startsWith('/')) {
      setSlashMenu({ blockId, query: text.slice(1) });
      updateBlock(blockId, { content: text });
      return;
    }

    // Mention menu query update
    if (mentionMenu?.blockId === blockId && text.startsWith('@')) {
      setMentionMenu({ blockId, query: text.slice(1) });
      updateBlock(blockId, { content: text });
      return;
    }

    // Hashtag menu query update
    if (hashtagMenu?.blockId === blockId && text.startsWith('#')) {
      setHashtagMenu({ blockId, query: text.slice(1) });
      updateBlock(blockId, { content: text });
      return;
    }

    // Close menus when trigger character is removed
    if (slashMenu?.blockId === blockId && !text.startsWith('/')) setSlashMenu(null);
    if (mentionMenu?.blockId === blockId && !text.startsWith('@')) setMentionMenu(null);
    if (hashtagMenu?.blockId === blockId && !text.startsWith('#')) setHashtagMenu(null);

    // Detect prefix shortcuts (# heading, - bullet, etc.)
    const prefixMatch = detectBlockPrefix(text);
    if (prefixMatch) {
      updateBlock(blockId, { type: prefixMatch.type, content: prefixMatch.remaining });
      focusBlock(blockId, prefixMatch.remaining.length);
      return;
    }

    updateBlock(blockId, { content: text });
  }, [updateBlock, focusBlock, slashMenu, mentionMenu, hashtagMenu]);

  // ============================================================
  // SLASH SELECT — CRITICAL FIX: save blockId before closing menu
  // ============================================================
  const handleSlashSelect = useCallback((type: BlockType) => {
    // Save blockId FIRST before any state changes
    const blockId = slashMenu?.blockId;
    if (!blockId) return;

    const template = BLOCK_TEMPLATES[type];
    const config = BLOCK_CONFIG[type] || BLOCK_CONFIG.text;
    
    // Close menu FIRST
    setSlashMenu(null);

    if (type === 'divider') {
      updateBlock(blockId, { type: 'divider', content: '' });
      addBlockAfter(blockId);
    } else {
      // Initialize structured blocks with an empty, editable data source rather
      // than sample rows or a non-editable preview.
      const structuredDefault = type === 'table' || type === 'chart' ? createBlock(type) : null;
      updateBlock(blockId, {
        type,
        content: '',
        ...template?.extra,
        ...(structuredDefault?.tableData ? { tableData: structuredDefault.tableData } : {}),
        ...(type === 'chart' ? { chartType: structuredDefault?.chartType || 'bar' } : {}),
      });
      if (['image', 'bookmark', 'video', 'table', 'chart', 'equation', 'ai-generated', 'code', 'toggle', 'callout'].includes(type)) {
        setTimeout(() => addBlockAfter(blockId, 'text', ''), 50);
      }
      focusBlock(blockId, 0);
    }
    toast.success(`✅ ${config.icon} ${type} block added`);
  }, [slashMenu, updateBlock, addBlockAfter, focusBlock]);

  // ============================================================
  // @ MENTION SELECT — CRITICAL FIX: save blockId before closing
  // ============================================================
  // Pending AI action — stores which AI action to trigger after user types their question
  const [pendingAI, setPendingAI] = useState<{ blockId: string; actionId: string; label: string } | null>(null);

  // Run AI with the user's typed question
  const runAIOnBlock = useCallback(async (blockId: string, actionId: string, userQuestion: string) => {
    const selectedItem = MENTION_ITEMS.find(m => m.id === actionId);
    const actionLabel = selectedItem?.label || 'AI';

    updateBlock(blockId, { content: `⏳ ${actionLabel} soch raha hai...`, type: 'ai-generated' });
    setAiLoadingBlock(blockId);
    toast.info(`🧠 ${actionLabel} call ho raha hai...`);

    try {
      const { aiOrchestrator } = await import('@/agents/orchestrator');

      const agentMap: Record<string, AgentType> = {
        'ai-teacher': 'teacher', 'ai-notes': 'notes', 'ai-quiz': 'quiz',
        'ai-flashcards': 'quiz', 'ai-revision': 'revision',
        'ai-summarize': 'notes', 'ai-translate': 'teacher', 'ai-explain': 'teacher',
      };
      const agentType = agentMap[actionId] || 'teacher';

      // Use user's question! Not generic prompt
      const promptMap: Record<string, string> = {
        'ai-teacher': `Explain this in Hindi+English (Hinglish) with examples and exam tips: ${userQuestion}`,
        'ai-notes': `Create detailed study notes in Hinglish for: ${userQuestion}`,
        'ai-quiz': `Generate 5 MCQ quiz questions in Hinglish about: ${userQuestion}`,
        'ai-flashcards': `Create 5 flashcards in Hinglish for revision: ${userQuestion}`,
        'ai-revision': `Quick revision notes in Hinglish with key formulas: ${userQuestion}`,
        'ai-summarize': `Summarize in 5-7 bullet points (Hinglish): ${userQuestion}`,
        'ai-translate': `Translate this to Hindi (if English) or English (if Hindi): ${userQuestion}`,
        'ai-explain': `Explain like I am 5 years old in Hinglish with fun examples: ${userQuestion}`,
      };

      const prompt = promptMap[actionId] || `Explain in Hinglish: ${userQuestion}`;
      const response = await aiOrchestrator.chat(prompt, agentType);

      if (response?.content) {
        const formattedContent = response.content.replace(/^##\s/gm, '').replace(/^###\s/gm, '').trim();
        updateBlock(blockId, { content: formattedContent, type: 'ai-generated', aiPrompt: prompt, aiModel: agentType });
        setAiLoadingBlock(null);
        setPendingAI(null);
        setTimeout(() => addBlockAfter(blockId), 100);
        toast.success(`✅ ${actionLabel} ne response diya!`);
      } else {
        updateBlock(blockId, { content: '⚠️ AI ne koi response nahi diya. Dobara try karo!', type: 'text' });
        setAiLoadingBlock(null);
        setPendingAI(null);
      }
    } catch (err) {
      console.error('AI error:', err);
      updateBlock(blockId, { content: '⚠️ AI response fail. Dobara try karo!', type: 'text' });
      setAiLoadingBlock(null);
      setPendingAI(null);
      toast.error('❌ AI call fail ho gaya');
    }
  }, [updateBlock, addBlockAfter]);

  const handleMentionSelect = useCallback(async (item: string) => {
    const blockId = mentionMenu?.blockId;
    if (!blockId) return;

    // Close menu FIRST
    setMentionMenu(null);

    // AI actions — DON'T auto-trigger! Let user type their question first
    if (item.startsWith('ai-')) {
      const selectedItem = MENTION_ITEMS.find(m => m.id === item);
      const actionLabel = selectedItem?.label || 'AI';
      const actionEmoji = selectedItem?.icon || '🧠';

      // Insert AI label and let user type their question
      updateBlock(blockId, { content: `${actionEmoji} ${actionLabel} → `, type: 'text' });
      setPendingAI({ blockId, actionId: item, label: actionLabel });
      // Mobile: longer delay to let keyboard settle
      setTimeout(() => focusBlock(blockId), isMobile ? 300 : 50);
      toast(`Type your question, then press Ctrl+Enter to generate ✨`, {
        description: `${actionLabel} ready hai — apna sawaal likho!`,
        duration: 5000,
      });
    } else if (item === 'date') {
      const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      updateBlock(blockId, { content: `📅 ${dateStr}` });
      focusBlock(blockId);
    } else if (item === 'page') {
      updateBlock(blockId, { content: '📄 [Page link]', type: 'bookmark' });
      focusBlock(blockId);
    } else if (item === 'template') {
      updateBlock(blockId, { content: '## 📋 Note Template\n\n### Topic\n\n### Key Points\n- \n- \n- \n\n### Formulas\n\n### Summary', type: 'callout', emoji: '📋' });
      focusBlock(blockId);
    }
  }, [mentionMenu, updateBlock, focusBlock, isMobile]);

  // ============================================================
  // # HASHTAG SELECT — CRITICAL FIX: was referencing mentionMenu!
  // ============================================================
  const handleHashtagSelect = useCallback((itemId: string) => {
    const blockId = hashtagMenu?.blockId;
    if (!blockId) return;

    setHashtagMenu(null);
    
    const tagItem = HASHTAG_ITEMS.find(h => h.id === itemId);
    if (tagItem) {
      const currentBlocks = blocksRef.current;
      const block = currentBlocks.find(b => b.id === blockId);
      const newContent = (block?.content || '#').replace(/#$/, `#${tagItem.id} `);
      updateBlock(blockId, { content: newContent });
      focusBlock(blockId, newContent.length);
      toast.success(`${tagItem.icon} #${tagItem.id} tag added!`);
    }
  }, [hashtagMenu, updateBlock, focusBlock]);

  // ============================================================
  // KEYBOARD HANDLING
  // ============================================================
  const handleKeyDown = useCallback((blockId: string, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const currentBlocks = blocksRef.current;
    const block = currentBlocks.find(b => b.id === blockId);
    if (!block) return;

    // If slash/mention/hashtag menu is open, let keyboard navigate menu
    if (slashMenu?.blockId === blockId || mentionMenu?.blockId === blockId || hashtagMenu?.blockId === blockId) {
      if (e.key === 'Escape') { setSlashMenu(null); setMentionMenu(null); setHashtagMenu(null); e.preventDefault(); }
      return;
    }

    // Ctrl+Enter or Cmd+Enter: Trigger pending AI action
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && pendingAI?.blockId === blockId) {
      e.preventDefault();
      const question = block.content.replace(/^[^\s]+\s+[^\s]+\s*→\s*/, '').trim();
      if (question) {
        runAIOnBlock(blockId, pendingAI.actionId, question);
      } else {
        toast.error('Pehle apna sawaal type karo!');
      }
      return;
    }

    // Regular Enter on a block with pending AI — trigger AI (user finished typing question)
    if (e.key === 'Enter' && !e.shiftKey && pendingAI?.blockId === blockId) {
      e.preventDefault();
      const question = block.content.replace(/^[^\s]+\s+[^\s]+\s*→\s*/, '').trim();
      if (question) {
        runAIOnBlock(blockId, pendingAI.actionId, question);
      } else {
        // No question typed yet — just create new block as normal
        setPendingAI(null);
        // Fall through to normal Enter handling below
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const el = e.currentTarget;
      const cursorPos = el.selectionStart;
      const before = block.content.slice(0, cursorPos);
      const after = block.content.slice(cursorPos);

      if (!block.content.trim() && ['bullet', 'numbered', 'todo'].includes(block.type)) {
        updateBlock(blockId, { type: 'text' }); return;
      }

      updateBlock(blockId, { content: before });
      const nextType = ['bullet', 'numbered', 'todo'].includes(block.type) ? block.type : 'text';
      addBlockAfter(blockId, nextType, after);
    }

    if (e.key === 'Backspace' && e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === 0) {
      if (block.type !== 'text') { e.preventDefault(); updateBlock(blockId, { type: 'text' }); return; }
      const idx = currentBlocks.findIndex(b => b.id === blockId);
      if (idx > 0) {
        e.preventDefault();
        const prev = currentBlocks[idx - 1];
        if (prev.type === 'divider') { removeBlock(prev.id); return; }
        const mergePos = prev.content.length;
        updateBlock(prev.id, { content: prev.content + block.content });
        removeBlock(blockId);
        focusBlock(prev.id, mergePos);
      }
    }

    if (e.key === 'ArrowUp' && e.currentTarget.selectionStart === 0) {
      const idx = currentBlocks.findIndex(b => b.id === blockId);
      if (idx > 0) { e.preventDefault(); focusBlock(currentBlocks[idx - 1].id, currentBlocks[idx - 1].content.length); }
    }
    if (e.key === 'ArrowDown' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
      const idx = currentBlocks.findIndex(b => b.id === blockId);
      if (idx < currentBlocks.length - 1) { e.preventDefault(); focusBlock(currentBlocks[idx + 1].id, 0); }
    }
    if (e.key === 'Tab' && ['bullet', 'numbered', 'todo'].includes(block.type)) {
      e.preventDefault();
      const indent = block.indent || 0;
      updateBlock(blockId, { indent: e.shiftKey ? Math.max(0, indent - 1) : Math.min(3, indent + 1) });
    }
  }, [slashMenu, mentionMenu, hashtagMenu, pendingAI, runAIOnBlock, updateBlock, addBlockAfter, removeBlock, focusBlock]);

  // Paste handling
  const handlePaste = useCallback((blockId: string, e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    const lines = text.replace(/\r/g, '').split('\n');
    if (lines.length <= 1) {
      const el = e.currentTarget as HTMLTextAreaElement;
      const start = el.selectionStart; const end = el.selectionEnd;
      const block = blocksRef.current.find(b => b.id === blockId);
      if (!block) return;
      updateBlock(blockId, { content: block.content.slice(0, start) + text + block.content.slice(end) });
      setTimeout(() => focusBlock(blockId, start + text.length), 0);
      return;
    }
    const block = blocksRef.current.find(b => b.id === blockId);
    if (!block) return;
    const el = e.currentTarget as HTMLTextAreaElement;
    const before = block.content.slice(0, el.selectionStart);
    const after = block.content.slice(el.selectionEnd);
    updateBlock(blockId, { content: before + lines[0] });
    const newBlocks = lines.slice(1).map(line => { const nb = createBlock('text', line); nb.color = currentColor; return nb; });
    if (newBlocks.length > 0) newBlocks[newBlocks.length - 1].content += after;
    const idx = blocksRef.current.findIndex(b => b.id === blockId);
    const updated = [...blocksRef.current];
    updated.splice(idx + 1, 0, ...newBlocks);
    onBlocksChange(updated);
    if (newBlocks.length > 0) setTimeout(() => focusBlock(newBlocks[newBlocks.length - 1].id, newBlocks[newBlocks.length - 1].content.length), 50);
  }, [onBlocksChange, updateBlock, focusBlock, currentColor]);

  const setRef = useCallback((id: string, el: HTMLTextAreaElement | null) => {
    if (el) { inputRefs.current.set(id, el); el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
    else { inputRefs.current.delete(id); }
  }, []);

  // Filtered items
  const filteredMentions = useMemo(() => {
    if (!mentionMenu) return [];
    const q = mentionMenu.query.toLowerCase();
    if (!q) return MENTION_ITEMS;
    return MENTION_ITEMS.filter(i => i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q) || i.id.toLowerCase().includes(q));
  }, [mentionMenu]);

  const filteredHashtags = useMemo(() => {
    if (!hashtagMenu) return [];
    const q = hashtagMenu.query.toLowerCase();
    if (!q) return HASHTAG_ITEMS;
    return HASHTAG_ITEMS.filter(i => i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q) || i.id.toLowerCase().includes(q));
  }, [hashtagMenu]);

  const filteredSlashCommands = useMemo(() => {
    if (!slashMenu) return [];
    const q = slashMenu.query.toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(cmd => cmd.label.toLowerCase().includes(q) || cmd.description.toLowerCase().includes(q) || cmd.id.toLowerCase().includes(q));
  }, [slashMenu]);

  const groupedSlash = useMemo(() => {
    const groups: { category: string; commands: typeof SLASH_COMMANDS }[] = [];
    for (const cat of CATEGORY_ORDER) {
      const cmds = filteredSlashCommands.filter(c => c.category === cat);
      if (cmds.length > 0) groups.push({ category: cat, commands: cmds });
    }
    return groups;
  }, [filteredSlashCommands]);

  // ============================================================
  // PREVENT FOCUS STEALING — CRITICAL for menu clicks
  // onMouseDown + preventDefault = textarea doesn't lose focus
  // ============================================================
  const preventFocusSteal = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  }, []);

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div ref={editorRef} className="notion-editor relative" style={{ touchAction: 'manipulation' }} role="textbox" aria-label="NikNote Block Editor" aria-multiline="true">
      {/* Shortcut hints */}
      <div className={cn("flex items-center gap-2 mb-2 text-[11px] text-[color:var(--nn-text-secondary)]", isMobile ? "px-2" : "px-1")}>
        <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-[color:var(--nn-surface-secondary)] rounded text-[10px] font-mono font-semibold text-[color:var(--nn-text-secondary)]">/</kbd> Commands</span>
        <span className="text-[color:var(--nn-text-secondary)]">•</span>
        <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-blue-50 rounded text-[10px] font-mono font-semibold text-blue-500">@</kbd> AI</span>
        <span className="text-[color:var(--nn-text-secondary)]">•</span>
        <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-blue-50 rounded text-[10px] font-mono font-semibold text-blue-500">#</kbd> Tags</span>
      </div>

      {/* ===== BLOCKS ===== */}
      <div className="space-y-px">
        {blocks.map((block, idx) => {
          const config = BLOCK_CONFIG[block.type] || BLOCK_CONFIG.text;
          const indentPx = (block.indent || 0) * 24;
          const blockColor = (block.color || currentColor) as LineInkColor;
          const inkData = LINE_INK_COLORS.find(c => c.value === blockColor);
          const numberedIndex = block.type === 'numbered' ? consecutiveNumberedIndex(blocks, idx) : 0;
          const isFocused = focusedBlockId === block.id;
          const isTyping = typingBlockId === block.id;

          if (block.type === 'divider') {
            return (
              <div key={block.id} className="group relative py-2 px-3">
                <div className="flex items-center gap-2">
                  <hr className="flex-1 border-t border-[color:var(--nn-border)]" />
                  <button onClick={() => removeBlock(block.id)} className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-red-50 transition-all" style={{ touchAction: 'manipulation', cursor: 'pointer' }}>
                    <Trash2 className="w-3 h-3 text-[color:var(--nn-text-secondary)]" />
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div key={block.id} data-block-id={block.id} data-block-type={block.type}>
              <div
                className={cn("nn-block-row group relative flex items-start gap-0 rounded-lg transition-colors duration-150", isMobile ? "min-h-[48px] py-2 px-2" : "min-h-[28px] py-1 px-1", isFocused && "bg-blue-50/30")}
                style={{ paddingLeft: indentPx + (isMobile ? 8 : 4), touchAction: 'manipulation' }}
                onClick={() => setFocusedBlockId(block.id)}
                onContextMenu={(e) => handleContextMenu(e, block.id)}
              >
                {/* Color dot */}
                <div className={cn("nn-block-color flex items-center gap-0 flex-shrink-0 mt-1", isMobile ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
                  <button
                    onMouseDown={preventFocusSteal}
                    onClick={(e) => { e.stopPropagation(); setShowInlineColor(showInlineColor === block.id ? null : block.id); }}
                    aria-label="Change block ink" title="Change block ink"
                    aria-expanded={showInlineColor === block.id}
                    className={cn("rounded-md active:bg-[color:var(--nn-surface-secondary)] transition-colors", isMobile ? "inline-flex h-11 w-11 items-center justify-center" : "p-1")}
                    style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
                  >
                    <div className="w-3 h-3 rounded-full border border-[color:var(--nn-border)] shadow-sm" style={{ backgroundColor: inkData?.hex || '#1a1a2e' }} />
                  </button>
                </div>

                {/* Block prefix */}
                <div className="nn-block-prefix flex items-center justify-center w-6 flex-shrink-0 mt-1">
                  {block.type === 'todo' ? (
                    <Button variant="ghost" size="icon" aria-label={`Complete ${block.content || 'task'}`} aria-pressed={Boolean(block.checked)} onMouseDown={preventFocusSteal} onClick={() => updateBlock(block.id, { checked: !block.checked })} className="flex items-center justify-center active:scale-90 transition-transform" style={{ touchAction: 'manipulation', cursor: 'pointer' }} tabIndex={-1}>
                      <div className={cn("w-[18px] h-[18px] rounded-md border-2 transition-colors flex items-center justify-center", block.checked ? "bg-primary border-primary text-primary-foreground" : "border-gray-300")}>{block.checked && <Check className="w-3 h-3" />}</div>
                    </Button>
                  ) : block.type === 'toggle' ? (
                    <button onMouseDown={preventFocusSteal} onClick={() => updateBlock(block.id, { collapsed: !block.collapsed })} className="hover:bg-[color:var(--nn-surface-secondary)] rounded p-0.5 active:scale-90 transition-transform" style={{ touchAction: 'manipulation', cursor: 'pointer' }} tabIndex={-1}>
                      <div style={{ transform: block.collapsed ? 'rotate(0deg)' : 'rotate(90deg)', transition: 'transform 0.15s' }}><ChevronRight className="w-3.5 h-3.5 text-[color:var(--nn-text-secondary)]" /></div>
                    </button>
                  ) : block.type === 'bullet' ? <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--nn-surface-secondary)]0" />
                  : block.type === 'numbered' ? <span className="text-[11px] text-[color:var(--nn-text-secondary)] font-medium">{numberedIndex}.</span>
                  : block.type === 'quote' ? <div className="flex items-stretch h-5 mr-1"><div className="w-[3px] rounded-full bg-blue-400" /></div>
                  : block.type === 'callout' ? <span className="text-sm">{block.emoji || '💡'}</span>
                  : block.type === 'ai-generated' ? <span className="text-sm">✨</span>
                  : null}
                </div>

                {/* Content */}
                <div className="flex-1 relative min-w-0">
                  {isTyping && <div className="absolute -top-1 -right-1 z-10"><div className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: inkData?.hex || '#1F5FC4' }} /></div>}

                  {!['table', 'chart'].includes(block.type) && (
                  <textarea
                    ref={(el) => setRef(block.id, el)}
                    value={block.content}
                    onChange={(e) => { handleTextChange(block.id, e.target.value); const t = e.target; t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }}
                    onKeyDown={(e) => handleKeyDown(block.id, e)}
                    onPaste={(e) => handlePaste(block.id, e)}
                    onFocus={() => setFocusedBlockId(block.id)}
                    onClick={(e) => { e.stopPropagation(); setFocusedBlockId(block.id); }}
                    placeholder={isMobile && block.type === 'text' ? 'Write here…' : block.type === 'text' ? (textPlaceholder || config.placeholder) : config.placeholder}
                    rows={1}
                    className={cn("flex-1 bg-transparent border-0 outline-none resize-none py-1 px-1 leading-relaxed w-full overflow-hidden", isMobile ? "min-h-[48px] text-[16px] py-3 px-2 leading-7 text-[color:var(--nn-text-primary)]" : "text-sm text-[color:var(--nn-text-primary)]", block.checked && "line-through text-[color:var(--nn-text-secondary)]", config.textClass)}
                    style={{ fontFamily: blockEditorFontFamily(settings?.font, settings?.customStyle?.baseFont), color: inkData?.hex || '#111827', caretColor: '#1F5FC4', WebkitUserSelect: 'text', userSelect: 'text', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
                    autoComplete="off" autoCorrect="on" autoCapitalize="sentences" spellCheck={true}
                  />
                  )}

                  {/* Block previews */}
                  {block.type === 'code' && block.content && <div className="mt-1 p-3 rounded-xl bg-gray-900 text-green-400 font-mono text-[11px] max-w-sm overflow-x-auto"><pre className="whitespace-pre-wrap">{block.content}</pre></div>}
                  {block.type === 'equation' && block.content && <div className="mt-1 p-2 rounded-xl bg-blue-50 border border-blue-200 font-mono text-xs text-blue-800">{block.content}</div>}
                  {block.type === 'bookmark' && (block.url || block.content) && <div className="mt-1 p-2.5 rounded-xl border border-[color:var(--nn-border)] bg-[color:var(--nn-surface-secondary)] max-w-sm"><div className="text-[12px] font-medium text-[color:var(--nn-action-primary)] truncate">{block.content || 'Bookmark'}</div>{block.url && <div className="text-[10px] text-[color:var(--nn-text-secondary)] truncate">🔗 {block.url}</div>}</div>}
                  {block.type === 'sketch' && (
                    <SketchPad
                      value={block.sketch}
                      onChange={(sketch) => updateBlock(block.id, { sketch })}
                      className="mt-1"
                    />
                  )}
                  {block.type === 'sticky' && (
                    <div
                      className="nn-block-sticky mt-1"
                      style={{
                        background: STICKY_TONES.find((t) => t.id === (block.sticky?.tone ?? 'sun'))?.fill,
                        color: STICKY_TONES.find((t) => t.id === (block.sticky?.tone ?? 'sun'))?.ink,
                      }}
                    >
                      <span className="nn-block-sticky-pin" aria-hidden>📌</span>
                      <span>{block.content || 'A pinned thought'}</span>
                    </div>
                  )}
                  {block.type === 'table' && <EditableBlockTable data={block.tableData || { headers: ['Column 1', 'Column 2'], rows: [], colCount: 2 }} onChange={(tableData) => updateBlock(block.id, { tableData })} />}
                  {block.type === 'chart' && <DataChartBlock block={block} onChange={(patch) => updateBlock(block.id, patch)} />}
                  {block.type === 'image' && block.url && (
                    <figure className="nn-editor-image mt-1 max-w-sm overflow-hidden rounded-xl border border-[color:var(--nn-border)] bg-[color:var(--nn-surface)]">
                      <img src={block.url} alt={block.content || block.caption || 'Note image'} className="max-h-64 w-full object-contain" loading="lazy" />
                      {block.caption && <figcaption className="px-3 py-2 text-xs text-[color:var(--nn-text-secondary)]">{block.caption}</figcaption>}
                    </figure>
                  )}
                  
                  {/* AI Generated block — PREMIUM styled */}
                  {block.type === 'ai-generated' && block.content && block.content.startsWith('⏳') && (
                    <div className="ai-response-box mt-2 rounded-2xl overflow-hidden">
                      <div className="ai-response-header flex items-center gap-2.5 px-4 py-3">
                        <div className="ai-badge w-6 h-6 rounded-lg flex items-center justify-center text-white text-[10px] font-bold">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        </div>
                        <div className="flex-1">
                          <span className="ai-loading-pulse text-[13px] font-semibold text-blue-700">{block.content.replace('⏳ ', '')}</span>
                        </div>
                      </div>
                      <div className="px-4 py-5 flex items-center gap-3">
                        <div className="flex gap-1">
                          <div className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                          <div className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                          <div className="w-2 h-2 rounded-full bg-pink-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                        </div>
                        <span className="text-[12px] text-[color:var(--nn-text-secondary)]">AI apna jaadu kar raha hai ✨</span>
                      </div>
                    </div>
                  )}
                  {block.type === 'ai-generated' && block.content && !block.content.startsWith('⏳') && (
                    <div className="ai-response-box mt-2 rounded-2xl overflow-hidden">
                      <div className="ai-response-header flex items-center gap-2.5 px-4 py-2.5">
                        <div className="ai-badge w-6 h-6 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shadow-sm">✨</div>
                        <div className="flex-1 min-w-0">
                          <span className="text-[12px] font-bold text-blue-700">AI Response</span>
                          {block.aiModel && <span className="text-[10px] text-blue-400 ml-1.5">• {block.aiModel}</span>}
                        </div>
                        <div className="flex items-center gap-1">
                      <button onMouseDown={preventFocusSteal} onClick={() => { try { navigator.clipboard.writeText(block.content).catch(() => {}); toast.success('Copied! 📋'); } catch { const ta = document.createElement('textarea'); ta.value = block.content; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); toast.success('Copied! 📋'); } }} className="ai-action-btn p-1.5 rounded-lg" style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }} title="Copy"><Copy className="w-3.5 h-3.5 text-blue-400" /></button>
                          <button onMouseDown={preventFocusSteal} onClick={() => { updateBlock(block.id, { type: 'text' }); toast.success('Text block mein convert ho gaya'); }} className="ai-action-btn p-1.5 rounded-lg" style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }} title="Convert to text"><X className="w-3.5 h-3.5 text-blue-400" /></button>
                        </div>
                      </div>
                      <div className="ai-response-content px-4 py-3 text-[14px] text-[color:var(--nn-text-primary)] leading-relaxed whitespace-pre-wrap">
                        {block.content.split('\n').map((line, i) => {
                          if (line.startsWith('**') && line.endsWith('**')) return <p key={i} className="font-bold text-[15px] mt-3 mb-1 text-[color:var(--nn-text-primary)]">{line.replace(/\*\*/g, '')}</p>;
                          if (line.startsWith('### ')) return <h4 key={i} className="font-bold text-[14px] mt-3 mb-1 text-blue-900">{line.replace(/^###\s/, '')}</h4>;
                          if (line.startsWith('## ')) return <h3 key={i} className="font-bold text-[15px] mt-3 mb-1 text-blue-900">{line.replace(/^##\s/, '')}</h3>;
                          if (line.startsWith('- **') || line.startsWith('- ')) {
                            const text = line.replace(/^[-•]\s/, '');
                            const parts = text.split(/\*\*/);
                            return (
                              <div key={i} className="flex gap-2.5 ml-0.5 mt-1.5 items-start">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0 mt-2" />
                                <span className="flex-1">{parts.map((part, pi) => pi % 2 === 1 ? <strong key={pi} className="text-[color:var(--nn-text-primary)]">{part}</strong> : <span key={pi}>{part}</span>)}</span>
                              </div>
                            );
                          }
                          if (/^\d+\.\s/.test(line)) return <p key={i} className="ml-5 mt-1 text-[color:var(--nn-text-primary)]">{line}</p>;
                          if (!line.trim()) return <div key={i} className="h-2" />;
                          return <p key={i} className="mt-1 text-[color:var(--nn-text-primary)]">{line}</p>;
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Delete */}
                <div className={cn("nn-block-delete flex items-center flex-shrink-0 mt-1", isMobile ? "opacity-40" : "opacity-0 group-hover:opacity-100")}>
                  <button onMouseDown={preventFocusSteal} onClick={(e) => { e.stopPropagation(); removeBlock(block.id); }} aria-label="Delete block" title="Delete block" className="p-1.5 rounded-lg active:bg-red-50 transition-colors" style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}><Trash2 className="w-3.5 h-3.5 text-[color:var(--nn-text-secondary)]" /></button>
                </div>

                {/* Inline color picker */}
                {showInlineColor === block.id && (
                  <div data-inline-color className="absolute left-4 top-full mt-1 z-50 bg-[color:var(--nn-surface)] rounded-xl border border-[color:var(--nn-border)] shadow-xl p-2 flex gap-1 flex-wrap max-w-[240px]" style={{ touchAction: 'manipulation' }}>
                    {LINE_INK_COLORS.map((ink) => (
                      <button
                        key={ink.value}
                        type="button"
                        onMouseDown={preventFocusSteal}
                        onClick={() => { updateBlock(block.id, { color: ink.value }); onColorChange?.(ink.value); setShowInlineColor(null); }}
                        aria-label={`Set block ink to ${ink.label}`}
                        aria-pressed={blockColor === ink.value}
                        className={cn("rounded-full border-2 transition-transform active:scale-110", isMobile ? "h-11 w-11" : "h-7 w-7", blockColor === ink.value ? "border-blue-500 scale-110 ring-2 ring-blue-200" : "border-transparent")}
                        style={{ backgroundColor: ink.hex, touchAction: 'manipulation', cursor: 'pointer' }}
                        title={ink.label}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Pending AI Generate Button — shows after user types @ AI and their question */}
              {pendingAI?.blockId === block.id && (
                <div className="flex items-center gap-2 ml-10 my-1">
                  <button
                    onClick={() => {
                      const question = block.content.replace(/^[^\s]+\s+[^\s]+\s*→\s*/, '').trim();
                      if (question) {
                        runAIOnBlock(block.id, pendingAI.actionId, question);
                      } else {
                        toast.error('Pehle apna sawaal likho!');
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-primary to-accent text-white text-xs font-semibold shadow-md hover:shadow-lg active:scale-95 transition-all"
                    style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate ✨
                  </button>
                  <span className="text-[10px] text-[color:var(--nn-text-secondary)]">ya Ctrl+Enter dabao</span>
                  <button
                    onClick={() => { setPendingAI(null); updateBlock(block.id, { content: block.content.replace(/^[^\s]+\s+[^\s]+\s*→\s*/, '') }); }}
                    className="text-[10px] text-[color:var(--nn-text-secondary)] hover:text-red-500 ml-2"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add block */}
      <Button variant="ghost" onClick={() => { const last = blocks[blocks.length - 1]; if (last) addBlockAfter(last.id); }} className={cn("nn-add-block", isMobile ? "w-full justify-start text-muted-foreground" : "w-full justify-start text-muted-foreground text-xs")}>
        <Plus className="w-4 h-4" /><span>{isMobile ? 'Add a line' : 'Add a block'}</span>
      </Button>

      {/* ===== SLASH COMMAND MENU ===== */}
      {slashMenu && groupedSlash.length > 0 && (
        <div data-menu-popup role="listbox" aria-label="Block type commands" className="fixed z-[9999] w-[280px] max-h-[350px] overflow-y-auto rounded-xl border border-[color:var(--nn-border)] bg-[color:var(--nn-surface)] shadow-2xl"
          style={{
            bottom: isMobile ? '60px' : undefined,
            top: isMobile ? undefined : Math.max(60, Math.min(window.innerHeight * 0.2, window.innerHeight - 400)),
            left: Math.max(8, Math.min(20, window.innerWidth - 290)),
            touchAction: 'manipulation',
          }}
        >
          <div className="sticky top-0 bg-[color:var(--nn-surface)] px-3 py-2 border-b border-[color:var(--nn-border)] flex items-center gap-2 z-10">
            <Slash className="w-3.5 h-3.5 text-blue-500" />
            <span className="text-[11px] font-bold text-[color:var(--nn-text-secondary)] uppercase tracking-wider">Block Types</span>
            {slashMenu.query && <span className="text-[10px] text-blue-500 font-mono">/{slashMenu.query}</span>}
            <kbd className="ml-auto text-[9px] font-mono text-[color:var(--nn-text-secondary)] bg-[color:var(--nn-surface-secondary)] px-1.5 py-0.5 rounded">ESC</kbd>
          </div>
          {groupedSlash.map((group) => {
            const catInfo = CATEGORY_LABELS[group.category] || { label: group.category, emoji: '📦' };
            return (
              <div key={group.category}>
                <div className="px-3 py-1 text-[9px] font-bold text-[color:var(--nn-text-secondary)] uppercase tracking-wider">{catInfo.emoji} {catInfo.label}</div>
                {group.commands.map((cmd) => (
                  <button key={cmd.id}
                    type="button"
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => handleSlashSelect(cmd.id)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-blue-50 active:bg-blue-100 transition-colors"
                    style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
                  >
                    <div className="w-7 h-7 rounded-lg bg-[color:var(--nn-surface-secondary)] flex items-center justify-center flex-shrink-0 text-sm">{cmd.icon}</div>
                    <div className="flex-1 min-w-0"><div className="text-[13px] font-medium truncate">{cmd.label}</div><div className="text-[10px] text-[color:var(--nn-text-secondary)] truncate">{cmd.description}</div></div>
                    {cmd.shortcut && <kbd className="text-[9px] font-mono text-[color:var(--nn-text-secondary)] bg-[color:var(--nn-surface-secondary)] px-1 py-0.5 rounded">{cmd.shortcut}</kbd>}
                  </button>
                ))}
                <div className="h-px bg-[color:var(--nn-surface-secondary)] my-1 mx-3" />
              </div>
            );
          })}
        </div>
      )}

      {/* ===== @ MENTION MENU ===== */}
      {mentionMenu && filteredMentions.length > 0 && (
        <div data-menu-popup role="listbox" aria-label="AI actions and mentions" className="fixed z-[9999] w-[280px] max-h-[350px] overflow-y-auto rounded-xl border border-[color:var(--nn-border)] bg-[color:var(--nn-surface)] shadow-2xl"
          style={{
            bottom: isMobile ? '60px' : undefined,
            top: isMobile ? undefined : Math.max(60, Math.min(window.innerHeight * 0.2, window.innerHeight - 380)),
            left: Math.max(8, Math.min(20, window.innerWidth - 290)),
            touchAction: 'manipulation',
          }}
        >
          <div className="sticky top-0 bg-[color:var(--nn-surface)] px-3 py-2 border-b border-[color:var(--nn-border)] flex items-center gap-2 z-10">
            <AtSign className="w-3.5 h-3.5 text-blue-500" />
            <span className="text-[11px] font-bold text-[color:var(--nn-text-secondary)] uppercase tracking-wider">AI & Mentions</span>
            {mentionMenu.query && <span className="text-[10px] text-blue-500 font-mono">@{mentionMenu.query}</span>}
            <kbd className="ml-auto text-[9px] font-mono text-[color:var(--nn-text-secondary)] bg-[color:var(--nn-surface-secondary)] px-1.5 py-0.5 rounded">ESC</kbd>
          </div>
          
          {filteredMentions.filter(i => i.category === 'ai').length > 0 && (
            <div className="py-1">
              <div className="px-3 py-1 text-[9px] font-bold text-blue-500 uppercase tracking-wider">✨ AI Actions</div>
              {filteredMentions.filter(i => i.category === 'ai').map(item => (
                <button key={item.id}
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => handleMentionSelect(item.id)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-blue-50 active:bg-blue-100 transition-colors"
                  style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-base flex-shrink-0">{item.icon}</div>
                  <div className="flex-1 min-w-0"><div className="text-[13px] font-semibold text-[color:var(--nn-text-primary)]">{item.label}</div><div className="text-[11px] text-[color:var(--nn-text-secondary)]">{item.desc}</div></div>
                  <ChevronRight className="w-3.5 h-3.5 text-[color:var(--nn-text-secondary)] flex-shrink-0" />
                </button>
              ))}
            </div>
          )}
          
          {filteredMentions.filter(i => i.category === 'insert').length > 0 && (
            <div className="py-1 border-t border-[color:var(--nn-border)]">
              <div className="px-3 py-1 text-[9px] font-bold text-[color:var(--nn-text-secondary)] uppercase tracking-wider">Quick Insert</div>
              {filteredMentions.filter(i => i.category === 'insert').map(item => (
                <button key={item.id}
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => handleMentionSelect(item.id)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-[color:var(--nn-surface-secondary)] active:bg-[color:var(--nn-surface-secondary)] transition-colors"
                  style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
                >
                  <div className="w-8 h-8 rounded-lg bg-[color:var(--nn-surface-secondary)] border border-[color:var(--nn-border)] flex items-center justify-center text-base flex-shrink-0">{item.icon}</div>
                  <div className="flex-1 min-w-0"><div className="text-[13px] font-medium text-[color:var(--nn-text-primary)]">{item.label}</div><div className="text-[11px] text-[color:var(--nn-text-secondary)]">{item.desc}</div></div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== # HASHTAG MENU ===== */}
      {hashtagMenu && filteredHashtags.length > 0 && (
        <div data-menu-popup role="listbox" aria-label="Topic tags" className="fixed z-[9999] w-[280px] max-h-[350px] overflow-y-auto rounded-xl border border-[color:var(--nn-border)] bg-[color:var(--nn-surface)] shadow-2xl"
          style={{
            bottom: isMobile ? '60px' : undefined,
            top: isMobile ? undefined : Math.max(60, Math.min(window.innerHeight * 0.2, window.innerHeight - 380)),
            left: Math.max(8, Math.min(20, window.innerWidth - 290)),
            touchAction: 'manipulation',
          }}
        >
          <div className="sticky top-0 bg-[color:var(--nn-surface)] px-3 py-2 border-b border-[color:var(--nn-border)] flex items-center gap-2 z-10">
            <Hash className="w-3.5 h-3.5 text-blue-500" />
            <span className="text-[11px] font-bold text-[color:var(--nn-text-secondary)] uppercase tracking-wider">Topic Tags</span>
            {hashtagMenu.query && <span className="text-[10px] text-blue-500 font-mono">#{hashtagMenu.query}</span>}
            <kbd className="ml-auto text-[9px] font-mono text-[color:var(--nn-text-secondary)] bg-[color:var(--nn-surface-secondary)] px-1.5 py-0.5 rounded">ESC</kbd>
          </div>
          <div className="py-1">
            {filteredHashtags.map(item => (
              <button key={item.id}
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => handleHashtagSelect(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-blue-50 active:bg-blue-100 transition-colors"
                style={{ touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}
              >
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-base flex-shrink-0">{item.icon}</div>
                <div className="flex-1 min-w-0"><div className="text-[13px] font-semibold text-[color:var(--nn-text-primary)]"><span className="text-blue-400">#</span>{item.label}</div><div className="text-[11px] text-[color:var(--nn-text-secondary)]">{item.desc}</div></div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ===== BLOCK CONTEXT MENU ===== */}
      <BlockContextMenu
        isOpen={contextMenu.isOpen}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
        block={blocks.find(b => b.id === contextMenu.blockId) || null}
        position={contextMenu.position}
        onDuplicate={(id) => { duplicateBlock(id); toast.success('Block duplicated! 📋'); }}
        onDelete={(id) => { removeBlock(id); toast.success('Block deleted'); }}
        onMoveUp={(id) => { moveBlock(id, 'up'); }}
        onMoveDown={(id) => { moveBlock(id, 'down'); }}
        onConvert={(id, type) => { updateBlock(id, { type }); toast.success("Converted to " + type); }}
        onColorChange={(id, color) => { updateBlock(id, { color }); onColorChange?.(color); }}
        onAIAction={(id, action) => { onAIAction?.(action); }}
        onCopyContent={(id) => {
          const b = blocks.find(bl => bl.id === id);
          if (b) { try { navigator.clipboard.writeText(b.content).catch(() => {}); toast.success('Copied! 📋'); } catch { const ta = document.createElement('textarea'); ta.value = b.content; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); toast.success('Copied! 📋'); } }
        }}
        isPremium={false}
      />

    </div>
  );
};

NotionEditorView.displayName = 'NotionEditor';
export const NotionEditor = React.memo(NotionEditorView);
