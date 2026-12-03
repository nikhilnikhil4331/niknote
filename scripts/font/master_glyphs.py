"""Extract the glyphs that exist in the master wordmark, as exact outlines.

The master is a single traced drawing: letters touch, so each glyph is cut
with a boolean intersection against its own band. Cut positions come from the
measured thinnest bridges between neighbours, not from guessing.

Anything not in this file is a NEW design — see build_font.py, which is
explicit about which characters are faithful and which are extended.
"""
import re
from pathlib import Path
from fontTools.svgLib.path import parse_path
from fontTools.pens.svgPathPen import SVGPathPen
from pathops import Path as SkPath, op, PathOp

ROOT = Path(__file__).resolve().parents[2]
WORDMARK = ROOT / 'brand/logos/niknote-wordmark.svg'

# Measured from the traced master (see scripts/font/README.md).
X_HEIGHT_TOP = 129.0     # top of n/o/e
CAP_TOP = 40.0           # top of N
BASELINE = 387.0         # sits on the baseline
ASCENDER_TOP = 19.0      # top of the tall flare (the l/k stem)

# Left/right cut for each master glyph, in master coordinates.
#
# These are the measured THINNEST WAISTS between neighbours, not round numbers.
# A slice through a waist leaves a small pointed residue on one side; a slice
# through a fat stroke leaves a visible chunk of the neighbour attached to the
# glyph — which is what made the previous build render "i" with a piece of the
# N's stem welded to it.
BANDS = {
    'N': (30, 350.0),
    'i': (350.0, 504.8),
    'k': (504.8, 635.0),
    'n': (758.0, 888.8),
    'o': (888.8, 1004.8),
    't': (1236.0, 1373.0),
    'e': (1373.0, 1585.0),
}

def _union():
    svg = WORDMARK.read_text()
    total = SkPath()
    for d in re.findall(r'<path[^>]*d="([^"]+)"', svg):
        sp = SkPath()
        parse_path(d, sp.getPen())
        total.addPath(sp)
    return op(total, total, PathOp.UNION)

def _band(x0, x1, y0=-4000, y1=4000):
    b = SkPath()
    b.moveTo(x0, y0); b.lineTo(x1, y0); b.lineTo(x1, y1); b.lineTo(x0, y1); b.close()
    return b

def _contours_with_area(p):
    """Split a path into its contours, each with its own filled area."""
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


def _drop_debris(p, min_fraction=0.08):
    """Remove fragments too small to be part of a letter.

    Slicing a connected drawing leaves thin wedges where a bridge used to join
    two letters. They are attached to the real stem, so they survive as part
    of the same contour — but their filled area is a tiny fraction of the
    glyph. Anything under 8% of the largest contour cannot be a stroke.
    """
    parts = _contours_with_area(p)
    if len(parts) <= 1:
        return p
    biggest = max(a for a, _ in parts)
    keep = None
    for a, q in parts:
        if a < biggest * min_fraction:
            continue
        keep = q if keep is None else op(keep, q, PathOp.UNION)
    return keep if keep is not None else p


def extract():
    """Return {char: (path, bounds)} from the master artwork."""
    u = _union()
    out = {}
    for ch, (a, b) in BANDS.items():
        p = op(u, _band(a, b), PathOp.INTERSECTION)
        p = _drop_debris(p)
        out[ch] = (p, p.bounds)
    return out

def to_commands(path):
    pen = SVGPathPen(None)
    path.draw(pen)
    return pen.getCommands()

if __name__ == '__main__':
    for ch, (p, bb) in sorted(extract().items()):
        print(f'{ch}: bounds {tuple(round(v,1) for v in bb)} '
              f'w={bb[2]-bb[0]:.0f} h={bb[3]-bb[1]:.0f} '
              f'contours={len(list(p.contours))}')
