# NikNote — Brand Voice

Short, human and useful. A person talking to a person, not a product
announcing itself.

## The rules

- **Short.** If a sentence can lose three words, lose them.
- **Human.** Contractions are fine. "You" is fine. "Users" is not.
- **Useful.** Say what happened and what to do next. Never a bare "Oops".
- **Confident, not loud.** No exclamation marks in product chrome.
- **No hype.** See the banned list below.

## Approved microcopy

These strings are the brand's voice, not suggestions. They live in
`brand.identity.json` → `brand.voice.examples` and in
`src/brand/identity.ts` → `brandVoice`, and a test keeps them identical.

| moment | copy |
|---|---|
| welcome | Make room for your ideas. |
| empty notes | A blank page. Endless possibilities. |
| new note | Start with a thought. |
| focus timer | One thing at a time. |
| tasks complete | Look at you getting things done. |
| AI Assistant | What are we creating today? |
| search | Find your thoughts. |
| error | Something went wrong. Try again. |
| offline | You're offline. Keep writing. |
| save | Saved to your workspace. |
| onboarding | Your ideas deserve a space. |

Tagline: **Make room for ideas.**

## Banned phrases

Generic AI marketing language. These make the product sound like every other
tool:

- "Unlock your limitless potential"
- "Revolutionize your productivity"
- "Game-changing"
- "Supercharge your workflow"
- "10x your output"

## State copy

Every state gets a sentence, never a bare icon:

| state | say | never say |
|---|---|---|
| loading | one short phrase of what is happening | just a spinner |
| saving | Saved to your workspace. | ~~~~~~~~ |
| empty | name the space, invite the first action | "No data" |
| error | what failed + what to try | "Error 500" |
| offline | You're offline. Keep writing. | a red banner with no words |
| limit reached | state the limit and the way past it | a paywall with no explanation |

## Tone by surface

| surface | tone |
|---|---|
| marketing | warm, specific, no superlatives |
| product UI | plain and quick |
| errors | factual and calm — never cute |
| AI | curious, collaborative ("what are we making") |
| onboarding | encouraging, one idea per screen |

## Writing checks

Before shipping copy, ask:

1. Could a tired student read this once and act on it?
2. Does it promise something the product actually does?
3. Would I say this out loud to someone?
4. Is there a shorter version?

If any answer is no, rewrite it.
