# NikNote Display

A typeface built from the supplied logo artwork.

## What is original

`N i k n o t e` — the seven characters the wordmark contains — are **traced
outlines cut from the master artwork**. They are exact.

## What is designed

Every other character is an **original design in the same language**.

## The structural problem, stated plainly

The wordmark is **one connected drawing**, not a set of letters. The `k`
overlaps the `i`; the `o` is a solid mass with no counter because the pen
never lifted. Those overlaps are part of the traced outlines.

That works perfectly when the glyphs spell "NikNote", which is what the
wordmark was drawn for. It does **not** work as a general typeface: typing
`Make` re-draws the overlap between `k` and `e` that only made sense between
`k` and `i`.

Fixing it properly means re-cutting the master letters from separated
skeletons rather than from the shared drawing. That is the next piece of work,
and it cannot be done by nudging numbers.

## Two optical sizes

| file | family | for | drawn from |
|---|---|---|---|
| `NikNoteDisplay.ttf` | NikNote Display | posters, the hero, the wordmark | `N i k n o t e` **traced** from the wordmark |
| `NikNoteText.ttf` | NikNote Text | UI sizes, 14px and up | all seven letters **drawn** to the same design |

### Why a second file

Measured on renders, not guessed: the traced outlines only work at the size
they were drawn for. Every one of the seven has a structural fault that the
wordmark itself hides, because a reader already knows the word:

| glyph | what the traced outline does | at 16px |
|---|---|---|
| `N` | diagonal thins to a sliver, 28 units of air at mid-height | reads as two columns |
| `i` | one solid contour, no counter | reads as a hammer |
| `k` | counter is an 11-unit spike; shares a contour with its neighbours | reads as a blob |
| `n` | left stem is a separate contour that vanishes | reads as a shoulder |
| `o` | solid, no counter | reads as a blob |
| `t` | thin vertical, no crossbar | reads as `l` |
| `e` | solid disc with one hairline slit | reads as a blob |

So the Text face keeps the design — weight, flare, roundness, proportion are
all measured off the masters — but draws the letters. `N i k n o t e k` were
the first to be redrawn; `s w y g` joined them after a render of "Today’s
tasks" and "Continue working" exposed them as shapes rather than characters.

### What the Text face still gets wrong

* **`s` is not finished.** It currently reads closer to a `2` than an `s`.
  Six construction approaches are recorded in `scripts/font/text_glyphs.py`;
  the two-bowl version is the closest but its terminals are closed, which is
  what makes it look like a figure. Everything else in the face is legible
  from 14px up.

The split is also written to `NikNote-Display.json` by the build, so no claim
about which glyphs are original can drift from the binaries.

## Minimum size — a measured limit, not a preference

This face was drawn to be **large**. Below roughly 24px its counters close and
the lettering stops being type and becomes texture. Rendered proof at real
sizes:

| size | rendered | reads as |
|---|---|---|
| 14px | "Continue working" | "Cantinue warking" |
| 15px | "Productivity" | fused `t` and `i` |
| 19px | "NikNote" | "NikN»te" |
| 20px | "Good morning" | "Oxool morxixg" |
| 24px | "Notes" | legible |
| 27px | "Notes" | legible |
| 34px | "NikNote" | clean |

So the rules in the app are:

* **24px floor** for `--nd-font-display` (hero, greeting, section banner).
  `brandIdentity.test.ts` walks the CSS and fails on any smaller use.
* **30px floor** for the wordmark (`WORDMARK_FLOOR`), enforced inside
  `BrandWordmark` so a caller cannot shrink it by asking for a small size.
* Everything smaller — widget titles, rail titles, metric numbers, mobile
  headings — uses the UI face. Typing the logo in the logo's own face at 14px
  does not "look branded"; it looks broken.

## Status

**Work in progress, and honest about it.**

| state | glyphs |
|---|---|
| exact, from the master | `N i k n o t e` |
| usable | `b d g h j l p q u z`, `v w x y`, `A B D E F H I J K L M O P Q R S T U V W X Y`, `0 1 3 4 6 7 9` |
| needs re-cutting | `a c f k n o r s m` at display size, `2 5 8` |

Known defects, still open:

* **`k` carries a wedge** beside the stem. It shares a contour with the stem,
  so area filtering cannot remove it — it needs a manual path edit.
* **`e`, `i`, `t` debris** is fixed (contours under 8% of the glyph's largest
  area are dropped) and the master cuts now sit at the measured waists rather
  than at guessed x positions.

The homepage uses the face for its headline because that is where it is
strongest; body text stays in Manrope.
