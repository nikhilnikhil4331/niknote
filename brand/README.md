# NikNote Brand System

Version 1.1.0 · the visual, verbal and machine-readable identity of NikNote.

Everything an agent or a designer needs is in this folder. Read this file
first, then `brand.identity.json`.

```
brand/
├── README.md                  ← you are here
├── brand.identity.json        ← machine-readable source of truth
├── brand.tokens.css           ← official CSS custom properties
├── brand.voice.md             ← tone, microcopy, error/empty/offline states
├── motion.guidelines.md       ← animation character and durations
├── logos/
│   ├── original-master.png                 the supplied artwork (never edited)
│   ├── original-symbol-master.png
│   ├── niknote-horizontal.svg              primary lockup
│   ├── niknote-horizontal-monochrome-black.svg
│   ├── niknote-stacked.svg
│   ├── niknote-symbol.svg                  paper scroll + coral disc + star
│   ├── niknote-symbol-small.svg            16–32px simplified
│   ├── niknote-symbol-monochrome-black.svg
│   ├── niknote-symbol-monochrome-white.svg
│   └── niknote-wordmark.svg                the original lettering, as artwork
├── icons/                     logo-derived brand icons
├── illustrations/             retro vector artwork
├── animations/                motion specs and exported sequences
├── patterns/                  brand-derived background patterns
└── fonts/                     font licence notes
```

The application consumes this through **`src/brand/identity.ts`**, a typed
mirror kept in lockstep with the JSON by `src/test/brandIdentity.test.ts`.

---

## Palette reconciliation — read this before "fixing" a hex value

The Brand Bible v1.0 proposed these five colours:

| role | Brand Bible v1.0 | **used by NikNote** | Δ |
|---|---|---|---|
| blue | `#3285F4` | **`#3285ED`** | 7 |
| coral | `#FF8985` | **`#FF8884`** | 6 |
| yellow | `#FFE17A` | **`#FFDF72`** | **20** |
| ink | `#100D0B` | **`#100C0A`** | 3 |
| ivory | `#FFFDF5` | **`#FFFDF5`** | 0 |

The Bible itself says those values are "proposed ... not certified colour
values from the original vector file". So the values were measured instead.

**Method.** `scripts/brand/niknote-master.png` is the highest-fidelity copy of
the artwork. Its exact colour histogram is:

```
659,800  #000000   (transparent background, rasterised black)
102,631  #100C0A   ink
101,175  #FF8884   coral
 84,145  #FFFDF5   ivory
 58,572  #3285ED   blue
 22,759  #FFDF72   yellow
```

Those are flat, un-aliased regions — the modal colour of each shape, not a
median that blending could drag around. The distance column above is the
per-channel distance from those measured values, and yellow is 20 units off in
the Bible: enough that the two yellows are visibly different side by side.

**Decision: the artwork wins.** A brand colour that does not match the logo is
the exact problem this system exists to stop, so the sampled values are the
tokens, and the Bible's near-misses are deliberately absent. A test enforces
this (`src/test/brandIdentity.test.ts` → "does not use any Brand Bible v1.0
near-miss as the core value") so a future agent cannot quietly "correct" the
palette back to the proposed values.

If the artwork is ever re-exported, re-sample rather than re-type:

```bash
python3 - <<'PY'
from collections import Counter
import numpy as np
from PIL import Image
px = np.array(Image.open('scripts/brand/niknote-master.png').convert('RGB')).reshape(-1, 3)
for colour, count in Counter(map(tuple, px)).most_common(7):
    print(f'{count:>8,d}  #{colour[0]:02X}{colour[1]:02X}{colour[2]:02X}')
PY
```

---

## The five rules that matter most

1. **The logo is the source of truth.** No AI redesign, no recolouring, no
   distortion, no rearrangement. Use the approved variants.
2. **The wordmark is artwork, never type.** It is
   `brand/logos/niknote-wordmark.svg`, traced from the supplied lettering.
   Do not re-type "NikNote" in a font and call it the logo.
3. **Neutral canvas, colourful logo.** Roughly 70% neutral surfaces, 15%
   ink/grey, and 15% brand accents combined. A screen does not have to be
   colourful.
4. **Shapes come from the logo** — circle, radial wheel, eight-point star,
   paper scroll, organic wave, triangle. Not random rounded rectangles.
5. **The hard offset shadow is a brand signature, not a UI default.** Use it
   on artwork and selected creative actions. Functional surfaces use soft
   elevation.

## Colour roles

`--nn-blue` is the interaction colour, `--nn-coral` is creativity and
emphasis, `--nn-yellow` is discovery and highlights, `--nn-ink` is type and
outlines, `--nn-ivory` is the canvas.

Display hues are **never** small text colours:

| need | token | why |
|---|---|---|
| primary button with a white label | `--nn-action-primary` `#175BC0` | 6.4:1; `#3285ED` only reaches 3.1:1 |
| links, blue text | `--nn-text-blue` `#1F63C8` | 4.8:1 on ivory |
| coral text | `--nn-text-coral` `#B8352F` | coral itself is a shape colour |
| amber eyebrow labels | `--nn-text-yellow-ink` `#8A5A00` | yellow is a highlighter, not type |

## Typography

| role | face |
|---|---|
| wordmark | the artwork — never type it |
| display headings | Fraunces 700–900 |
| application & body | Manrope 400–600 |
| code | JetBrains Mono 400–500 |
| notes editor content | the editor's own handwriting families |

All three faces are self-hosted in `public/fonts/niknote/` (SIL OFL 1.1): no
third-party font origin, no render-blocking stylesheet, identical rendering
offline in the installed app, and a CSP that does not need
`fonts.googleapis.com`.

## Accessibility

Target WCAG 2.2 AA. Minimum 44px touch targets, visible keyboard focus,
semantic controls, and never colour alone to carry meaning. Every text role in
`brand.tokens.css` was contrast-checked on the surface it is used on; the
display hues were not, which is why they are shapes only.

## Working on the product

```bash
node scripts/sync-brand-mark.mjs      # after editing the symbol SVG
node scripts/build-brand-assets.mjs   # rebuild lockups + PWA icons
npx vitest run src/test/brandIdentity.test.ts src/test/brandConsistency.test.ts
```

The consistency suite fails on an off-palette colour in **hex, `rgb()` or
`hsl()`** notation, on a logo that disagrees with `src/components/brand/markPaths.ts`,
and on a palette that drifted from the sampled values.
