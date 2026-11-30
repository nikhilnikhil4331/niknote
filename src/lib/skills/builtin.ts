// ============================================================
// Built-in skills.
//
// Every skill here is authored against the template language in registry.ts:
// only {{input}}, {{note}} and declared {{tool:<id>}} placeholders. The prompts
// ask the model for a specific, checkable structure so the output is useful in
// the editor rather than a wall of prose.
// ============================================================

import type { SkillDefinition } from './registry';

export const BUILTIN_SKILLS: SkillDefinition[] = [
  {
    manifest: {
      id: 'tldr',
      name: 'TL;DR',
      description: 'Condense a note or a selection into five bullets and one sentence you can quote.',
      category: 'study',
      version: '1.0.0',
      author: 'NikNote',
      inputs: ['input', 'note'],
      tools: ['read_current_note'],
      mode: 'notes',
      example: {
        input: 'A long note about photosynthesis',
        output: '• Chlorophyll absorbs light\n• Water splits, oxygen leaves\n• …',
      },
    },
    body: `Summarise the material below.

Source material:
{{note}}

Selection:
{{input}}

Return exactly:
1. One sentence that captures the whole idea (max 25 words).
2. Five bullets, each a single fact that is actually present in the source.
3. One line naming what is missing or unclear.

Do not add facts that are not in the source.`,
  },
  {
    manifest: {
      id: 'flashcard-forge',
      name: 'Flashcard Forge',
      description: 'Turn notes into front/back flashcards in a format that can be imported directly.',
      category: 'study',
      version: '1.0.0',
      author: 'NikNote',
      inputs: ['input', 'note'],
      tools: ['create_flashcards'],
      mode: 'quiz',
    },
    body: `Build flashcards from the material below.

{{note}}
{{input}}

Output one card per line as:
Front :: Back

Rules:
- Front is a question or a single cue, maximum 12 words.
- Back is the answer, maximum 30 words.
- Cover every distinct idea, but never invent one.
- Skip definitions that are already in the source verbatim.`,
  },
  {
    manifest: {
      id: 'exam-questions',
      name: 'Exam Questions',
      description: 'Generate practice questions with an answer key, weighted by marks.',
      category: 'study',
      version: '1.0.0',
      author: 'NikNote',
      inputs: ['input', 'note'],
      tools: [],
      mode: 'quiz',
    },
    body: `Write practice exam questions for this material:
{{note}}
{{input}}

Include:
- 5 short-answer questions (1–2 marks each)
- 3 long-answer questions (4–6 marks each)
- A separate answer key, numbered to match

Every question must be answerable from the material above.`,
  },
  {
    manifest: {
      id: 'explain-plainly',
      name: 'Explain Plainly',
      description: 'Rewrite dense text at the reading level asked for, without losing meaning.',
      category: 'language',
      version: '1.0.0',
      author: 'NikNote',
      inputs: ['input', 'note'],
      tools: [],
      mode: 'teacher',
    },
    body: `Explain this in plain language for a student who is new to the topic.

Text:
{{input}}
{{note}}

Rules:
- Short sentences. No jargon without a one-line definition.
- Keep every fact. Do not simplify by dropping information.
- End with one analogy that does not misrepresent the mechanism.`,
  },
  {
    manifest: {
      id: 'study-plan',
      name: 'Study Plan',
      description: 'Turn a syllabus or topic list into a dated study schedule.',
      category: 'productivity',
      version: '1.0.0',
      author: 'NikNote',
      inputs: ['input', 'note'],
      tools: [],
      mode: 'auto',
    },
    body: `Build a study plan from this material:

{{input}}
{{note}}

Output:
- A table with Day | Topics | Minutes | Checkpoint
- Spread topics so related ones are not on the same day
- Put a revision block after every third session
- If the material does not mention a deadline, assume two weeks and say so

Do not invent topics that are not in the source.`,
  },
  {
    manifest: {
      id: 'citation-hunter',
      name: 'Citation Hunter',
      description: 'Extract claims that need a source and suggest what kind of source to look for.',
      category: 'research',
      version: '1.0.0',
      author: 'NikNote',
      inputs: ['note'],
      tools: ['read_current_note'],
      mode: 'deep',
    },
    body: `Read the note below and find claims that need a citation:
{{note}}

For each claim output:
Claim | Why it needs a source | What to search for

Mark claims that are already common knowledge with "no citation needed".
Never invent a reference, author, year or URL.`,
  },
];
