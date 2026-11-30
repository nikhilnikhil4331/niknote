// ============================================================
// Marketplace registry.
//
// Deliberately absent: ratings, install counts, review counts, download
// numbers, "verified" badges. There is no user data to base them on and
// inventing them is prohibited. Rank/order here is editorial and static.
//
// Each listing points at a real surface. `status` follows the same vocabulary
// as Connect, and the contract test enforces:
//   - available → the referenced surface route exists in the app
//   - coming_soon → non-empty blockedReason
// ============================================================

import type { IntegrationStatus } from '@/lib/connect/types';

export type ListingKind = 'skill' | 'plugin' | 'agent' | 'workflow';

export interface MarketplaceListing {
  id: string;
  name: string;
  description: string;
  kind: ListingKind;
  status: IntegrationStatus;
  /** Skill id, provider id, agent type or workflow template id — depending on kind. */
  ref: string;
  /** In-app route where the listing can be used. */
  surface: string;
  author: string;
  blockedReason?: string;
  /** Extra facts shown on the card. Only true statements about this repo. */
  tags: string[];
}

export const MARKETPLACE_LISTINGS: readonly MarketplaceListing[] = [
  // ── Skills ────────────────────────────────────────────────
  {
    id: 'skill-tldr',
    name: 'TL;DR',
    description: 'Condense a note into one sentence, five bullets and a gap list.',
    kind: 'skill',
    status: 'available',
    ref: 'tldr',
    surface: '/skills',
    author: 'NikNote',
    tags: ['built-in', 'no network'],
  },
  {
    id: 'skill-flashcard-forge',
    name: 'Flashcard Forge',
    description: 'Turn study notes into front/back cards you can review immediately.',
    kind: 'skill',
    status: 'available',
    ref: 'flashcard-forge',
    surface: '/skills',
    author: 'NikNote',
    tags: ['built-in', 'study'],
  },
  {
    id: 'skill-exam-questions',
    name: 'Exam Questions',
    description: 'Practice questions with a matching answer key and mark weights.',
    kind: 'skill',
    status: 'available',
    ref: 'exam-questions',
    surface: '/skills',
    author: 'NikNote',
    tags: ['built-in', 'study'],
  },
  {
    id: 'skill-explain-plainly',
    name: 'Explain Plainly',
    description: 'Rewrite dense text for a beginner without dropping facts.',
    kind: 'skill',
    status: 'available',
    ref: 'explain-plainly',
    surface: '/skills',
    author: 'NikNote',
    tags: ['built-in', 'language'],
  },
  {
    id: 'skill-study-plan',
    name: 'Study Plan',
    description: 'A dated schedule with checkpoints and spaced revision blocks.',
    kind: 'skill',
    status: 'available',
    ref: 'study-plan',
    surface: '/skills',
    author: 'NikNote',
    tags: ['built-in', 'productivity'],
  },
  {
    id: 'skill-citation-hunter',
    name: 'Citation Hunter',
    description: 'Flags claims that need a source and what to search for.',
    kind: 'skill',
    status: 'available',
    ref: 'citation-hunter',
    surface: '/skills',
    author: 'NikNote',
    tags: ['built-in', 'research'],
  },

  // ── Plugins ───────────────────────────────────────────────
  {
    id: 'plugin-github',
    name: 'GitHub',
    description: 'Search code, read files and open issues with your own fine-grained token.',
    kind: 'plugin',
    status: 'available',
    ref: 'github',
    surface: '/integrations',
    author: 'NikNote',
    tags: ['rest', 'bring your own token'],
  },
  {
    id: 'plugin-notion',
    name: 'Notion',
    description: 'Import pages and export finished notes as Notion pages.',
    kind: 'plugin',
    status: 'coming_soon',
    ref: 'notion',
    surface: '/integrations',
    author: 'NikNote',
    tags: ['oauth'],
    blockedReason: 'Needs a registered Notion OAuth app and a server-side token exchange.',
  },
  {
    id: 'plugin-slack',
    name: 'Slack',
    description: 'Send summaries to a channel and search workspace decisions.',
    kind: 'plugin',
    status: 'coming_soon',
    ref: 'slack',
    surface: '/integrations',
    author: 'NikNote',
    tags: ['oauth'],
    blockedReason: 'Needs a Slack app with bot scopes and an OAuth redirect.',
  },
  {
    id: 'plugin-gmail',
    name: 'Gmail',
    description: 'Read threads and draft replies without leaving the note.',
    kind: 'plugin',
    status: 'coming_soon',
    ref: 'gmail',
    surface: '/integrations',
    author: 'NikNote',
    tags: ['oauth', 'restricted scopes'],
    blockedReason: 'Restricted Gmail scopes require Google app verification and a privacy review.',
  },
  {
    id: 'plugin-mcp',
    name: 'MCP servers',
    description: 'Use any Model Context Protocol server as a tool source.',
    kind: 'plugin',
    status: 'coming_soon',
    ref: 'mcp',
    surface: '/integrations',
    author: 'NikNote',
    tags: ['mcp'],
    blockedReason: 'Browsers cannot speak stdio MCP and arbitrary remote origins would break the CSP.',
  },

  // ── Agents ────────────────────────────────────────────────
  {
    id: 'agent-teacher',
    name: 'Teacher agent',
    description: 'Explains a concept step by step, in the language the learner used.',
    kind: 'agent',
    status: 'available',
    ref: 'teacher',
    surface: '/ai',
    author: 'NikNote',
    tags: ['built-in', 'studies in Hindi + English'],
  },
  {
    id: 'agent-notes',
    name: 'Notes agent',
    description: 'Turns a topic into structured, editable notes.',
    kind: 'agent',
    status: 'available',
    ref: 'notes',
    surface: '/ai',
    author: 'NikNote',
    tags: ['built-in'],
  },
  {
    id: 'agent-quiz',
    name: 'Quiz agent',
    description: 'Writes practice questions and marks the answers.',
    kind: 'agent',
    status: 'available',
    ref: 'quiz',
    surface: '/ai',
    author: 'NikNote',
    tags: ['built-in'],
  },
  {
    id: 'agent-revision',
    name: 'Revision agent',
    description: 'Compresses a topic into a last-minute revision sheet.',
    kind: 'agent',
    status: 'available',
    ref: 'revision',
    surface: '/ai',
    author: 'NikNote',
    tags: ['built-in'],
  },
  {
    id: 'agent-planner',
    name: 'Multi-step planner',
    description: 'Chains agents and skills into a visible, ordered plan.',
    kind: 'agent',
    status: 'available',
    ref: 'planner',
    surface: '/agents/plan',
    author: 'NikNote',
    tags: ['built-in', 'deterministic'],
  },

  // ── Workflows ─────────────────────────────────────────────
  {
    id: 'workflow-pdf-to-flashcards',
    name: 'PDF → Flashcards',
    description: 'Read a PDF, extract the facts, and produce review cards.',
    kind: 'workflow',
    status: 'available',
    ref: 'pdf-to-flashcards',
    surface: '/workflows',
    author: 'NikNote',
    tags: ['template'],
  },
  {
    id: 'workflow-exam-analyzer',
    name: 'Exam Paper Analyzer',
    description: 'Break a past paper into topics, marks and recurring question shapes.',
    kind: 'workflow',
    status: 'available',
    ref: 'exam-paper-analyzer',
    surface: '/workflows',
    author: 'NikNote',
    tags: ['template'],
  },
  {
    id: 'workflow-research-summarizer',
    name: 'Research Paper Summarizer',
    description: 'Condense a paper into claims, method and limitations.',
    kind: 'workflow',
    status: 'available',
    ref: 'research-paper-summarizer',
    surface: '/workflows',
    author: 'NikNote',
    tags: ['template'],
  },
  {
    id: 'workflow-visual-workshop',
    name: 'Visual workflow builder',
    description: 'Drag nodes, wire them up, validate and run — on the engine that already ships.',
    kind: 'workflow',
    status: 'available',
    ref: 'builder',
    surface: '/workflows',
    author: 'NikNote',
    tags: ['canvas', 'no code execution'],
  },
] as const;

export const LISTING_KINDS: readonly { id: ListingKind; label: string }[] = [
  { id: 'skill', label: 'Skills' },
  { id: 'plugin', label: 'Plugins' },
  { id: 'agent', label: 'Agents' },
  { id: 'workflow', label: 'Workflows' },
] as const;
