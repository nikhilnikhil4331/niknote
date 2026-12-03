"""Slice the traced master wordmark into per-glyph outlines.

Raster tracing would lose the crisp curves; the wordmark is already an exact
vector trace, so glyphs are cut with real boolean operations on the paths.
The letters touch in the original lettering (it is drawn as one piece), so the
cuts are chosen where two neighbours are joined by the thinnest bridge, and
the residue of a bridge stays with the letter it visually belongs to.
"""
import re
from pathlib import Path
from fontTools.svgLib.path import parse_path
from pathops import Path as SkPath, op, PathOp
from fontTools.pens.svgPathPen import SVGPathPen

SRC = Path('brand/logos/niknote-wordmark.svg')

def load_union():
    svg = SRC.read_text()
    total = SkPath()
    for d in re.findall(r'<path[^>]*d="([^"]+)"', svg):
        sp = SkPath()
        parse_path(d, sp.getPen())
        total.addPath(sp)
    return op(total, total, PathOp.UNION)

def band(x0, x1, y0=-4000, y1=4000):
    b = SkPath()
    b.moveTo(x0, y0); b.lineTo(x1, y0); b.lineTo(x1, y1); b.lineTo(x0, y1); b.close()
    return b

# Cut positions: measured ink gaps / thinnest bridges between neighbours.
CUTS = [30, 347.9, 505.2, 637.2, 760.2, 890.1, 1002.5, 1235.1, 1374.7, 1585]
NAMES = ['N', 'ik', 'k2', 'e', 'n', 'o', 'n2', 'o2', 't', 'e2']

def main():
    u = load_union()
    out = {}
    for i in range(len(CUTS) - 1):
        piece = op(u, band(CUTS[i], CUTS[i+1]), PathOp.INTERSECTION)
        out[NAMES[i]] = piece
        print(f'{NAMES[i]:4} x {CUTS[i]:7.1f}..{CUTS[i+1]:7.1f}  bounds {tuple(round(v,1) for v in piece.bounds)}')
    return u, out

if __name__ == '__main__':
    main()
