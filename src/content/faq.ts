// ============================================================
// Homepage FAQ — plain text.
//
// This file exists for one reason: FAQPage structured data must be generated
// from text that is genuinely visible on the page. The rendered answers live
// in SiteFaq.tsx as JSX (with <Link> elements), which cannot be serialised
// into JSON-LD without guessing at the markup.
//
// So the answer copy lives here as plain strings, and both sides read it:
//   • SiteFaq.tsx  renders it (with the link targets it needs)
//   • seoConfig / prerender emits FAQPage JSON-LD from it
//
// A test asserts the two stay in sync, because structured data that does not
// match visible content is a policy violation, not a shortcut. Every claim
// below is already made elsewhere on the site; nothing new is asserted here.
//
// Deliberately NOT included: ratings, review counts, prices beyond the two
// published passes, user numbers, or anything about ranking. FAQ rich results
// are also not guaranteed by Google and should not be expected — this exists
// to make the page machine-readable, not to promise a SERP feature.
// ============================================================

export interface FaqEntry {
  id: string;
  question: string;
  /** Plain text. Must match what the page renders. */
  answer: string;
  /** Optional internal link the rendered answer carries, and its label. */
  link?: { to: string; label: string };
}

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: 'styles',
    question: 'How many handwriting styles and papers are there?',
    answer:
      'Sixteen handwriting families ship in the editor, from Caveat and Kalam to formal cursive. Pages can be plain, ruled, wide-ruled, college-ruled, graph, dotted, legal, kraft, blueprint and several notebook formats, with twelve ink colours. The style playground lets you compare them without signing in.',
    link: { to: '/playground', label: 'style playground' },
  },
  {
    id: 'export',
    question: 'What can I export, and at what quality?',
    answer:
      'Notes export as print-ready PDFs or as PNG/JPEG images. On a desktop browser the render runs at roughly 300 DPI; phones use a lighter scale so the export stays quick. Export happens in the browser — the page is not uploaded to a server to become a PDF.',
  },
  {
    id: 'devices',
    question: 'Which devices does NikNote work on?',
    answer:
      'Any modern phone or desktop browser (Chrome, Edge, Safari, Firefox). NikNote can be installed as a Progressive Web App and is available as an Android app. Core editing, the handwriting preview and the client-side PDF tools keep working offline once loaded; cloud AI needs a connection.',
  },
  {
    id: 'account',
    question: 'Do I need an account?',
    answer:
      'No. Opening the editor creates a private guest workspace straight away, and the notes stay tied to that device until you choose to sign in. There is no paywall in front of the editor or the exports.',
  },
  {
    id: 'ai',
    question: 'What do the AI features actually do?',
    answer:
      'NikAI answers study questions in Hindi, English or Hinglish and returns structured notes, quizzes and flashcards. The AI writing assistant, voice dictation, the handwriting style matcher and handwriting import are the four tools that need a Student Pro or Premium pass.',
  },
  {
    id: 'plans',
    question: 'How do the paid passes work?',
    answer:
      'Student Pro is ₹49 for 7 days and Premium is ₹99 for 30 days. Both are one-time payments through Razorpay in INR — there is no automatic renewal and no subscription to cancel. When the period ends, whichever tools you unlocked lock again and everything free continues to work.',
  },
  {
    id: 'privacy',
    question: 'Where do my notes live?',
    answer:
      "Guest notes are stored on your device and mirrored to your own workspace when you sign in. Cloud AI requests are sent to NikNote's own API routes; provider keys never reach the browser. The details are in the privacy policy.",
    link: { to: '/privacy', label: 'privacy policy' },
  },
];

/** FAQPage JSON-LD, built only from the entries above. */
export function faqPageJsonLd(pageUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    mainEntity: FAQ_ENTRIES.map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: entry.answer,
      },
    })),
  };
}
