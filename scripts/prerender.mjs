#!/usr/bin/env node
/**
 * NikNote — static prerenderer.
 *
 * NikNote is a client-rendered SPA: every route ships the same index.html.
 * Google therefore sees 37 identical documents instead of 37 distinct pages,
 * and titles/canonicals only exist after JavaScript runs.
 *
 * This script writes a real HTML file per indexable route, with:
 *   - route-specific <title>, description, canonical, OG/Twitter tags
 *   - route-specific JSON-LD (BlogPosting / WebPage / BreadcrumbList)
 *   - real server-rendered <main> content inside #root
 *   - real <a href> internal links that work without JavaScript
 *
 * Deliberately browser-free: Puppeteer's Chrome download is unavailable in
 * CI and in many build sandboxes, so this uses Node + esbuild only.
 *
 * Runs automatically via `prebuild`. Output: dist/<route>/index.html
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const SITE_NAME = 'NikNote';
const AUTHOR = 'Nikhil Jatav';
const SOCIAL_IMAGE_URL = 'https://www.niknote.online/og-image.jpg';
const SOCIAL_IMAGE_ALT = 'NikNote — handwritten-style notes and study tools';

const ROUTE_GUIDES = {
  '/': {
    // Matches the h1 the React hero actually renders (SiteHero.tsx). The
    // prerendered body used to say something different from the hydrated page,
    // which is a real inconsistency: a no-JS crawler read a headline no user
    // ever sees.
    heading: 'Type it. Write it. Make it yours.',
    sections: [
      {
        heading: 'Create a handwritten-style page',
        paragraphs: [
          'Type or paste your notes, choose an available handwriting style, and preview how the page will look before exporting it.',
          'Use ruled, graph, dotted or plain paper, then choose an ink colour and adjust the page to suit your notes.',
        ],
        items: [
          { href: '/editor/new', label: 'Open the handwriting notes editor' },
          { href: '/blog/how-to-convert-text-to-handwriting', label: 'Read the text-to-handwriting guide' },
        ],
      },
      {
        heading: 'Study and document tools in one place',
        paragraphs: [
          'NikNote also brings together Hindi and English study assistance, flashcards, PDF utilities and OCR for turning readable note images into editable text.',
        ],
        items: [
          { href: '/ai', label: 'Explore the Hindi and English AI study assistant' },
          { href: '/pdf-tools', label: 'Browse PDF tools' },
          { href: '/scan-notes', label: 'Try the notes OCR scanner' },
        ],
      },
    ],
  },
  '/landing': {
    heading: 'Explore NikNote’s handwriting and study tools',
    sections: [
      {
        heading: 'From typed text to printable notes',
        paragraphs: ['Choose a handwriting style, paper and ink, preview your work, and export the finished notes as a PDF.'],
        items: [{ href: '/editor/new', label: 'Try the handwriting editor' }],
      },
      {
        heading: 'More ways to learn and organize',
        paragraphs: ['Use NikAI for study explanations, practice with flashcards, scan notes with OCR, or work with PDFs in your browser.'],
        items: [
          { href: '/ai', label: 'AI study assistant' },
          { href: '/flashcards', label: 'Study flashcards' },
          { href: '/pdf-editor', label: 'Online PDF editor' },
        ],
      },
    ],
  },
  '/ai': {
    heading: 'AI study assistant in Hindi and English',
    sections: [
      {
        heading: 'Ask a study question and review the explanation',
        paragraphs: [
          'Use NikAI to explore a topic in Hindi, English or Hinglish. You can ask for explanations, study notes, quiz questions or flashcards.',
          'AI-generated material can be incomplete or incorrect, so compare important answers with your class notes and trusted learning materials.',
        ],
        items: [
          { href: '/ai-solver', label: 'Open the step-by-step study solver' },
          { href: '/documents', label: 'Review study PDFs with Document Intelligence' },
          { href: '/flashcards', label: 'Practice with flashcards' },
        ],
      },
    ],
  },
  '/ai-solver': {
    heading: 'Work through study questions step by step',
    sections: [
      {
        heading: 'Use explanations to support your own learning',
        paragraphs: [
          'Enter a maths, physics, chemistry, biology or other study question and review the solution steps in Hindi or English.',
          'Check calculations and important facts against your course material; use the explanation to understand the method rather than as a substitute for your own work.',
        ],
        items: [
          { href: '/ai', label: 'Ask NikAI about a study topic' },
          { href: '/flashcards', label: 'Review key concepts with flashcards' },
        ],
      },
    ],
  },
  '/pdf-editor': {
    heading: 'Edit and annotate PDFs in your browser',
    sections: [
      {
        heading: 'Review pages and mark up a document',
        paragraphs: [
          'Open a PDF to highlight passages, draw, add annotations, and organize pages. Text editing is available for supported PDF content.',
          'Review the exported file before sharing or printing, especially when the source PDF uses unusual fonts or scanned pages.',
        ],
        items: [
          { href: '/pdf-tools', label: 'Explore merge, split and other PDF tools' },
          { href: '/scan-notes', label: 'Extract text from a note image with OCR' },
        ],
      },
    ],
  },
  '/pdf-tools': {
    heading: 'Free PDF tools for everyday document tasks',
    sections: [
      {
        heading: 'Combine, split and prepare PDF files',
        paragraphs: [
          'Choose a PDF utility such as merge, split, compression, page numbering or OCR. Select your files, check the settings, and review the result before downloading.',
          'For scanned pages, OCR output may need correction. Keep a copy of the original document when accuracy matters.',
        ],
        items: [
          { href: '/pdf-editor', label: 'Open the PDF editor' },
          { href: '/documents', label: 'Summarize a study PDF' },
        ],
      },
    ],
  },
  '/scan-notes': {
    heading: 'Scan notes and review the extracted text',
    sections: [
      {
        heading: 'Turn a readable note image into editable text',
        paragraphs: [
          'Capture or upload an image and run OCR to recognize supported printed or handwritten text. Review and correct the result because recognition quality depends on handwriting, lighting and image clarity.',
          'NikNote supports English and Hindi OCR workflows. Very cursive writing, low contrast or blurred images may need manual correction.',
        ],
        items: [
          { href: '/pdf-tools', label: 'Use OCR and other PDF tools' },
          { href: '/editor/new', label: 'Edit notes in the handwriting workspace' },
        ],
      },
    ],
  },
  '/documents': {
    heading: 'Review study PDFs with Document Intelligence',
    sections: [
      {
        heading: 'Find key ideas for revision',
        paragraphs: [
          'Use Document Intelligence to review a study PDF or class handout and create a structured summary of key ideas. Check important details in the original source before relying on an AI-generated summary.',
        ],
        items: [
          { href: '/ai', label: 'Ask NikAI about a concept' },
          { href: '/flashcards', label: 'Turn key ideas into revision cards' },
          { href: '/study', label: 'Turn the summary into a narrated study video' },
        ],
      },
    ],
  },
  '/flashcards': {
    heading: 'Make and review online study flashcards',
    sections: [
      {
        heading: 'Practice active recall',
        paragraphs: [
          'Create question-and-answer cards for a topic, then try to recall the answer before checking it. Edit cards that are unclear and revisit the concepts you missed.',
          'Flashcards are a study aid, not a replacement for the syllabus, class material or exam practice.',
        ],
        items: [
          { href: '/ai', label: 'Generate study material with NikAI' },
          { href: '/ai-solver', label: 'Work through a question step by step' },
        ],
      },
    ],
  },
  '/schools': {
    heading: 'Create handwritten-style worksheets for teaching',
    sections: [
      {
        heading: 'Prepare materials with the NikNote editor',
        paragraphs: [
          'Teachers and tutors can use the handwriting editor to prepare notes or worksheet-style pages and export them as PDFs. Try the editor first, then contact NikNote to discuss institution requirements.',
          'Institutional features and pricing depend on the requirements discussed; NikNote does not currently advertise a self-serve school dashboard on this page.',
        ],
        items: [
          { href: '/editor/new', label: 'Try the notes editor' },
          { href: '/handbook', label: 'Read the product handbook' },
        ],
      },
    ],
  },

  // ---- Added to close a thin-prerender gap ------------------------------
  // These routes fell back to "<h1> + description + 3 links" (~385 chars) in
  // the no-JS body, which is exactly the shape Google treats as thin. Every
  // paragraph below states only what the page itself offers or what the
  // product does today; none of it asserts a result, ranking, price change or
  // capability the app does not have.
  '/workflows': {
    heading: 'Design an AI workflow on a visual canvas',
    sections: [
      {
        heading: 'Connect prompts, OCR, conditions and loops',
        paragraphs: [
          'A workflow is a set of connected steps: a prompt, an OCR pass, a condition that chooses a branch, or a loop that repeats over a list. Each step declares what it reads and what it produces, so the graph can be checked before it runs.',
          'The builder validates the graph as you edit and reports the reason a workflow cannot run rather than failing silently at request time.',
        ],
        items: [
          { href: '/skills', label: 'Author a reusable AI skill' },
          { href: '/handbook', label: 'Read the product handbook' },
        ],
      },
      {
        heading: 'Check the graph before sending a request',
        paragraphs: [
          'Validation is a static pass over the graph: unreachable steps, an unconnected start node and a missing required input are all reported on the canvas. A workflow that fails validation does not run.',
        ],
      },
    ],
  },
  '/skills': {
    heading: 'Write a reusable AI skill for your notes',
    sections: [
      {
        heading: 'Save a prompt once, run it on any note',
        paragraphs: [
          'A skill is a named prompt you can run against the note you are working on. Write it once, then reuse it for summarising, building flashcards or drafting practice questions instead of retyping the same instructions.',
          'Each skill declares the tools it is allowed to use, so you can see what it may read or change before you run it.',
        ],
        items: [
          { href: '/workflows', label: 'Chain skills into a workflow' },
          { href: '/flashcards', label: 'Turn output into revision cards' },
        ],
      },
    ],
  },
  '/marketplace': {
    heading: 'Browse the built-in skills, plugins and agents',
    sections: [
      {
        heading: 'Every entry states what it actually does',
        paragraphs: [
          'This catalogue lists the skills, plugins, agents and workflows that ship with NikNote. Nothing is listed as available unless it runs today; anything still in progress says so on its own card instead of appearing finished.',
          'You can open an entry to read what it does and what tools it uses before you add it to your workspace.',
        ],
        items: [
          { href: '/skills', label: 'Build a skill of your own' },
          { href: '/integrations', label: 'Check which integrations work today' },
        ],
      },
    ],
  },
  '/integrations': {
    heading: 'Connect outside tools to NikNote',
    sections: [
      {
        heading: 'What is connected today, and what is not',
        paragraphs: [
          'GitHub works today: you supply your own personal access token and control its scope yourself. Notion, Slack, Gmail and Google Drive are listed with a note on what is still missing, rather than a connect button that does nothing.',
          'Tokens are used only to talk to the provider you chose. Treat any access token as a password and revoke it from the provider if you no longer need the connection.',
        ],
        items: [
          { href: '/marketplace', label: 'See the related skills and plugins' },
          { href: '/handbook', label: 'Read the integration notes' },
        ],
      },
    ],
  },
  '/habit': {
    heading: 'Plan a study routine and keep track of it',
    sections: [
      {
        heading: 'Set a target, log the session, review the streak',
        paragraphs: [
          'Choose what you want to study regularly and how often, then log a session when you finish one. The tracker keeps the history so you can see which weeks you actually studied instead of estimating.',
          'A streak measures consistency in the app. It is a record of sessions you logged, not a prediction that your marks will improve.',
        ],
        items: [
          { href: '/flashcards', label: 'Add active recall to the routine' },
          { href: '/ai', label: 'Ask NikAI a study question' },
        ],
      },
    ],
  },
  '/handbook': {
    heading: 'NikNote user guide',
    sections: [
      {
        heading: 'Find the instructions for each feature',
        paragraphs: [
          'The handbook covers the parts of NikNote you will use most: the handwriting editor, notebooks and folders, the AI study tools, the PDF utilities and the settings that affect your account.',
          'If a feature behaves differently from what is described here, the in-app screen is the current source of truth — the handbook is updated alongside it.',
        ],
        items: [
          { href: '/blog', label: 'Read practical study guides' },
          { href: '/upgrade', label: 'Compare the plans' },
        ],
      },
    ],
  },
  '/blog': {
    heading: 'Guides for studying and taking better notes',
    sections: [
      {
        heading: 'Practical write-ups, not listicles',
        paragraphs: [
          'Articles here walk through a specific job: turning typed text into handwriting that looks natural on an answer sheet, organising notes before an exam, or using OCR on a photographed page.',
          'Each guide links to the tool it describes so you can try the step while you read it.',
        ],
        items: [
          { href: '/handbook', label: 'Read the feature handbook' },
          { href: '/', label: 'Open the handwriting generator' },
        ],
      },
    ],
  },
  '/privacy': {
    heading: 'How NikNote handles your data',
    sections: [
      {
        heading: 'What is collected and why',
        paragraphs: [
          'The policy sets out what the app stores about your account, what happens to the notes and prompts you write, how payments are processed, and which analytics are loaded — including that analytics are only loaded after you give consent.',
          'Your notebooks are private to your account. Private pages are not listed in the sitemap and are marked noindex; robots.txt is not used as a privacy mechanism because it is only a request to well-behaved crawlers.',
        ],
        items: [
          { href: '/terms', label: 'Read the Terms of Use' },
          { href: '/refunds', label: 'Read the Refund Policy' },
        ],
      },
      {
        heading: 'Your choices',
        paragraphs: [
          'You can decline analytics, and you can ask for your account data to be deleted. The policy explains how to make that request and what happens to your notes when you do.',
        ],
      },
    ],
  },
  '/terms': {
    heading: 'The terms that apply when you use NikNote',
    sections: [
      {
        heading: 'Your account and your content',
        paragraphs: [
          'You are responsible for what you upload and for keeping your sign-in secure. You keep ownership of the notes you write; the terms describe the limited permission NikNote needs to store and display them to you.',
          'Acceptable use is set out plainly: no attempts to break the service, no uploading content you have no right to, and no using the AI tools to impersonate someone else.',
        ],
        items: [
          { href: '/privacy', label: 'Read the Privacy Policy' },
          { href: '/refunds', label: 'Read the Refund Policy' },
        ],
      },
    ],
  },
  '/refunds': {
    heading: 'Payments, billing periods and refunds',
    sections: [
      {
        heading: 'One-time passes, no automatic renewal',
        paragraphs: [
          'Paid access is sold as a one-time pass for a fixed number of days — ₹49 for 7 days or ₹99 for 30 days — and it does not renew on its own. When the period ends, the account returns to the free features; you are not charged again unless you buy another pass.',
          'The policy explains what to do about a duplicate charge or a payment that failed but was still debited, and how to reach support with the details needed to trace it.',
        ],
        items: [
          { href: '/upgrade', label: 'Compare the plans' },
          { href: '/terms', label: 'Read the Terms of Use' },
        ],
      },
    ],
  },
  '/upgrade': {
    heading: 'Free features and one-time passes',
    sections: [
      {
        heading: 'What the free plan includes',
        paragraphs: [
          'The handwriting editor, all 16 handwriting styles, the AI note generator, the AI solver, flashcards and the PDF tools are free and stay free. No account is needed to try any of them.',
          'Three narrated study videos from a PDF are also free, every month. A study video reads a chapter, writes a short script for each idea and draws the diagrams, so a chapter you have to revise becomes a walkthrough you can watch.',
        ],
        items: [
          { href: '/study', label: 'Turn a chapter into a study video' },
          { href: '/handbook', label: 'See what each feature does' },
        ],
      },
      {
        heading: 'What a pass adds',
        paragraphs: [
          'A pass unlocks the four features that cost the most to run: the AI writing assistant, voice dictation, the AI style matcher that learns your own handwriting, and handwriting import that turns a photo of paper notes into text. Study videos become unlimited.',
          'Prices are shown in Indian rupees on the pricing page and are charged through Razorpay. There is no automatic renewal, so a pass simply expires and the account returns to the free features.',
        ],
        items: [
          { href: '/refunds', label: 'Read the refund policy before paying' },
        ],
      },
    ],
  },
  // The AI study studio. This is the page that turns a chapter into a narrated
  // video, and it had no guide at all — the no-JS body was the title repeated
  // twice plus a link list. Somebody searching "PDF to video" deserves better
  // than that, and so does the page.
  '/study': {
    heading: 'Turn a chapter into a narrated study video',
    sections: [
      {
        heading: 'From PDF to walkthrough',
        paragraphs: [
          'Open a chapter, handout or class PDF in the study studio. NikNote reads its structure, groups the ideas, and writes a short script for each one.',
          'The result plays as a video: scenes advance on a timeline, a voice reads the script, and each major idea is drawn as a diagram rather than described in a paragraph. You can pause, scrub backwards, slow the narration, or turn the voice off and read.',
        ],
        // No self-link: the page IS the studio. An earlier draft pointed at
        // /study from /study, which the orphan test correctly calls out — a
        // navigation link that goes nowhere is worse than no link.
        items: [
          { href: '/documents', label: 'Summarise a PDF into key ideas first' },
          { href: '/features#study-video', label: 'See the study studio in the tool index' },
        ],
      },
      {
        heading: 'What the studio gives you',
        paragraphs: [
          'Alongside the video you get a structured summary, a list of key terms with the page each came from, and a readable script. The same material becomes flashcards, so one document can be read, watched and tested without retyping anything.',
          'Everything is a draft to check. A generated explanation is a way into a chapter, not a replacement for reading it — compare anything you intend to submit against the original page.',
        ],
        items: [
          { href: '/flashcards', label: 'Turn the summary into flashcards' },
          { href: '/ai', label: 'Ask follow-up questions in Hindi or English' },
        ],
      },
    ],
  },
  '/landing': {
    heading: 'Everything NikNote does, in one place',
    sections: [
      {
        heading: 'Handwriting, note-taking, AI study tools and PDF utilities',
        paragraphs: [
          'This page is the feature tour: the text-to-handwriting studio, notebooks and folders, OCR scanning, the PDF editor and PDF tools, a study studio that turns a chapter into a narrated video, the AI study assistant and step-by-step solver, flashcards, tasks, calendar, focus timer, habit tracking and the money tracker.',
          'Each block links to the page that covers that feature in detail, so you can go straight to the one you need.',
        ],
        items: [
          { href: '/', label: 'Try the text-to-handwriting generator' },
          { href: '/features', label: 'See every tool on one page' },
          { href: '/study', label: 'Turn a chapter into a narrated study video' },
          { href: '/upgrade', label: 'Compare the plans' },
        ],
      },
    ],
  },
};

const RELATED_ROUTE_PATHS = {
  '/': ['/landing', '/ai', '/pdf-editor', '/pdf-tools', '/blog'],
  '/landing': ['/', '/ai', '/ai-solver', '/schools'],
  '/ai': ['/ai-solver', '/documents', '/flashcards', '/habit', '/blog'],
  '/ai-solver': ['/ai', '/documents', '/flashcards'],
  '/pdf-editor': ['/pdf-tools', '/scan-notes', '/'],
  '/pdf-tools': ['/pdf-editor', '/scan-notes', '/documents'],
  '/scan-notes': ['/pdf-tools', '/pdf-editor', '/'],
  '/documents': ['/ai', '/flashcards', '/blog'],
  '/flashcards': ['/ai', '/ai-solver', '/habit', '/blog'],
  '/habit': ['/flashcards', '/blog', '/ai', '/'],
  '/schools': ['/', '/upgrade', '/handbook'],
  '/upgrade': ['/', '/landing', '/schools'],
  '/handbook': ['/', '/blog', '/ai', '/integrations'],
  '/blog': ['/', '/ai', '/flashcards', '/scan-notes', '/habit'],
  '/privacy': ['/terms', '/refunds', '/'],
  '/terms': ['/privacy', '/refunds', '/'],
  '/refunds': ['/upgrade', '/privacy', '/terms'],
  // These four were missing, which left /habit completely unreachable in the
  // no-JS body and gave /workflows, /marketplace and /integrations a single
  // inbound link each. The orphan test caught it; nothing else would have.
  '/skills': ['/workflows', '/marketplace', '/ai', '/flashcards'],
  '/workflows': ['/skills', '/marketplace', '/ai'],
  '/marketplace': ['/skills', '/workflows', '/integrations'],
  '/integrations': ['/marketplace', '/handbook', '/skills'],
  // The feature index is the hub every feature page should be reachable from,
  // and every feature page should point back to. Without this it is an orphan
  // in the no-JS body even though it is the most-crawled page after the home.
  '/features': ['/', '/study', '/pdf-tools', '/pdf-editor', '/flashcards', '/upgrade'],
  '/study': ['/features', '/documents', '/ai', '/flashcards', '/'],
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Inline markdown -> HTML. Escapes first, so no raw HTML can leak through. */
function renderInline(text) {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, '$1<em>$2</em>');
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/** Minimal markdown renderer covering exactly the syntax our posts use. */
function renderMarkdown(markdown) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let listType = null;
  let paragraph = [];

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };
  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${renderInline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      closeList();
      continue;
    }

    // Tables: a row line immediately followed by a |---|---| separator.
    if (
      trimmed.startsWith('|') &&
      lines[i + 1] &&
      /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1]) &&
      lines[i + 1].includes('-')
    ) {
      flushParagraph();
      closeList();
      const header = splitTableRow(trimmed);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[j]));
        j += 1;
      }
      out.push('<table><thead><tr>');
      for (const cell of header) out.push(`<th>${renderInline(cell)}</th>`);
      out.push('</tr></thead><tbody>');
      for (const row of rows) {
        out.push('<tr>');
        for (const cell of row) out.push(`<td>${renderInline(cell)}</td>`);
        out.push('</tr>');
      }
      out.push('</tbody></table>');
      i = j - 1;
      continue;
    }

    const heading = /^(#{2,4})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph();
      if (listType !== 'ul') {
        closeList();
        out.push('<ul>');
        listType = 'ul';
      }
      out.push(`<li>${renderInline(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      flushParagraph();
      if (listType !== 'ol') {
        closeList();
        out.push('<ol>');
        listType = 'ol';
      }
      out.push(`<li>${renderInline(trimmed.replace(/^\d+\.\s+/, ''))}</li>`);
      continue;
    }

    closeList();
    paragraph.push(trimmed);
  }

  flushParagraph();
  closeList();
  return out.join('\n');
}

async function loadSeoModule() {
  const result = await build({
    // seoConfig does not re-export blogPosts, so bundle a tiny virtual entry
    // that surfaces both the route registry and the post catalogue.
    stdin: {
      contents: [
        "export * from './src/lib/seoConfig';",
        "export { blogPosts } from './src/content/blogPosts';",
        "export { faqPageJsonLd, FAQ_ENTRIES } from './src/content/faq';",
        "export { FEATURE_GROUPS, ALL_FEATURES, PRODUCT_ONE_LINER } from './src/content/features';",
      ].join('\n'),
      resolveDir: rootDir,
      loader: 'ts',
      sourcefile: 'prerender-entry.ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    alias: { '@': path.join(rootDir, 'src') },
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

/**
 * Rebuild a pristine base document.
 *
 * `dist/index.html` is both the input and the output of the root route, so a
 * second run would otherwise stack duplicate JSON-LD blocks and fail to find
 * `<div id="root"></div>`. Stripping our own previous output makes the script
 * idempotent.
 */
function normalizeBase(html) {
  let out = html;
  out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '');
  out = out.replace(/<div id="root">[\s\S]*?<\/div>/, '<div id="root"></div>');
  // Real crawlable content now lives in #root, so the generic noscript
  // fallback (identical on every route) only creates duplicate H1s.
  out = out.replace(/<noscript>[\s\S]*?<\/noscript>\s*/gi, '');
  return out;
}

function setHeadMeta(html, attribute, key, value) {
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`;
  const marker = `<meta ${attribute}="${key}"`;
  const start = html.indexOf(marker);

  if (start >= 0) {
    const end = html.indexOf('>', start);
    if (end >= 0) return `${html.slice(0, start)}${tag}${html.slice(end + 1)}`;
  }

  return html.replace('</head>', `  ${tag}\n</head>`);
}

/** Apply route-specific <head> metadata to the built index.html. */
function applyHead(html, {
  title,
  description,
  canonical,
  robots,
  jsonLd,
  ogType = 'website',
  articlePublishedTime,
}) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeCanonical = escapeHtml(canonical);

  let out = html;

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`,
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanonical}" />`,
  );
  out = out.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${robots}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanonical}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`,
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`,
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`,
  );

  for (const [attribute, key, value] of [
    ['property', 'og:site_name', SITE_NAME],
    ['property', 'og:locale', 'en_IN'],
    ['property', 'og:type', ogType],
    ['property', 'og:image', SOCIAL_IMAGE_URL],
    ['property', 'og:image:type', 'image/jpeg'],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', SOCIAL_IMAGE_ALT],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:image', SOCIAL_IMAGE_URL],
    ['name', 'twitter:image:alt', SOCIAL_IMAGE_ALT],
  ]) {
    out = setHeadMeta(out, attribute, key, value);
  }
  if (articlePublishedTime) {
    out = setHeadMeta(out, 'property', 'article:published_time', articlePublishedTime);
  }

  if (jsonLd) {
    const block = `  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>\n  </head>`;
    out = out.replace(/\s*<\/head>/i, `\n${block}`);
  }
  return out;
}

/**
 * Visible, semantic, no-JS-required content. React replaces #root on mount,
 * so this is crawlable content plus a fast first paint rather than an
 * alternative UI.
 */
function renderBody(content) {
  return `<div id="root"><main style="max-width:760px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;line-height:1.65;color:#111827;">${content}</main></div>`;
}

function linkList(routes, currentPath) {
  const candidatePaths = RELATED_ROUTE_PATHS[currentPath] || ['/','/blog','/ai'];
  const items = candidatePaths
    .map((candidate) => routes.find((route) => route.canonicalPath === candidate))
    .filter((route) => route && route.canonicalPath !== currentPath)
    .map((route) => {
      const label = route.title.split(/[—|]/)[0].trim();
      return `<li><a href="${escapeHtml(route.canonicalPath)}">${escapeHtml(label)}</a></li>`;
    })
    .join('');
  return items
    ? `<nav aria-label="Related NikNote pages"><h2>Related tools and guides</h2><ul>${items}</ul></nav>`
    : '';
}

function renderPageArticle(route, blogPosts) {
  const guide = ROUTE_GUIDES[route.canonicalPath];
  const heading = guide?.heading || route.title;
  let content = `<article><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(route.description)}</p>`;

  for (const section of guide?.sections || []) {
    content += `<section><h2>${escapeHtml(section.heading)}</h2>`;
    for (const paragraph of section.paragraphs || []) {
      content += `<p>${escapeHtml(paragraph)}</p>`;
    }
    if (section.items?.length) {
      content += '<ul>';
      for (const item of section.items) {
        content += `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`;
      }
      content += '</ul>';
    }
    content += '</section>';
  }

  if (route.canonicalPath === '/blog') {
    content += '<section><h2>Latest study and handwriting guides</h2><ul>';
    for (const post of blogPosts) {
      content += `<li><a href="/blog/${escapeHtml(post.slug)}">${escapeHtml(post.title)}</a> — ${escapeHtml(post.excerpt)}</li>`;
    }
    content += '</ul></section>';
  }

  content += '<p><a href="/editor/new">Try the NikNote handwriting editor</a></p>';
  content += '</article>';
  return content;
}

async function main() {
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    throw new Error('dist/index.html not found — run `npm run build` first.');
  }

  const seo = await loadSeoModule();
  const { PUBLIC_INDEXABLE_ROUTES, NON_INDEXABLE_ROUTES, CANONICAL_ORIGIN, blogPosts, faqPageJsonLd, FAQ_ENTRIES } = seo;

  const routes = PUBLIC_INDEXABLE_ROUTES.filter(
    (r) => r.inSitemap && r.robots === 'index, follow',
  );

  const baseHtml = normalizeBase(fs.readFileSync(indexPath, 'utf8'));
  const written = [];

  const writeRoute = (routePath, html) => {
    const dir = routePath === '/' ? distDir : path.join(distDir, routePath.replace(/^\//, ''));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
    written.push(routePath);
  };

  /**
   * The feature index, generated from the manifest.
   *
   * A hand-written version of this page would be forty paragraphs somebody has
   * to keep in sync with the product, and it would drift the first week. The
   * catalogue in src/content/features.ts is already the source of truth for
   * the React page, so the crawler body is built from the same list: every
   * feature name, its one-sentence description and a real <a href>. That means
   * /features carries the words "PDF to video", "compress PDF", "habit
   * tracker" in plain HTML on the first byte.
   */
  function renderFeatureIndex(publicPaths) {
    const groups = seo.FEATURE_GROUPS || [];
    /**
     * Where a feature's public page is.
     *
     * Most tools live behind an account (/tasks, /focus, /money …). Those
     * routes are deliberately noindex, and a public page must not put their
     * URLs into crawlable HTML — the orphan test caught exactly that. But the
     * feature still has to be *named*: a reader needs to know the tool exists,
     * and a search engine needs the words "expense tracker" on the page.
     *
     * So: link when the target is public, describe when it is not. A bare
     * private path in an <a href> is a crawl leak; the same path in prose
     * would be a dead end for the reader. Neither is emitted.
     */
    const linkFor = (feature) => {
      const path = feature.href.split('#')[0].replace(/\/+$/, '') || '/';
      if (publicPaths.has(path)) {
        const hash = feature.href.includes('#') ? `#${feature.href.split('#')[1]}` : '';
        return `<a href="${escapeHtml(path + hash)}">${escapeHtml(feature.name)}</a>`;
      }
      return `<strong>${escapeHtml(feature.name)}</strong>`;
    };
    const parts = [];
    parts.push(
      `<p>${escapeHtml(
        'NikNote is one browser workspace with the tools a student actually needs: a handwriting studio, a PDF studio, an AI study studio, and the planning tools around them. Every item below opens a working tool.',
      )}</p>`,
    );
    let total = 0;
    for (const group of groups) {
      parts.push(`<h2>${escapeHtml(group.name)}</h2>`);
      parts.push(`<p>${escapeHtml(group.blurb)}</p>`);
      parts.push('<ul>');
      for (const f of group.features) {
        total += 1;
        parts.push(
          `<li><h3>${linkFor(f)}</h3>` +
            `<p>${escapeHtml(f.summary)}</p>` +
            `<p><small>Also searched as: ${escapeHtml(f.keywords.join(', '))}</small></p></li>`,
        );
      }
      parts.push('</ul>');
    }
    parts.push(
      `<p>${escapeHtml(
        `That is ${total} tools in total. The handwriting editor and the PDF utilities work without an account; notes, tasks, calendar, focus and habits sync when you sign in.`,
      )}</p>`,
    );
    return parts.join('\n');
  }

  /**
   * ItemList + WebApplication for the feature index.
   *
   * ItemList is what tells a search engine "this page is a list of things with
   * URLs", which is what earns the sitelink-style treatment for a catalogue.
   * The nested WebApplication carries the free-offer information so the page
   * can be understood as a product, not a blog post.
   */
  function featureIndexJsonLd(route, canonical) {
    const features = seo.ALL_FEATURES || [];
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: route.title,
      description: route.description,
      url: canonical,
      numberOfItems: features.length,
      itemListElement: features.map((f, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: f.name,
        description: f.summary,
        url: `${CANONICAL_ORIGIN}${f.href}`,
      })),
      mainEntity: {
        '@type': 'WebApplication',
        name: SITE_NAME,
        url: CANONICAL_ORIGIN,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        featureList: features.map((f) => f.name),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      },
    };
  }

  // Public paths, for deciding what a page is allowed to link at.
  const publicPaths = new Set(routes.map((r) => r.canonicalPath.replace(/\/$/, '') || '/'));

  // 1. Static routes from the SEO registry.
  for (const route of routes) {
    const canonical = `${CANONICAL_ORIGIN}${route.canonicalPath === '/' ? '/' : route.canonicalPath}`;
    const isFeatureIndex = route.canonicalPath === '/features';
    // Every guide opens with its own <h1> heading and every non-guide route
    // has none, so the wrapper supplies the heading only when the body would
    // otherwise have zero. Two <h1>s on one page is a real structural error.
    const body =
      (isFeatureIndex ? renderFeatureIndex(publicPaths) : renderPageArticle(route, blogPosts));
    const hasOwnHeading = /<h1[\s>]/i.test(body);
    const content =
      `<article>` +
      (hasOwnHeading ? '' : `<h1>${escapeHtml(route.title)}</h1>`) +
      `<p><em>${escapeHtml(route.description)}</em></p>` +
      body +
      `</article>` +
      linkList(routes, route.canonicalPath);

    const jsonLd = isFeatureIndex
      ? featureIndexJsonLd(route, canonical)
      : {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: route.title,
          description: route.description,
          url: canonical,
          isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: CANONICAL_ORIGIN },
          publisher: { '@type': 'Organization', name: SITE_NAME, url: CANONICAL_ORIGIN },
        };

    let html = applyHead(baseHtml, {
      title: route.title,
      description: route.description,
      canonical,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      jsonLd,
    });
    html = html.replace('<div id="root"></div>', renderBody(content));
    writeRoute(route.canonicalPath, html);
  }

  // 2. Blog posts — the only pages with genuinely unique long-form content.
  for (const post of blogPosts) {
    const routePath = `/blog/${post.slug}`;
    const canonical = `${CANONICAL_ORIGIN}${routePath}`;
    const description = post.excerpt;

    const article = renderMarkdown(post.content);
    const content =
      `<article>` +
      `<p><a href="/blog">← All guides</a></p>` +
      `<h1>${escapeHtml(post.title)}</h1>` +
      `<p><em>${escapeHtml(post.category)} · ${escapeHtml(post.readTime)}` +
      (post.date ? ` · ${escapeHtml(post.date)}` : '') +
      `</em></p>` +
      `${article}` +
      `<p><a href="/editor/new">Try it in the NikNote editor</a></p>` +
      `</article>` +
      linkList(routes, routePath);

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description,
      url: canonical,
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      ...(post.date ? { datePublished: post.date } : {}),
      author: { '@type': 'Person', name: AUTHOR },
      publisher: {
        '@type': 'Organization',
        name: SITE_NAME,
        url: CANONICAL_ORIGIN,
        logo: { '@type': 'ImageObject', url: `${CANONICAL_ORIGIN}/niknote-logo.png` },
      },
      keywords: post.tags.join(', '),
      inLanguage: 'en-IN',
    };

    let html = applyHead(baseHtml, {
      title: `${post.title} | NikNote Blog`,
      description,
      canonical,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      ogType: 'article',
      ...(post.date ? { articlePublishedTime: post.date } : {}),
      jsonLd,
    });
    html = html.replace('<div id="root"></div>', renderBody(content));
    writeRoute(routePath, html);
  }

  // 3. Root route gets the same treatment.
  const home = routes.find((r) => r.canonicalPath === '/');
  if (home) {
    const canonical = `${CANONICAL_ORIGIN}/`;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: canonical,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web, Android',
      description: home.description,
      // The homepage claimed four capabilities in its <title> and, in its
      // structured data, none. featureList is the machine-readable version of
      // the categorical breadth the same manifest gives the /features page.
      featureList: (seo.ALL_FEATURES || []).map((f) => f.name),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
        description: 'Free tier available; one-time Premium passes start at ₹49 for 7 days.',
      },
      author: { '@type': 'Person', name: AUTHOR },
      publisher: {
        '@type': 'Organization',
        name: SITE_NAME,
        url: CANONICAL_ORIGIN,
      },
    };
    let html = applyHead(baseHtml, {
      title: home.title,
      description: home.description,
      canonical,
      robots: 'index, follow, max-image-preview:large, max-snippet:-1',
      jsonLd,
    });

    // FAQPage is emitted only on the homepage, because that is the only page
    // that actually renders these questions. Structured data must describe
    // content the page shows — a FAQ block on a page with no FAQ is exactly
    // the kind of mismatch that gets a site penalised.
    if (faqPageJsonLd && FAQ_ENTRIES?.length) {
      const faqBlock = `  <script type="application/ld+json">${JSON.stringify(
        faqPageJsonLd(canonical),
      )}</script>\n  </head>`;
      html = html.replace(/\s*<\/head>/i, `\n${faqBlock}`);
    }

    let content = renderPageArticle(home, blogPosts);
    if (FAQ_ENTRIES?.length) {
      // Visible counterpart to the schema, for crawlers that do not read JSON-LD.
      content += '<section><h2>Questions</h2>';
      for (const entry of FAQ_ENTRIES) {
        content += `<h3>${escapeHtml(entry.question)}</h3><p>${escapeHtml(entry.answer)}</p>`;
      }
      content += '</section>';
    }
    html = html.replace('<div id="root"></div>', renderBody(content + linkList(routes, '/')));
    fs.writeFileSync(indexPath, html, 'utf8');
    written.push('/');
  }

  // 4. Private / utility routes get a real noindex document.
  //
  // Without this they fall through to the SPA fallback, which serves the
  // homepage's `index, follow` shell — that is how an admin or account screen
  // becomes crawlable by accident. The page still runs identically because
  // React mounts into #root; only the head differs. robots.txt is not relied
  // on for this, since it only asks well-behaved crawlers to stay out.
  if (NON_INDEXABLE_ROUTES) {
    let privateCount = 0;
    for (const [routePath, route] of Object.entries(NON_INDEXABLE_ROUTES)) {
      // Built HTML is static output; a dynamic path like /blog/:slug cannot
      // be emitted as a literal file and is handled by the resolver instead.
      if (routePath.includes(':')) continue;

      const canonical = `${CANONICAL_ORIGIN}${route.canonicalPath === '/' ? '/' : route.canonicalPath}`;
      const html = applyHead(baseHtml, {
        title: route.title,
        description: route.description,
        canonical,
        robots: 'noindex, nofollow',
        jsonLd: null,
      });
      writeRoute(routePath, html);
      privateCount += 1;
    }
    if (privateCount) {
      console.log(`prerender: wrote ${privateCount} noindex documents for private routes`);
    }
  }

  const unique = [...new Set(written)];
  console.log(`prerender: wrote ${unique.length} route HTML files`);
  console.log(`  ${unique.slice(0, 6).join(', ')}${unique.length > 6 ? `, +${unique.length - 6} more` : ''}`);
}

main().catch((err) => {
  console.error('prerender failed:', err);
  process.exit(1);
});
