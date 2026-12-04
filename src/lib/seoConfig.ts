// ============================================================
// NikNote — Centralized Technical SEO & Route Metadata Registry
// Single source of truth for titles, descriptions, canonicals,
// indexing directives, ViewContent classification, and sitemap.
// ============================================================

import { blogPosts, type BlogPost } from '@/content/blogPosts';
import { ALL_FEATURES, FEATURE_GROUPS } from '@/content/features';

export const CANONICAL_ORIGIN = 'https://www.niknote.online';

export type PageCategory =
  | 'home'
  | 'landing'
  | 'feature'
  | 'pricing'
  | 'b2b'
  | 'blog_index'
  | 'blog_post'
  | 'docs'
  | 'legal'
  | 'auth'
  | 'checkout'
  | 'workspace'
  | 'admin'
  | 'utility'
  | 'not_found';

export interface RouteSeoEntry {
  path: string;
  title: string;
  description: string;
  canonicalPath: string;
  robots: 'index, follow' | 'noindex, follow' | 'noindex, nofollow';
  pageType: PageCategory;
  /** Include in public sitemap.xml */
  inSitemap: boolean;
  /** Fire Meta Pixel ViewContent when visited (with marketing consent) */
  trackViewContent?: boolean;
  /** Optional verified modification date (YYYY-MM-DD) — never fabricated */
  lastmod?: string;
}

export const PUBLIC_INDEXABLE_ROUTES: RouteSeoEntry[] = [
  {
    path: '/',
    title: 'Text to Handwriting Converter, PDF Tools & AI Study | NikNote',
    description:
      'Turn typed text into handwriting and export a PDF. Edit and convert PDFs on-device, turn a chapter into a narrated study video, and keep notes, tasks, focus sessions and habits in one browser workspace.',
    canonicalPath: '/',
    robots: 'index, follow',
    pageType: 'home',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/landing',
    title: 'NikNote Features: Handwriting, AI Study & PDF Tools',
    description:
      'Explore NikNote’s handwriting studio, Hindi-English AI study tools, flashcards, OCR and PDF editing in one browser-based workspace.',
    canonicalPath: '/landing',
    robots: 'index, follow',
    pageType: 'landing',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    // THE FEATURE INDEX.
    //
    // Before this page existed the site described one feature well and the
    // rest not at all: someone searching for "PDF to video", "compress PDF to
    // 2 MB", "merge PDF online" or "habit tracker for students" landed on
    // nothing, even though every one of those tools ships. A description that
    // names the categories is what lets those queries match a real page
    // instead of our homepage's handwriting paragraph.
    path: '/features',
    title: 'All NikNote Features: Handwriting, PDF Tools & AI Study Video',
    description:
      'Every tool in one place: text-to-handwriting, PDF editor and converter, AI-generated study video with narration, OCR scanning, flashcards, tasks, calendar, focus timer, habits and budgets.',
    canonicalPath: '/features',
    robots: 'index, follow',
    pageType: 'landing',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/ai',
    title: 'AI Study Assistant in Hindi & English | NikNote',
    description:
      'Ask study questions in Hindi, English or Hinglish. Get explanations and create notes, quizzes and flashcards with NikAI.',
    canonicalPath: '/ai',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/ai-solver',
    title: 'Step-by-Step AI Study Solver | Maths & Science | NikNote',
    description:
      'Work through maths, physics, chemistry, biology and other study questions with step-by-step explanations in Hindi or English.',
    canonicalPath: '/ai-solver',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/pdf-editor',
    title: 'Free Online PDF Editor & Annotator | NikNote',
    description:
      'Open PDFs in your browser to annotate, highlight, draw, add notes and export. Edit supported text and organize pages with NikNote.',
    canonicalPath: '/pdf-editor',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/pdf-tools',
    // "jpg to pdf" is 7.48M/mo in India (docs/SEO-KEYWORD-MAP.md §1.2) and the
    // Images → PDF panel already ships — but the old title said only "Merge,
    // Split & Compress", so the page never matched the query it can serve.
    title: 'Free PDF Tools: JPG to PDF, Merge, Split, Compress | NikNote',
    description:
      'Convert JPG and PNG images to PDF, merge or split PDFs, compress files, add page numbers and run OCR in your browser. No upload to a server.',
    canonicalPath: '/pdf-tools',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/scan-notes',
    title: 'Scan Handwritten Notes to Text | OCR | NikNote',
    description:
      'Upload or capture a note image and use OCR to turn readable printed or handwritten text into editable notes. English and Hindi support.',
    canonicalPath: '/scan-notes',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    // /study was missing from the registry entirely, which did not just mean
    // "unlisted" — an unknown path resolves to the not-found entry, so the
    // page that turns a PDF into a narrated video (the strongest thing in the
    // product) was telling crawlers it did not exist.
    path: '/study',
    title: 'PDF to Study Video With Narration & Diagrams | NikNote',
    description:
      'Turn a chapter or PDF into a narrated study video: timed scenes, a spoken script, key terms and a generated diagram for every major idea. Play, pause and scrub at your own pace.',
    canonicalPath: '/study',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/documents',
    title: 'AI PDF Summarizer for Study Notes | NikNote',
    description:
      'Review study PDFs and class handouts with NikNote Document Intelligence to extract summaries and key ideas for revision.',
    canonicalPath: '/documents',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/skills',
    title: 'AI Skill Studio — Reusable Study Prompts | NikNote',
    description:
      'Author, run and share reusable AI skills for summarising notes, building flashcards and writing practice questions. Every skill declares the tools it may use.',
    canonicalPath: '/skills',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/integrations',
    title: 'Connect GitHub, Notion, Slack & More | NikNote',
    description:
      'Connect outside tools to NikNote. GitHub works today with your own token; Notion, Slack, Gmail and Drive are listed with what is still missing.',
    canonicalPath: '/integrations',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
  },
  {
    path: '/marketplace',
    title: 'Skills, Plugins, Agents & Workflows | NikNote',
    description:
      'Browse every skill, plugin, agent and workflow NikNote ships. Unavailable entries say why instead of pretending to work.',
    canonicalPath: '/marketplace',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
  },
  {
    path: '/workflows',
    title: 'Visual AI Workflow Builder | NikNote',
    description:
      'Build AI workflows on a drag-and-drop canvas: prompts, OCR, conditions and loops, validated before a single request is sent.',
    canonicalPath: '/workflows',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/flashcards',
    title: 'Online Study Flashcards for Exam Revision | NikNote',
    description:
      'Create and review flashcards for school, college and exam topics. Use active recall to revisit key facts and concepts in NikNote.',
    canonicalPath: '/flashcards',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/habit',
    title: 'Study Habit Tracker & Pomodoro Timer | NikNote',
    description:
      'Plan study routines, track habits and focus sessions, and review your streaks with NikNote’s habit tracker.',
    canonicalPath: '/habit',
    robots: 'index, follow',
    pageType: 'feature',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/schools',
    title: 'Handwritten Worksheet Maker for Teachers | NikNote',
    description:
      'Prepare handwritten-style worksheets and export them to PDF. Try the editor free, then contact NikNote about your institution’s needs.',
    canonicalPath: '/schools',
    robots: 'index, follow',
    pageType: 'b2b',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/upgrade',
    title: 'NikNote Pricing: Free & Student Pro Plans',
    description:
      'Compare NikNote’s free features with one-time Student Pro and Premium passes: ₹49 for 7 days or ₹99 for 30 days, with no auto-renewal.',
    canonicalPath: '/upgrade',
    robots: 'index, follow',
    pageType: 'pricing',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/handbook',
    title: 'NikNote User Guide & Feature Handbook',
    description:
      'Find practical instructions for NikNote’s handwriting editor, notebooks, AI study tools, PDF utilities and settings.',
    canonicalPath: '/handbook',
    robots: 'index, follow',
    pageType: 'docs',
    inSitemap: true,
  },
  {
    path: '/blog',
    title: 'Study & Handwriting Guides — NikNote Blog',
    description:
      'Read practical guides to turning text into handwriting, organizing notes, using OCR and studying with digital flashcards.',
    canonicalPath: '/blog',
    robots: 'index, follow',
    pageType: 'blog_index',
    inSitemap: true,
    trackViewContent: true,
  },
  {
    path: '/privacy',
    title: 'Privacy Policy — How NikNote Handles Your Data',
    description:
      'Read how NikNote handles account data, notes, AI prompts, payments, analytics and your privacy choices.',
    canonicalPath: '/privacy',
    robots: 'index, follow',
    pageType: 'legal',
    inSitemap: true,
  },
  {
    path: '/terms',
    title: 'Terms of Use — NikNote Editor & Study Tools',
    description:
      'Review the terms for using NikNote: your account, the note editor, AI study tools, uploaded content, paid plans and acceptable use.',
    canonicalPath: '/terms',
    robots: 'index, follow',
    pageType: 'legal',
    inSitemap: true,
  },
  {
    path: '/refunds',
    title: 'Refund Policy — NikNote Premium Payments',
    description:
      'Review NikNote’s payment and refund information, including pricing, billing periods and how to contact support about a duplicate or failed charge.',
    canonicalPath: '/refunds',
    robots: 'index, follow',
    pageType: 'legal',
    inSitemap: true,
  },
];

/**
 * Private / utility routes. Exported so the build step can emit a real
 * `noindex` HTML document for them instead of letting them fall through to
 * the SPA shell — a fallback shell carries the homepage's `index, follow`
 * meta, which is how a private page ends up indexable by accident.
 */
export const NON_INDEXABLE_ROUTES: Record<string, Omit<RouteSeoEntry, 'path' | 'inSitemap'>> = {
  // The old marketing URL now resolves to the canonical public homepage.
  '/welcome': {
    title: 'How NikNote Works — Handwriting Notes & Study Tools',
    description: 'Explore NikNote’s handwriting editor, study features and PDF tools from the homepage.',
    canonicalPath: '/',
    robots: 'noindex, follow',
    pageType: 'landing',
  },
  // Duplicate aliases — point canonical to primary route and prevent duplicate indexing
  '/home': {
    title: 'NikNote — Handwritten Notes Workspace',
    description: 'Open your NikNote handwriting editor and study workspace.',
    canonicalPath: '/',
    robots: 'noindex, follow',
    pageType: 'home',
  },
  '/studio': {
    title: 'NikNote Studio — Handwriting Editor',
    description: 'Write and customize realistic handwritten notes in NikNote Studio.',
    canonicalPath: '/',
    robots: 'noindex, follow',
    pageType: 'workspace',
  },
  '/nikai': {
    title: 'NikAI Study Assistant — NikNote',
    description: 'NikAI study workspace for explanations, notes, and quizzes.',
    canonicalPath: '/ai',
    robots: 'noindex, follow',
    pageType: 'feature',
  },
  '/ai-workspace': {
    title: 'NikAI Workspace — NikNote',
    description: 'NikAI study workspace for explanations, notes, and quizzes.',
    canonicalPath: '/ai',
    robots: 'noindex, follow',
    pageType: 'feature',
  },
  '/agents': {
    title: 'AI Study Agents — NikNote',
    description: 'NikAI study agents for explanations, notes, and quizzes.',
    canonicalPath: '/ai',
    robots: 'noindex, follow',
    pageType: 'feature',
  },
  '/ai-classic': {
    title: 'Classic AI Assistant — NikNote',
    description: 'NikNote classic AI study assistant.',
    canonicalPath: '/ai',
    robots: 'noindex, follow',
    pageType: 'feature',
  },
  '/pdf': {
    title: 'PDF Editor — NikNote',
    description: 'Edit, annotate, and export PDFs in NikNote.',
    canonicalPath: '/pdf-editor',
    robots: 'noindex, follow',
    pageType: 'feature',
  },
  '/institutions': {
    title: 'NikNote for Institutions — Schools & Coaching Plans',
    description: 'Institutional plans for schools, colleges, and coaching centers.',
    canonicalPath: '/schools',
    robots: 'noindex, follow',
    pageType: 'b2b',
  },

  // Auth, Checkout, User-Private & Internal Admin/Utility routes — strictly noindex, nofollow
  '/login': {
    title: 'Sign In — NikNote',
    description: 'Sign in to access your synced NikNote notebooks and study tools.',
    canonicalPath: '/login',
    robots: 'noindex, nofollow',
    pageType: 'auth',
  },
  '/signup': {
    title: 'Create Account — NikNote',
    description: 'Create a NikNote account to sync notes across devices.',
    canonicalPath: '/signup',
    robots: 'noindex, nofollow',
    pageType: 'auth',
  },
  '/auth': {
    title: 'Account Access — NikNote',
    description: 'Sign in or continue to your NikNote workspace.',
    canonicalPath: '/auth',
    robots: 'noindex, nofollow',
    pageType: 'auth',
  },
  '/reset-password': {
    title: 'Reset Password — NikNote',
    description: 'Reset your NikNote account password.',
    canonicalPath: '/reset-password',
    robots: 'noindex, nofollow',
    pageType: 'auth',
  },
  '/payment': {
    title: 'Checkout — NikNote Premium',
    description: 'Complete your NikNote Student Pro or Premium subscription securely via Razorpay.',
    canonicalPath: '/upgrade',
    robots: 'noindex, nofollow',
    pageType: 'checkout',
  },
  '/donate': {
    title: 'Support NikNote',
    description: 'Support independent student tool development at NikNote.',
    canonicalPath: '/donate',
    robots: 'noindex, nofollow',
    pageType: 'checkout',
  },
  '/onboarding': {
    title: 'Welcome Setup — NikNote',
    description: 'Customize your NikNote study preferences.',
    canonicalPath: '/onboarding',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/account': {
    title: 'Account Settings — NikNote',
    description: 'Manage your NikNote profile, plan, and preferences.',
    canonicalPath: '/account',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/account-details': {
    title: 'Account Details — NikNote',
    description: 'Manage your NikNote account details.',
    canonicalPath: '/account',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/notebooks': {
    title: 'My Notebooks — NikNote',
    description: 'Your personal notebooks in NikNote.',
    canonicalPath: '/notebooks',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/notes': {
    title: 'My Notes — NikNote',
    description: 'Your saved notes in NikNote.',
    canonicalPath: '/notebooks',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/tasks': {
    title: 'Tasks — NikNote',
    description: 'Your task board in NikNote.',
    canonicalPath: '/tasks',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/calendar': {
    title: 'Calendar — NikNote',
    description: 'Your notes, tasks and focus sessions on one calendar.',
    canonicalPath: '/calendar',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/focus': {
    title: 'Focus Timer — NikNote',
    description: 'Pomodoro, countdown timer and stopwatch with real focus analytics.',
    canonicalPath: '/focus',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/shared': {
    title: 'Shared with Me — NikNote',
    description: 'Notes shared with you in NikNote.',
    canonicalPath: '/shared',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/trash': {
    title: 'Trash — NikNote',
    description: 'Deleted notes you can restore or remove permanently.',
    canonicalPath: '/trash',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/history': {
    title: 'Activity History — NikNote',
    description: 'Your recent study activity in NikNote.',
    canonicalPath: '/history',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/achievements': {
    title: 'Study Achievements — NikNote',
    description: 'Your study milestones and badges in NikNote.',
    canonicalPath: '/achievements',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/hub': {
    title: 'Tools Hub — NikNote',
    description: 'Quick access to NikNote tools and workspaces.',
    canonicalPath: '/hub',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/playground': {
    title: 'Creative Playground — NikNote',
    description: 'Arrange sticky notes, checklists and ideas on a private, locally saved creative canvas.',
    canonicalPath: '/playground',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/board': {
    title: 'Study Board — NikNote',
    description: 'Kanban-style study boards for planning tasks, deadlines and revision.',
    canonicalPath: '/board',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/money': {
    title: 'Student Budget Tracker — NikNote',
    description: 'Personal expense and budget tracker inside NikNote.',
    canonicalPath: '/money',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/routine': {
    title: 'Daily Routine Tracker — NikNote',
    description: 'Personal daily routine tracker in NikNote.',
    canonicalPath: '/habit',
    robots: 'noindex, nofollow',
    pageType: 'workspace',
  },
  '/appearance': {
    title: 'Appearance Settings — NikNote',
    description: 'Customize NikNote theme and motion settings.',
    canonicalPath: '/appearance',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/templates': {
    title: 'Note Templates — NikNote',
    description: 'Choose a note template in NikNote.',
    canonicalPath: '/templates',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/feedback': {
    title: 'Send Feedback — NikNote',
    description: 'Report bugs or request features for NikNote.',
    canonicalPath: '/feedback',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/checkup': {
    title: 'System Health Check-up — NikNote',
    description: 'Diagnostics for AI, PDF, OCR, and local storage.',
    canonicalPath: '/checkup',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/qa': {
    title: 'QA Console — NikNote',
    description: 'Internal quality assurance diagnostics.',
    canonicalPath: '/qa',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/audit': {
    title: 'Audit Reports — NikNote',
    description: 'Internal platform audit reports.',
    canonicalPath: '/audit',
    robots: 'noindex, nofollow',
    pageType: 'utility',
  },
  '/admin': {
    title: 'Admin — NikNote',
    description: 'Internal administration.',
    canonicalPath: '/admin',
    robots: 'noindex, nofollow',
    pageType: 'admin',
  },
  '/admin-login': {
    title: 'Admin Sign In — NikNote',
    description: 'Internal administration sign-in.',
    canonicalPath: '/admin-login',
    robots: 'noindex, nofollow',
    pageType: 'admin',
  },
  '/admin-panel-nikhil': {
    title: 'Admin Console — NikNote',
    description: 'Internal administration console.',
    canonicalPath: '/admin-panel-nikhil',
    robots: 'noindex, nofollow',
    pageType: 'admin',
  },
  '/admin/seo': {
    title: 'SEO Health — NikNote Admin',
    description: 'Internal search-visibility checks. Admin only.',
    canonicalPath: '/admin/seo',
    robots: 'noindex, nofollow',
    pageType: 'admin',
  },
};

const publicRouteMap = new Map<string, RouteSeoEntry>(
  PUBLIC_INDEXABLE_ROUTES.map((r) => [r.path, r]),
);

const blogMap = new Map<string, BlogPost>(blogPosts.map((p) => [p.slug, p]));

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function getCanonicalUrl(canonicalPath: string): string {
  const clean = normalizePathname(canonicalPath);
  return clean === '/' ? `${CANONICAL_ORIGIN}/` : `${CANONICAL_ORIGIN}${clean}`;
}

export function resolveRouteSeo(pathname: string): RouteSeoEntry & { blogPost?: BlogPost } {
  const clean = normalizePathname(pathname);

  const pub = publicRouteMap.get(clean);
  if (pub) return pub;

  if (clean.startsWith('/blog/')) {
    const slug = clean.slice('/blog/'.length);
    const post = blogMap.get(slug);
    if (post) {
      return {
        path: clean,
        title: `${post.title} | NikNote Blog`,
        description: post.excerpt,
        canonicalPath: `/blog/${post.slug}`,
        robots: 'index, follow',
        pageType: 'blog_post',
        inSitemap: true,
        trackViewContent: true,
        lastmod: post.date,
        blogPost: post,
      };
    }
    return {
      path: clean,
      title: 'Article Not Found — NikNote Blog',
      description: 'The requested article could not be found. Browse all study guides on the NikNote Blog.',
      canonicalPath: '/blog',
      robots: 'noindex, follow',
      pageType: 'not_found',
      inSitemap: false,
    };
  }

  if (clean === '/editor' || clean.startsWith('/editor/')) {
    return {
      path: clean,
      title: 'Notes Editor — NikNote',
      description: 'Write, format, and organize notes in your private NikNote workspace.',
      canonicalPath: '/home',
      robots: 'noindex, nofollow',
      pageType: 'workspace',
      inSitemap: false,
    };
  }

  const nonIdx = NON_INDEXABLE_ROUTES[clean];
  if (nonIdx) {
    return {
      path: clean,
      inSitemap: false,
      ...nonIdx,
    };
  }

  return {
    path: clean,
    title: 'Page Not Found — NikNote',
    description: 'The requested page is not available. Return to NikNote.',
    canonicalPath: clean,
    robots: 'noindex, nofollow',
    pageType: 'not_found',
    inSitemap: false,
  };
}

export function getAllSitemapEntries(): { loc: string; lastmod?: string }[] {
  const entries: { loc: string; lastmod?: string }[] = PUBLIC_INDEXABLE_ROUTES.filter(
    (r) => r.inSitemap && r.robots === 'index, follow',
  ).map((r) => ({
    loc: getCanonicalUrl(r.canonicalPath),
    ...(r.lastmod ? { lastmod: r.lastmod } : {}),
  }));

  for (const post of blogPosts) {
    entries.push({
      loc: getCanonicalUrl(`/blog/${post.slug}`),
      ...(post.date ? { lastmod: post.date } : {}),
    });
  }

  return entries;
}

/**
 * The feature catalogue, re-exported.
 *
 * seoConfig is the one module the build bundles to read routes, blog posts and
 * FAQ entries, so anything a build step needs from `content/features` has to
 * be reachable from here. Re-exporting beats a second esbuild entry point and
 * keeps `src/content/features.ts` a single source of truth.
 */
export { ALL_FEATURES, FEATURE_GROUPS };
