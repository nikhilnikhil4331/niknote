// ============================================================
// NikNote — the feature catalogue
//
// ONE LIST OF EVERYTHING THE PRODUCT ACTUALLY DOES.
//
// Why this file exists: the SEO build used to describe NikNote as a
// text-to-handwriting converter with "AI study tools and PDF editing" bolted
// on. That is a fraction of the product. The PDF studio, the OCR scanner, the
// generated study video, the handwriting DNA analyser, tasks, calendar, focus
// timers, habit tracking, budgets, flashcards, templates, the workflow
// builder — none of it was named anywhere a search engine could read. A
// person looking for "PDF to video with narration" could not find us even
// though the feature has shipped and works.
//
// So the catalogue lives here, in code, not in marketing copy:
//
//   * Every entry names a route that exists (enforced by a test).
//   * Every entry says what the feature does in one sentence, in the words a
//     person would actually search for.
//   * Grouping is functional, not decorative — someone scanning the page can
//     find "PDF" or "study" without reading the whole list.
//
// seoConfig imports this to build descriptions and structured data;
// prerender.mjs turns it into a crawlable feature index; the landing page can
// render it too. Add a feature here and it becomes visible everywhere.
// ============================================================

export interface Feature {
  /** Stable id — used for anchors, structured data keys, and tests. */
  id: string;
  /** Short name as it appears in a list. Sentence case, no trailing period. */
  name: string;
  /**
   * One sentence, in search vocabulary, that says what it does and for whom.
   * This is the text that ends up in meta descriptions and JSON-LD, so it has
   * to stand alone with no surrounding context.
   */
  summary: string;
  /** Route that opens it. Must exist in seoConfig's registry (test-enforced). */
  href: string;
  /** Words and phrases a person would type when looking for this. */
  keywords: readonly string[];
}

export interface FeatureGroup {
  id: string;
  name: string;
  /** One line telling a first-time visitor what this group is for. */
  blurb: string;
  features: readonly Feature[];
}

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: 'handwriting',
    name: 'Handwriting studio',
    blurb: 'Turn typed text into handwriting you can print, submit or file.',
    features: [
      {
        id: 'text-to-handwriting',
        name: 'Text to handwriting',
        summary:
          'Paste typed text and get it rendered in real handwriting — choose the pen, paper, ink and slant, then export a print-ready PDF.',
        href: '/',
        keywords: [
          'text to handwriting',
          'handwriting converter',
          'typed to handwritten notes',
          'assignment handwriting',
        ],
      },
      {
        id: 'handwriting-styles',
        name: 'Handwriting styles and DNA',
        summary:
          'Eight handwriting personalities from Neat Student to Elegant Cursive, or scan your own writing and match its slant, pressure and spacing.',
        href: '/',
        keywords: [
          'handwriting styles',
          'handwriting font generator',
          'handwriting analysis',
          'cursive generator',
        ],
      },
      {
        id: 'paper-and-ink',
        name: 'Paper, ink and notebooks',
        summary:
          'Ruled, squared, dotted, blank and Indian exam paper, with blue, black, coral, yellow or green ink and notebook layouts that match real pages.',
        href: '/notes',
        keywords: ['ruled paper generator', 'exam paper notes', 'notebook page maker'],
      },
      {
        id: 'scan-notes',
        name: 'Scan handwriting to text',
        summary:
          'Photograph a handwritten page and get editable text back — the scan stays on your device while the text lands in your notebook.',
        href: '/scan-notes',
        keywords: ['handwriting to text', 'OCR handwriting', 'scan notes to text', 'photo to text'],
      },
    ],
  },
  {
    id: 'notes',
    name: 'Writing and notes',
    blurb: 'A real editor with notes, notebooks, templates and a canvas to doodle on.',
    features: [
      {
        id: 'notes-editor',
        name: 'Rich notes editor',
        summary:
          'Write notes with headings, lists, tables, checklists, highlights and inline marks, then file them into notebooks — all in the browser.',
        href: '/notes',
        keywords: ['online notes editor', 'rich text notes', 'notebook app', 'note taking online'],
      },
      {
        id: 'templates',
        name: 'Note templates',
        summary:
          'Start from ready-made layouts for lecture notes, lab reports, meeting minutes, revision sheets and daily journals instead of a blank page.',
        href: '/templates',
        keywords: ['note templates', 'lecture notes template', 'revision sheet template'],
      },
      {
        id: 'playground',
        name: 'Editor playground',
        summary:
          'A scratch canvas for trying layouts, sticky notes and drawing before you commit anything to a notebook.',
        href: '/playground',
        keywords: ['notes playground', 'drawing canvas', 'sticky notes board'],
      },
      {
        id: 'documents-hub',
        name: 'Document library',
        summary:
          'Every note, PDF and scan in one library, searchable, with trash and restore so nothing is lost by accident.',
        href: '/documents',
        keywords: ['document library', 'search notes', 'PDF library'],
      },
    ],
  },
  {
    id: 'pdf',
    name: 'PDF studio',
    blurb: 'Read, edit, convert and assemble PDFs on-device — nothing is uploaded.',
    features: [
      {
        id: 'pdf-editor',
        name: 'PDF editor and annotator',
        summary:
          'Open a PDF and draw, highlight, write, add shapes and sign it — annotations are stored as real PDF content you can export.',
        href: '/pdf-editor',
        keywords: ['PDF editor online', 'annotate PDF', 'sign PDF', 'highlight PDF free'],
      },
      {
        id: 'pdf-tools',
        name: 'Merge, split and rearrange',
        summary:
          'Merge several PDFs, split one into many, extract or delete pages, rotate them and add page numbers or a watermark.',
        href: '/pdf-tools',
        keywords: ['merge PDF', 'split PDF', 'delete PDF pages', 'add watermark PDF', 'rotate PDF'],
      },
      {
        id: 'pdf-convert',
        name: 'Convert PDF to Word and Excel',
        summary:
          'Turn a PDF into a real .docx with headings detected, or into a real .xlsx spreadsheet, without uploading the file anywhere.',
        href: '/pdf-tools',
        keywords: ['PDF to Word', 'PDF to Excel', 'PDF to docx', 'PDF to xlsx'],
      },
      {
        id: 'image-to-pdf',
        name: 'Images to PDF',
        summary:
          'Combine photos and scans into one PDF on A4, Letter, Legal, A5 or the image’s own size, in the order you choose.',
        href: '/pdf-tools',
        keywords: ['images to PDF', 'JPG to PDF', 'photos to PDF', 'scan to PDF'],
      },
      {
        id: 'pdf-compress',
        name: 'Compress and secure PDFs',
        summary:
          'Shrink a heavy PDF for upload limits, or password-protect it — compression and encryption both run locally in your browser.',
        href: '/pdf-tools',
        keywords: ['compress PDF', 'reduce PDF size', 'password protect PDF', 'PDF under 2MB'],
      },
      {
        id: 'pdf-text',
        name: 'Find and edit text in a PDF',
        summary:
          'Search a PDF for a word or number, jump to the page and highlight it, or replace the text without retyping the whole page.',
        href: '/pdf-editor',
        keywords: ['search text in PDF', 'edit PDF text', 'find in PDF'],
      },
    ],
  },
  {
    id: 'study',
    name: 'AI study studio',
    blurb: 'Turn a PDF or a chapter into a summary, a diagram, flashcards and a narrated video.',
    features: [
      {
        id: 'study-video',
        name: 'AI study video with narration',
        summary:
          'NikNote turns a chapter or PDF into a short narrated walkthrough — timed scenes, spoken script and a diagram per idea — you can play, pause and scrub.',
        href: '/study',
        keywords: [
          'PDF to video',
          'AI generated study video',
          'narrated study video',
          'chapter explainer video',
          'document to video',
        ],
      },
      {
        id: 'study-summary',
        name: 'Summary, key terms and study script',
        summary:
          'Get a structured summary, a list of key terms with the page they came from, and a spoken script you can read at your own pace.',
        href: '/study',
        keywords: ['PDF summariser', 'AI summary of chapter', 'key terms from PDF'],
      },
      {
        id: 'study-diagrams',
        name: 'Generated diagrams',
        summary:
          'Every major idea comes with a diagram drawn from the document’s own structure, so a process reads as a flow rather than a paragraph.',
        href: '/study',
        keywords: ['automatic diagram generator', 'AI concept map', 'study diagrams'],
      },
      {
        id: 'ai-assistant',
        name: 'AI assistant in Hindi and English',
        summary:
          'Ask a question in Hindi, English or Hinglish and get an explanation, a plan or a draft written straight into your notes.',
        href: '/ai',
        keywords: ['AI study assistant', 'Hindi AI assistant', 'Hinglish AI', 'doubt solver'],
      },
      {
        id: 'ai-solver',
        name: 'Step-by-step problem solver',
        summary:
          'Type a maths or physics problem and get worked steps you can follow, not just a final answer.',
        href: '/ai-solver',
        keywords: ['AI maths solver', 'step by step solution', 'physics problem solver'],
      },
      {
        id: 'flashcards',
        name: 'Flashcards and active recall',
        summary:
          'Turn notes into spaced flashcards with flip, shuffle and self-grading, so revision is a routine rather than a reread.',
        href: '/flashcards',
        keywords: ['flashcard maker', 'spaced repetition', 'active recall app'],
      },
      {
        id: 'study-workspace',
        name: 'Study workspace',
        summary:
          'Keep a document, its summary, its video and its flashcards side by side while you work through a chapter.',
        href: '/study',
        keywords: ['study workspace', 'reading and notes side by side'],
      },
    ],
  },
  {
    id: 'organise',
    name: 'Plan and organise',
    blurb: 'Tasks, a calendar, focus sessions and habits, all tied to your notes.',
    features: [
      {
        id: 'tasks',
        name: 'Tasks and boards',
        summary:
          'Capture tasks from a note or on their own, then drag them across a board as they move from to-do to done.',
        href: '/tasks',
        keywords: ['task app', 'kanban board', 'to do list for students'],
      },
      {
        id: 'calendar',
        name: 'Calendar and schedule',
        summary:
          'See deadlines and study sessions on a month and week view, with everything you add to a note landing on the right day.',
        href: '/calendar',
        keywords: ['student calendar', 'study planner', 'exam schedule'],
      },
      {
        id: 'focus',
        name: 'Focus timer',
        summary:
          'Run 25, 45, 60 or 90-minute focus sessions with a stopwatch and a chime, and see the time you actually spent concentrating.',
        href: '/focus',
        keywords: ['pomodoro timer', 'focus timer', 'study timer online'],
      },
      {
        id: 'habits',
        name: 'Habit tracking',
        summary:
          'Track daily habits and routines on a streak grid, so consistency shows up as a pattern instead of a feeling.',
        href: '/habit',
        keywords: ['habit tracker', 'streak tracker', 'daily routine tracker'],
      },
      {
        id: 'routine',
        name: 'Routine tracker',
        summary:
          'Build a morning or study routine from habits and tick it off as the day goes, with the streak kept for you.',
        href: '/routine',
        keywords: ['daily routine planner', 'morning routine tracker'],
      },
      {
        id: 'achievements',
        name: 'Achievements and history',
        summary:
          'See what you have written, finished and focused on over time — a record of the work rather than a score.',
        href: '/achievements',
        keywords: ['study history', 'progress tracker'],
      },
    ],
  },
  {
    id: 'tools',
    name: 'More tools',
    blurb: 'Money, workflow automation, sharing and the things that make notes portable.',
    features: [
      {
        id: 'money',
        name: 'Money tracker',
        summary:
          'Log spending and income, group it by category, and read it as a chart — useful for a student budget.',
        href: '/money',
        keywords: ['expense tracker', 'student budget', 'money tracker online'],
      },
      {
        id: 'workflows',
        name: 'Workflow builder',
        summary:
          'Chain steps into a repeatable workflow — read a document, summarise it, make cards, schedule a revision — and run it again when you need it.',
        href: '/workflows',
        keywords: ['workflow builder', 'automation for students', 'no code automation'],
      },
      {
        id: 'board',
        name: 'Infinite board',
        summary:
          'Pin notes, images and diagrams on an open canvas and connect them, for revision maps and group projects.',
        href: '/board',
        keywords: ['whiteboard online', 'mind map canvas', 'infinite canvas notes'],
      },
      {
        id: 'skills',
        name: 'Skills studio',
        summary:
          'Follow a skill from first lesson to finished project, with notes and practice attached to each step.',
        href: '/skills',
        keywords: ['skill learning tracker', 'learn a skill online'],
      },
      {
        id: 'integrations',
        name: 'Integrations and marketplace',
        summary:
          'Connect the tools you already use, and browse add-ons and templates other people have published.',
        href: '/integrations',
        keywords: ['study app integrations', 'template marketplace'],
      },
      {
        id: 'qr-share',
        name: 'QR and link sharing',
        summary:
          'Share a notebook with a link or a QR code, and let a classmate open it on a phone without making an account.',
        href: '/shared',
        keywords: ['share notes by QR', 'share notebook link'],
      },
      {
        id: 'offline',
        name: 'Works offline, on-device',
        summary:
          'Notes, PDFs and scans are processed in your browser, so the tools work on a patchy connection and a file never leaves the device unless you share it.',
        href: '/privacy',
        keywords: ['offline notes app', 'private PDF tools', 'no upload PDF'],
      },
      {
        id: 'handbook',
        name: 'Handbook and guides',
        summary:
          'Plain-language guides for handwriting, PDF work and study technique, plus answers to common questions.',
        href: '/handbook',
        keywords: ['study handbook', 'how to make handwritten notes'],
      },
    ],
  },
] as const;

/** Flat list, in the order groups appear. */
export const ALL_FEATURES: readonly Feature[] = FEATURE_GROUPS.flatMap((g) => g.features);

/** Lookup by id, for pages that want one feature's copy. */
export function getFeature(id: string): Feature | undefined {
  return ALL_FEATURES.find((f) => f.id === id);
}

/**
 * The single sentence that names everything, used as the site-wide
 * description suffix. Long on purpose: meta descriptions that list the real
 * tools earn clicks, and the 155-character budget is per page, not per phrase.
 */
export const PRODUCT_ONE_LINER =
  'NikNote is a browser workspace for students: turn text into handwriting, edit and convert PDFs on-device, generate narrated study videos from a chapter, and keep notes, tasks, focus sessions and habits in one place.';

/** Everything, as search keywords, deduplicated. */
export const ALL_FEATURE_KEYWORDS: readonly string[] = Array.from(
  new Set(ALL_FEATURES.flatMap((f) => f.keywords)),
);
