"""Render text with the built font to an SVG, for eyeballing only.

This is a QA tool: it draws the real outlines from the real font file, so what
it shows is what a browser will show. It is not part of the build.
"""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

ROOT = Path(__file__).resolve().parents[2]
# Which optical size to proof. `python3 preview.py "Text" out.svg 20 text`
# renders the Text face; default is Display so existing proofs keep working.
FACE = sys.argv[4] if len(sys.argv) > 4 else 'display'
FONT = ROOT / ('brand/fonts/NikNoteText.ttf' if FACE == 'text' else 'brand/fonts/NikNoteDisplay.ttf')

def render(text, size=120, fill='#100C0A', bg='#FFFDF5', track=0):
    f = TTFont(FONT)
    cmap = f.getBestCmap()
    gs = f.getGlyphSet()
    upm = f['head'].unitsPerEm
    s = size / upm
    parts = []
    x = 0.0
    for ch in text:
        gn = cmap.get(ord(ch))
        if not gn:
            x += 300 * s
            continue
        pen = SVGPathPen(gs)
        gs[gn].draw(pen)
        # font units are y-up; SVG is y-down, so one flip here, about the baseline
        parts.append(
            f'<g transform="translate({x:.2f},{size:.2f}) scale({s:.5f},{-s:.5f})">'
            f'<path d="{pen.getCommands()}" fill="{fill}"/></g>'
        )
        x += f['hmtx'][gn][0] * s + track
    w = max(80, x + 40)
    h = size * 1.45
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" '
            f'viewBox="0 0 {w:.0f} {h:.0f}"><rect width="100%" height="100%" fill="{bg}"/>'
            + ''.join(parts) + '</svg>')

if __name__ == '__main__':
    text = sys.argv[1] if len(sys.argv) > 1 else 'NikNote'
    out = sys.argv[2] if len(sys.argv) > 2 else '/tmp/preview.svg'
    Path(out).write_text(render(text, size=int(sys.argv[3]) if len(sys.argv) > 3 else 120))
    print('wrote', out)
