# NikNote Brand Governance

**Version 1.1.0** · Authority for every agent, designer and developer working
on NikNote.

Read this file before changing anything visual. Then read
`brand/brand.identity.json` (machine-readable) and
`brand/brand.tokens.css` (tokens). The product consumes the same values
through `src/brand/identity.ts`.

---

## 1. Authority

The original supplied NikNote logo is the primary visual source of truth for
the entire ecosystem: website, dashboards, mobile apps, editors, AI
interfaces, advertisements, illustrations, animations, presentations,
documents and future extensions.

**Do not independently redesign the NikNote brand.**

Only two files contain hand-authored artwork:

```
brand/logos/niknote-symbol.svg     traced from the supplied PNG
brand/logos/niknote-wordmark.svg   traced from the supplied lettering
```

Every other logo file is composed from those two by
`node scripts/build-brand-assets.mjs`. If you find yourself drawing a logo,
stop — you are about to create a third source of truth.

## 2. Brand DNA

NikNote is a creative productivity workspace combining expressive
retro-modern graphic design with contemporary functional minimalism.

| attribute | definition |
|---|---|
| name | NikNote |
| wordmark | the supplied custom lettering, as artwork |
| category | productivity, creativity, digital workspace |
| primary style | retro-modern graphic design |
| secondary style | contemporary functional minimalism |
| illustration | handcrafted editorial vector art |
| personality | creative, expressive, intelligent, playful, human |
| archetype | The Creator + The Explorer |
| emotional character | freedom, curiosity, clarity, confidence |
| audience | students, creators, professionals |
| philosophy | make thinking visible |
| tagline | **Make room for ideas.** |

It must never look like a generic corporate SaaS template.

Personality scale (design direction, not measured research): creativity 95,
minimalism 85, playfulness 75, professionalism 85, retro 65, modern 90,
warmth 80, corporate 15, decoration 20.

## 3. Logo preservation

Seven elements, seven meanings. Everything in the product derives from these.

| element | appearance | brand meaning |
|---|---|---|
| paper scroll | ivory paper, rolled upper edge | notes, knowledge, writing |
| coral circle | large, slightly organic | creativity, individuality |
| blue wave | thick irregular zigzag | thinking, movement, ideas |
| compass star | eight-point, blue + yellow | discovery, direction, imagination |
| black pointer | solid triangular | action, decisions, navigation |
| offset shadow | hard-edged black depth | confidence, retro character |
| wordmark | heavy distorted lettering | individuality, creative expression |

**Never** replace the star with a generic four-point AI sparkle. **Never**
re-type the wordmark in a font. **Never** recolour, stretch, rearrange or
"clean up" the mark.

## 4. Colour authority

### The five core colours — sampled from the artwork

| colour | hex | role |
|---|---|---|
| NikNote Blue | `#3285ED` | primary interaction |
| NikNote Coral | `#FF8884` | creativity, emphasis |
| NikNote Yellow | `#FFDF72` | discovery, highlights |
| NikNote Ink | `#100C0A` | typography, outlines |
| NikNote Ivory | `#FFFDF5` | primary canvas |

> **Correction from Brand Bible v1.0.** The Bible proposed `#3285F4`,
> `#FF8985`, `#FFE17A`, `#100D0B`. Those are 1–7 units off per channel —
> yellow 20 units — and the Bible itself says they were "proposed, not
> certified". The values above are the modal colour of the large flat regions
> in the master artwork, so they are the ones the product uses. Full
> measurements: `brand/README.md` § Palette reconciliation.

### Functional colours

| colour | hex | purpose |
|---|---|---|
| Leaf Green | `#9ACB70` | habits, positive progress |
| Forest Green | `#397653` | accessible success text |
| Soft Blue | `#E7F0FF` | selected navigation |
| Soft Coral | `#FFE8E5` | creative backgrounds |
| Soft Yellow | `#FFF4CC` | highlights |
| Paper White | `#FFFFFF` | functional surfaces |
| Graphite | `#343230` | secondary typography |
| Muted Grey | `#706D68` | supporting labels |
| Border Grey | `#E4E1D9` | dividers, borders |
| Accessible Blue | `#175BC0` | links, primary buttons |
| Error Red | `#B83240` | errors, destructive |

### Distribution

Neutral 70% · ink/grey 15% · blue 7% · coral 5% · yellow 3%.

A screen does not have to be colourful. The logo is colourful; the canvas is
neutral.

### Gradients

Flat colour is the default. Subtle gradients belong in marketing artwork and
contextual transitions only — never in the dashboard, editor or navigation.

## 5. Typography

| role | face | weights |
|---|---|---|
| wordmark | the artwork | — |
| display headings | **Fraunces** | 700–900 |
| application + body | **Manrope** | 400–600 |
| code / technical | **JetBrains Mono** | 400–500 |
| notes editor | user-selectable handwriting | variable |

All self-hosted in `public/fonts/niknote/` (SIL OFL 1.1). No third-party font
origin, no render-blocking stylesheet.

Scale: marketing hero 64–80/1.05 · app hero 40–48/1.15 · page title 28–32/1.25
· section 20–24/1.35 · card 16–18/1.4 · body 14–16/1.6 · label 12–13/1.5 ·
timer 48–72/1.0 tabular.

Expressive type belongs to brand headings only. Dense functional information
stays plain and highly readable.

## 6. Shape language

Derive UI shapes from the logo, not from a template.

| shape | source | use |
|---|---|---|
| circle | coral circle | timer, avatars, progress |
| radial wheel | compass star | quick actions, navigation |
| angular star | compass | AI, discovery |
| paper rectangle | scroll | notes, documents |
| wavy line | blue wave | activity, loading |
| triangle | pointer | navigation, cursor |
| curved corner | paper roll | cards, panels |
| offset rectangle | black shadow | selected brand actions |

Radius: 6 / 10 / 12 / 16 / 20 / 24 / pill / circle.
Borders: subtle `1px #E4E1D9` · functional `1px #C9C6BE` · brand `2px ink` ·
illustration `3px ink`.

Depth: `--nn-shadow-soft`, `--nn-shadow-panel`, `--nn-shadow-brand`
(3px 3px 0), `--nn-shadow-illustration` (6px 6px 0).

**The hard offset shadow is a brand signature, not a UI default.** Brand
artwork and selected creative actions only. Never every card.

## 7. The Wheel System

The wheel comes from the compass star. It is an interaction system, not
decoration.

| wheel | function |
|---|---|
| Workspace | main quick actions |
| Focus | pomodoro, timer |
| Calendar | date navigation |
| Habit | weekly completion |
| Colour | editor colour selection |
| Arena | AI agent selection |
| Productivity | daily progress |
| Command | contextual actions |
| Money | expense breakdown |
| Template | template categories |

Workspace segments: centre symbol · N Write Note (blue) · NE AI Assistant
(yellow) · E Tasks (coral) · SE Calendar (soft blue) · S Focus Timer (yellow) ·
SW Habits (green) · W Templates (ivory) · NW Upload (coral).

Operable by pointer, touch **and keyboard**, with an accessible list
alternative that is in the DOM at every width, not only on small screens.

**Do not force every feature into a wheel.** Notes lists, settings and the
text editor are better as conventional layouts.

### State of the build

| wheel | status |
|---|---|
| Workspace | **mounted** — DesktopHome, at 1100px and up |
| Focus | catalogued; the timer owns its own duration state, so wiring the dial to it needs a state refactor first |
| Calendar, Habit, Colour, Arena, Productivity, Command, Money, Template | catalogued, not mounted; each surface already has working conventional controls |

The catalogue is a catalogue, not a mandate. A wheel is added to a surface
when it makes that surface faster, and every one lands with its list
alternative and its keyboard path in the same commit.

## 8. Iconography

Two categories, never mixed.

**Functional** — 24×24 grid, 16/20/24/32 sizes, 1.75–2px stroke, round caps
and joins, ink by default, blue when active.

**Brand** — retro illustrated, logo-derived. Shipped in `brand/icons/`:
notes, tasks, calendar, ai-assistant, arena, focus-timer, habits, money,
templates, playground, search, premium, trash-empty.

## 9. Illustration

Retro cartoon vector, 1960s–1980s graphic language, bold black outlines,
restricted brand palette, organic and slightly imperfect geometry, flat or
simple 2D, generous negative space, playful but mature.

Never: 3D plastic characters, purple AI robots, photorealistic corporate
artwork, unrelated gradients.

## 10. Motion

Short and purposeful, derived from the logo: paper unfolding, wave drawing,
star expanding, pointer moving, shadow compressing on press.

120 / 180 / 200 / 300 ms, logo reveal 1600 ms once. Full spec:
`brand/motion.guidelines.md`.

The final frame of any logo animation must match the approved logo. Respect
`prefers-reduced-motion`. Never animate continuously.

## 11. Light and dark

Light: ivory canvas, white surfaces, ink type, controlled blue/coral/yellow.
Dark: warm graphite (`#141413` / `#1E1E1C` / `#292927`), ivory type, muted
accents. Dark is its own environment — not an inverted light theme, and not
neon.

## 12. Voice

Short, human, useful. Approved strings live in `brand/brand.voice.md` and
`brand.identity.json` → `brand.voice.examples`.

Banned: "unlock your limitless potential", "revolutionize your productivity",
"game-changing", robotic microcopy, decorative emoji.

Every state gets words: loading, saving, empty, error, offline.

## 13. Accessibility

WCAG 2.2 AA. 44px touch targets, visible focus, semantic controls, readable
contrast. Never colour alone. Never sacrifice usability to reproduce a
decorative element.

## 14. Before you start any task

1. Read `BRAND_GUIDELINES.md` (this file).
2. Read `brand/brand.identity.json`.
3. Inspect the approved logo assets in `brand/logos/`.
4. Inspect `brand/brand.tokens.css` and `src/brand/identity.ts`.
5. Inspect existing components and working functionality.
6. Reuse approved components.
7. Do not hardcode colours, fonts, shadows or spacing.
8. Do not create a competing design system.

## 15. Before you deliver

- [ ] Original logo preserved
- [ ] Sampled palette used
- [ ] Typography follows the hierarchy
- [ ] Shapes reflect logo geometry
- [ ] Icons consistent
- [ ] Animations purposeful and reduced-motion safe
- [ ] Accessible (contrast, focus, targets, not colour-alone)
- [ ] Works on mobile and desktop
- [ ] Existing functionality preserved
- [ ] No generic AI visual patterns
- [ ] No fake or placeholder controls
- [ ] Every deviation reported with its reason

## 16. Known remaining work

Honest list, so the next person does not have to rediscover it.

1. **`src/components/desktop/signature.css`** still holds pre-brand corner
   values (7px, 8px, 9px, 99px) and a few bespoke radii across the dashboard.
   The brand guard deliberately covers only `wheel.css` for now; widening it
   means migrating those values, which is a design-system pass, not a rename.
2. **`src/components/mobile/mobile.css`** is a single-line minified file with
   ~18 literal uses of the deep-blue hex. Hue values now flow through tokens in
   `mobile-brand.css`, but the mobile component sheet was not rewritten — doing
   so by script risks the same over-deletion that hit the font file once.
3. **Nine wheels are catalogued but unmounted** (§7). Mounting Focus needs the
   timer's duration state lifted; the others need surfaces where a dial beats
   the existing control.
4. **Screenshots and OG images** still show the pre-brand type. They are
   generated by the asset scripts and need a regeneration run with the new
   faces installed.
5. **Landing-page sections** were written against the old palette. They inherit
   the new tokens correctly, but the *compositions* (a blue-tinted hero
   gradient here, a purple-ish swatch there) were authored for the previous
   look. `Hub.tsx` has a cool-blue radial gradient that should become ivory +
   sun.

Nothing above is a correctness bug: no broken control, no unreadable text, no
missing focus ring. It is finish work.

## Final principle

Every NikNote product must look like it belongs to the same brand,
regardless of which agent, developer or designer built it.

Creativity is encouraged **within** the brand system. Uncontrolled visual
inconsistency is not.
