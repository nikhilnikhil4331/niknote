# NikNote Display

A typeface built from the supplied logo artwork.

## What is original

`N i k n o t e` — the seven characters the wordmark contains — are **traced
outlines from the master artwork**, cut with boolean operations, never
redrawn. They are exact.

Source: `brand/logos/niknote-wordmark.svg` (itself a trace of
`brand/logos/original-master.png`).

## What is designed

Every other character is an **original design in the same language**: heavy
slabs, chunky calligraphic flares, warm asymmetry, generous counters. They are
not claimed to be part of the original logo, because the logo does not contain
them.

The full list is emitted to `niknote-display.glyphs.json` by the build.

## Status

**Work in progress.** The master glyphs are exact. The designed glyphs are
recognisably a family but several still need work before they are fit for
body text — see "Known defects".

Working today: `N i k n o t e`, `a b d g h j l p q r u z`, `v w x y`,
`A B D E F H I J K L M O P Q R S T U V W X Y`, `0 1 3 4 6 7 9`,
and the punctuation set.

Known defects (documented, not hidden):

| glyph | problem |
|---|---|
| `n` (designed) | shoulders flatten into the stem; master `n` is used instead |
| `m` | three stems do not share a shoulder curve |
| `c` | aperture is too small, reads as `o` |
| `s` | curve is coarse at small sizes |
| `2 5 8` | diagonal joins spike |

## Building

```bash
python3 scripts/font/build_font.py     # writes NikNoteDisplay.ttf
python3 scripts/font/preview.py "Text"  # renders a proof SVG
```

Requires `fonttools` and `skia-pathops`.

## Licence

SIL Open Font Licence 1.1, matching the rest of the font set.
