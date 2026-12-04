"""Fail the build if a master letter stops being a letter.

This is the check that would have caught the shipped bug: the font existed, the
tests passed, and yet "NikNote" rendered as "NikNate" with an arrow for a k,
because the o and e had lost their counters and the k had lost its wedge.

It reads the built TTF and asserts the GEOMETRY, not the file:

  * o and e carry a counter (a hole wound against the outline)
  * i and k keep their detached masses (dot, wedge)
  * no glyph is wider than the band it was cut from (i.e. kept a neighbour)
  * ascenders are taller than x-height letters
  * every letter stands on the same baseline

Run it after build_font.py; it exits non-zero on failure.
"""
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'brand/fonts/NikNoteDisplay.ttf'

# Band widths in master units, from master_glyphs.BANDS. Converted at the
# build's 700/347 scale below.
BANDS = {'N': 320, 'i': 157, 'k': 258, 'n': 250, 'o': 233, 't': 135, 'e': 216}
SCALE = 700 / 347
SIDEBEARING = 18


def contours_of(glyph):
    """Return [(points, signed_area)] for each closed contour of a glyph."""
    pen = RecordingPen()
    glyph.draw(pen)
    contours, current = [], []
    for op, args in pen.value:
        if op == 'moveTo':
            if len(current) > 2:
                contours.append(current)
            current = [args[0]]
        elif op in ('lineTo', 'qCurveTo', 'curveTo'):
            for pt in args:
                if pt is not None:
                    current.append(pt)
        elif op == 'closePath':
            if len(current) > 2:
                contours.append(current)
            current = []
    if len(current) > 2:
        contours.append(current)

    out = []
    for pts in contours:
        area = 0.0
        for i in range(len(pts)):
            x0, y0 = pts[i]
            x1, y1 = pts[(i + 1) % len(pts)]
            area += x0 * y1 - x1 * y0
        out.append((pts, area / 2))
    return out


def main():
    if not FONT.exists():
        sys.exit(f'FAIL: {FONT} does not exist — run build_font.py')

    font = TTFont(FONT)
    cmap = font.getBestCmap()
    gs = font.getGlyphSet()
    hmtx = font['hmtx']

    failures = []
    geom = {}

    for ch in BANDS:
        name = cmap.get(ord(ch))
        if not name:
            failures.append(f'{ch}: not encoded in the font')
            continue
        cs = contours_of(gs[name])
        bp = BoundsPen(gs)
        gs[name].draw(bp)
        x0, y0, x1, y1 = bp.bounds
        geom[ch] = {
            'contours': len(cs),
            'width': x1 - x0,
            'height': y1 - y0,
            'foot': y0,
            'advance': hmtx[name][0],
            'areas': [a for _, a in cs],
        }

        # A counter is wound against the outline. Count them by sign.
        pos = sum(1 for a in geom[ch]['areas'] if a > 0)
        neg = sum(1 for a in geom[ch]['areas'] if a < 0)
        geom[ch]['holes'] = min(pos, neg)

    def check(cond, msg):
        if not cond:
            failures.append(msg)

    # 1. Counters. The o is a bowl with a hole; the e has an opening.
    for ch in ('o', 'e'):
        if ch in geom:
            check(geom[ch]['holes'] >= 1,
                  f'{ch}: no counter (holes={geom[ch]["holes"]}, contours={geom[ch]["contours"]})')

    # 2. Detached masses: the i's dot and the k's wedge.
    for ch in ('i', 'k'):
        if ch in geom:
            check(geom[ch]['contours'] >= 2,
                  f'{ch}: lost a detached mass (contours={geom[ch]["contours"]})')

    # 3. No glyph wider than its band.
    for ch, band in BANDS.items():
        if ch not in geom:
            continue
        allowed = band * SCALE + SIDEBEARING * 2
        check(geom[ch]['width'] <= allowed,
              f'{ch}: {geom[ch]["width"]:.0f}u wide, band allows {allowed:.0f}u — kept a neighbour')

    # 4. Ascenders taller than x-height letters.
    if all(c in geom for c in 'Nkn'):
        xh = max(geom['n']['height'], geom['o']['height'], geom['e']['height'])
        check(geom['N']['height'] > xh, 'N is not taller than the x-height letters')
        check(geom['k']['height'] > xh, 'k is not taller than the x-height letters')

    # 5. One baseline.
    feet = [geom[c]['foot'] for c in BANDS if c in geom]
    if feet:
        check(max(feet) - min(feet) < 60, f'letters do not share a baseline: {sorted(feet)}')

    if failures:
        print('FAIL: the Display face has letters that are not letters:')
        for f in failures:
            print(f'  - {f}')
        print()
        for ch, g in sorted(geom.items()):
            print(f'  {ch}: {g["contours"]} contours, {g["holes"]} holes, '
                  f'{g["width"]:.0f}x{g["height"]:.0f}u, foot {g["foot"]:.0f}u')
        sys.exit(1)

    print('Display face verified:')
    for ch, g in sorted(geom.items()):
        print(f'  {ch}: {g["contours"]} contours, {g["holes"]} holes, '
              f'{g["width"]:.0f}x{g["height"]:.0f}u, foot {g["foot"]:.0f}u')


if __name__ == '__main__':
    main()
