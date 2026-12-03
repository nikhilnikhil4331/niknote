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
BANDS = {
    'N': (30, 345),
    'i': (345, 505),      # dot + stem
    'k': (505, 637),
    'n': (760, 890),
    'o': (890, 1002),
    't': (1235, 1375),
    'e': (1375, 1585),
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

def extract():
    """Return {char: (path, bounds)} from the master artwork."""
    u = _union()
    out = {}
    for ch, (a, b) in BANDS.items():
        p = op(u, _band(a, b), PathOp.INTERSECTION)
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
