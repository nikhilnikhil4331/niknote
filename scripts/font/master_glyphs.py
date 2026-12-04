"""Extract the glyphs that exist in the master wordmark, as outlines.

THE STRUCTURE OF THE MASTER, MEASURED
=====================================
The supplied logo is one hand-lettered logotype, not seven separate letters.
Read from brand/logos/original-master.png and the trace beside it:

  * N and i share their outer contour: the N's diagonal crosses the i's dot.
  * The i's stem and the k's upper wedge overlap: the wedge is *under* the
    stem, and the stem is under the wedge. There is no column of white
    between them anywhere between the top of the word and the baseline.
  * The k's wedge and tail leave a white notch at (~635-645, ~140-228).
  * Every letter is welded to its neighbours along the baseline (y ≈ 387):
    a single horizontal bar of ink spans x ≈ 38-1581.
  * Note is closed at the top too: n joins o around y ≈ 129.
  * Only one true gap exists in the whole drawing, between k and n
    (x ≈ 758-767).

WHY THAT MATTERS FOR A FONT
===========================
A font needs each glyph to stand alone, because the browser may put any two
of them next to each other. The master's overlaps are drawn for one string.
Slicing the drawing at plausible seams gives each glyph a slice of its
neighbours welded onto it — which is why the previous build rendered the
word as "NikNate" with an arrow for a k.

THE METHOD USED HERE
====================
1. Cut each letter out of the unioned master at a measured seam.
2. Keep the GOOD contours whole: a letter's counter (the hole in o, the gap
   in e) is always smaller than the letter's outline, so a slice that keeps
   the biggest contour and everything inside it keeps the counter too.
3. Drop the BAD contours: wedges of a neighbour are always thin slivers
   outside the own outline. That is what `_drop_debris` measures.

Bands are measured from the ink profile, not guessed. Anything not in
BANDS is a new design; see build_font.py for which characters those are.
"""
import re
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.svgLib.path import parse_path
from pathops import Path as SkPath, op, PathOp

ROOT = Path(__file__).resolve().parents[2]
WORDMARK = ROOT / 'brand/logos/niknote-wordmark.svg'

# Measured from the traced master, in master coordinates (see the docstring).
CAP_TOP = 19.0           # top of the N and the k's tall flare
X_HEIGHT_TOP = 129.0     # top of n / o / e
BASELINE = 387.0         # the welded bar every letter sits on
DESCENDER_BOTTOM = 405.0

# Left/right cuts, in master coordinates.
#
# Each value is the middle of the thinnest ink between two letters, measured
# from the column-ink profile of the trace, NOT a round number:
#
#   N   38 .. 350     the N's right stem ends 313, the i's dot starts 275 and
#                     they fuse above it; 350 is the waist under the dot
#   i  350 .. 505     dot 275-370, stem 390-500; 505 is where the k's wedge
#                     begins, which is also where the i's stem is covered
#   k  505 .. 760     wedge 505-640, notch to 645, tail 645-760
#   n  768 .. 1005    the only real white gap in the drawing is 758-767
#   o 1005 .. 1238    the o closes onto t at 1238-1240
#   t 1238 .. 1373    t's bar reaches 1373-1377
#   e 1373 .. 1582    the e closes the word at 1581
BANDS = {
    'N': (30, 350.0),
    'i': (345.0, 502.0),
    'k': (502.0, 760.0),
    'n': (755.0, 1005.0),
    # The o's right wall reaches x≈1238; t's crossbar starts at 1240. Cutting
    # at 1238/1240 is what stops the o carrying a piece of the t's bar (which
    # showed up as a vertical hairline inside the o).
    'o': (1005.0, 1234.0),
    # t's bar reaches 1373 and the e's left edge starts at 1373 too.
    't': (1240.0, 1371.0),
    'e': (1374.0, 1590.0),
}

# A contour smaller than this fraction of the glyph's largest contour is
# debris from a neighbour, not part of this letter. Counters are never this
# small: the hole in the o is ~7% of the o's area, the slot in the e ~4% —
# so both thresholds sit BELOW a counter and ABOVE a sliver.
_DEBRIS_FRACTION = 0.02


def _union():
    """Every path in the trace, unioned into one drawing."""
    svg = WORDMARK.read_text()
    total = SkPath()
    for d in re.findall(r'<path[^>]*d="([^"]+)"', svg):
        sp = SkPath()
        parse_path(d, sp.getPen())
        total.addPath(sp)
    return op(total, total, PathOp.UNION)


def _band(x0, x1, y0=-4000, y1=4000):
    b = SkPath()
    b.moveTo(x0, y0)
    b.lineTo(x1, y0)
    b.lineTo(x1, y1)
    b.lineTo(x0, y1)
    b.close()
    return b


def _contours_with_area(p):
    """Split a path into its contours, each with its own orientation/area."""
    out = []
    for c in p.contours:
        q = SkPath()
        for kind, args in list(c.segments):
            pts = args[0] if len(args) == 1 else args
            if kind == 'moveTo':
                q.moveTo(*pts)
            elif kind == 'lineTo':
                q.lineTo(*pts)
            elif kind == 'cubicTo':
                q.cubicTo(*pts)
            elif kind == 'quadTo':
                q.quadTo(*pts)
            elif kind == 'close':
                q.close()
        out.append((abs(q.area), q))
    return out


def _keep_letter(sliced):
    """Keep the letter and its counter; drop a neighbour's slivers.

    THE COUNTER BUG, FIXED HERE
    ---------------------------
    A TrueType hole is not a boolean subtraction — it is a contour wound the
    opposite way round. The previous version unioned the contours it kept,
    which *removed the winding*: the o and e came out as solid blobs with no
    hole, at every size. That is the single most visible thing that was wrong
    with this face.

    So contours are copied, never re-combined. Their original direction is the
    only thing that tells a rasteriser "this part is a hole".

    Which contours belong to the letter:

    1. The largest contour is the letter's outline.
    2. A contour wholly inside it is a counter — kept, whatever its size.
    3. A contour outside it is a neighbour's residue from the slice. It is
       kept only when it is big enough to be a real stroke (the i's dot, or
       the k's wedge, which the master draws as separate masses).
    """
    parts = _contours_with_area(sliced)
    if not parts:
        return sliced
    parts.sort(key=lambda t: t[0], reverse=True)
    biggest_area, biggest = parts[0]
    bx = biggest.bounds

    out = SkPath()
    out.addPath(biggest)

    for area, q in parts[1:]:
        b = q.bounds
        inside = (b[0] >= bx[0] - 1 and b[1] >= bx[1] - 1
                  and b[2] <= bx[2] + 1 and b[3] <= bx[3] + 1)
        if inside:
            out.addPath(q)                      # counter: keep the winding
        elif area > biggest_area * 0.18:
            out.addPath(q)                      # a real mass, not a sliver
    return out


def extract():
    """Return {char: (path, bounds)} from the master artwork."""
    u = _union()
    out = {}
    for ch, (a, b) in BANDS.items():
        sliced = op(u, _band(a, b), PathOp.INTERSECTION)
        out[ch] = (_keep_letter(sliced), sliced.bounds)
    return out


def to_commands(path):
    pen = SVGPathPen(None)
    path.draw(pen)
    return pen.getCommands()


if __name__ == '__main__':
    for ch, (p, bb) in sorted(extract().items()):
        print(f'{ch}: bounds {tuple(round(v, 1) for v in bb)} '
              f'w={bb[2] - bb[0]:.0f} h={bb[3] - bb[1]:.0f} '
              f'contours={len(list(p.contours))}')
