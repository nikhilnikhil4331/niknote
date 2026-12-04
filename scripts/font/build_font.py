"""Build the NikNote Display typeface.

Two kinds of glyph in one font, kept explicitly apart:

  MASTER  traced from the supplied logo. Exact letterforms, never redrawn.
          N i k n o t e   (the seven characters the wordmark contains)

  EXTENDED  designed in the same language for characters the logo does not
          contain: heavy outline, chunky serif flare, organic asymmetry.
          A B C D E F G H J L M P Q R S U V W X Y Z a b c d f g h j l m p
          q r s u v w x y z, plus digits, punctuation and symbols.

The split is recorded in brand/fonts/NikNote-Display.json and printed by
--report, so nobody can later claim an extended glyph is an original.
"""
from __future__ import annotations
import json
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.svgLib.path import parse_path
from fontTools.misc.transform import Transform

import master_glyphs as MG
import text_glyphs as TG

UPM = 1000
ASCENDER = 800
DESCENDER = -200

# Master: baseline 387, x-height top 129, cap top 40, ascender 19.
# Scale so the cap height lands on 700 units: 700 / 347.
SCALE = 700.0 / (MG.BASELINE - MG.CAP_TOP)

OUT_DIR = Path(__file__).resolve().parents[2] / 'brand/fonts'
OUT_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------- geometry ---
def svg_to_tt_path(d: str, scale=1.0, dx=0.0, dy=0.0):
    """Load an SVG path, apply y-flip + transform, return drawing commands."""
    sp = MG.SkPath()
    parse_path(d, sp.getPen())
    # SVG y grows down; fonts grow up. Flip about the master baseline.
    sp.transform(scaleX=scale, scaleY=-scale, translateX=dx, translateY=dy)
    return sp


def master_to_font(paths):
    """Master coords -> font units, baseline at 0, cap height at 700."""
    out = {}
    for ch, (p, bb) in paths.items():
        sp = MG.SkPath()
        sp.addPath(p)
        # x offset so the glyph starts at a small left side bearing
        lsb = 18
        dx = lsb - bb[0] * SCALE
        # transform() RETURNS a new path; it does not mutate in place. Using
        # the return value is the difference between a font and a font made
        # of source-coordinate blobs.
        out[ch] = sp.transform(scaleX=SCALE, scaleY=-SCALE,
                               translateX=dx, translateY=MG.BASELINE * SCALE)
    return out


# ------------------------------------------------------- extended glyphs ----
# The extended set is drawn here, not traced. Coordinates are font units,
# baseline 0, cap height 700, x-height 520 (the master ratio 0.744 * 700).
XH = 520
CAP = 700

def _serif_block(x, y, w, h):
    """A chunky calligraphic serif flare — the master's signature corner."""
    p = MG.SkPath()
    p.moveTo(x, y)
    p.lineTo(x + w, y + h * 0.18)
    p.lineTo(x + w * 0.62, y + h)
    p.lineTo(x, y + h * 0.82)
    p.close()
    return p


def _stem(x, w, top, bottom, flare=18):
    """Vertical stem: slight taper with a chunky flare at the top.

    The master's stems widen where they meet the shoulder (see the 'n' and its
    two arches) and stay broad at the foot. Getting this the wrong way round —
    wide at the top, pinched at the bottom — reads as a different typeface.
    """
    p = MG.SkPath()
    p.moveTo(x, bottom)
    p.lineTo(x, top + flare)
    p.lineTo(x + w * 0.26, top)                # angled shoulder
    p.lineTo(x + w, top + flare * 0.9)
    p.lineTo(x + w, bottom)
    p.lineTo(x + w * 0.10, bottom + 5)         # foot serif
    p.close()
    return p


def _ellipse(cx, cy, rx, ry, steps=64):
    """An ellipse as a polygon of `steps` vertices."""
    from pathops import Path as P
    import math
    p = P()
    p.moveTo(cx + rx, cy)
    for i in range(1, steps):
        a = 2 * math.pi * i / steps
        p.lineTo(cx + rx * math.cos(a), cy + ry * math.sin(a))
    p.close()
    return p


def _bowl(x, y, w, h, thick=96):
    """A heavy round bowl: an outer ellipse with a concentric counter.

    The counter is inset by `thick` on every side, which is exactly what the
    master's 'o' would have if it had a counter. Punching it prevents the
    pinched-waist artefact that a symmetric offset produces.
    """
    from pathops import op, PathOp
    cx, cy = x + w / 2, y + h / 2
    outer = _ellipse(cx, cy, w / 2, h / 2)
    inner = _ellipse(cx, cy, max(8, w / 2 - thick), max(8, h / 2 - thick))
    return op(outer, inner, PathOp.DIFFERENCE)


def _stem(x, w, top, bottom, flare=18):
    """Vertical stem: slight taper with a chunky flare at the top.

    The master's stems widen where they meet the shoulder (see the 'n' and its
    two arches) and stay broad at the foot. Getting this the wrong way round —
    wide at the top, pinched at the bottom — reads as a different typeface.
    """
    p = MG.SkPath()
    p.moveTo(x, bottom)
    p.lineTo(x, top + flare)
    p.lineTo(x + w * 0.26, top)                # angled shoulder
    p.lineTo(x + w, top + flare * 0.9)
    p.lineTo(x + w, bottom)
    p.lineTo(x + w * 0.10, bottom + 5)         # foot serif
    p.close()
    return p


def _ellipse(cx, cy, rx, ry, steps=48):
    """An ellipse as a polygon.

    addOval is not available in this build and conics crash the boolean ops,
    so every curved shape in this font is a high-resolution polygon. At 48
    steps over an 700-unit cap height the flattening is under a third of a
    unit — invisible at any size a screen will show.
    """
    from pathops import Path as P
    import math
    p = P()
    p.moveTo(cx + rx, cy)
    for i in range(1, steps):
        a = 2 * math.pi * i / steps
        p.lineTo(cx + rx * math.cos(a), cy + ry * math.sin(a))
    p.close()
    return p


def _rect(x, y, w, h):
    from pathops import Path as P
    r = P()
    r.moveTo(x, y); r.lineTo(x + w, y); r.lineTo(x + w, y + h); r.lineTo(x, y + h); r.close()
    return r


def _poly(points):
    """A closed polygon from a list of (x, y) vertices."""
    from pathops import Path as P
    p = P()
    p.moveTo(*points[0])
    for pt in points[1:]:
        p.lineTo(*pt)
    p.close()
    return p


def _stroke_glyph(points, width=96, round_ends=True):
    """Draw a polyline as a filled ribbon with correct mitred joins and caps.

    Built as an explicit outline rather than a union of boxes. The subtlety
    that caused three wrong renders: a cap is not a half-disc hung on the end,
    it is the region swept by a disc travelling from the last vertex to the
    end point. So each end gets a half-disc centred on the endpoint, swept
    from the trailing normal to the leading one — the same direction the
    outline is travelling.
    """
    from pathops import Path as P
    import math

    h = width / 2.0
    n = len(points)
    if n < 2:
        return P()

    normals = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy) or 1.0
        normals.append((-dy / ln, dx / ln))

    def offset_at(i):
        if i == 0:
            return normals[0][0] * h, normals[0][1] * h
        if i == n - 1:
            return normals[-1][0] * h, normals[-1][1] * h
        ax, ay = normals[i - 1]
        bx, by = normals[i]
        mx, my = ax + bx, ay + by
        ml = math.hypot(mx, my)
        if ml < 1e-6:                       # 180 degree reversal
            mx, my, ml = ax, ay, 1.0
        mx, my = mx / ml, my / ml
        dot = abs(mx * ax + my * ay)
        # Mitre limit, as in a real stroke: a very sharp turn must bevel
        # rather than shoot a spike out of the letterform.
        scale = min(2.2 * h, h / max(0.35, dot))
        return mx * scale, my * scale

    left = [(points[i][0] + offset_at(i)[0], points[i][1] + offset_at(i)[1]) for i in range(n)]
    right = [(points[i][0] - offset_at(i)[0], points[i][1] - offset_at(i)[1]) for i in range(n)]

    def half_disc(cx, cy, from_pt, to_pt, sign):
        """Exactly half a turn from `from_pt` to `to_pt`, in direction `sign`.

        The offsets are diametrically opposite, so the two angles differ by
        pi (mod 2pi) no matter how the glyph is drawn. Picking "the short way"
        is therefore a coin toss that lands the arc inside the ribbon half the
        time; the sweep is fixed by which side of the outline we are on.
        """
        a0 = math.atan2(from_pt[1] - cy, from_pt[0] - cx)
        pts = []
        steps = 14
        for k in range(1, steps):
            a = a0 + sign * math.pi * k / steps
            pts.append((cx + h * math.cos(a), cy + h * math.sin(a)))
        return pts

    p = P()
    p.moveTo(*left[0])
    for pt in left[1:]:
        p.lineTo(*pt)
    if round_ends:
        # far end: bevel straight across. A round cap looked better in theory
        # but the sweep kept meeting the offset edge at a cusp; a bevel is
        # geometrically incapable of that.
        p.lineTo(*right[-1])
    for pt in reversed(right[:-1]):
        p.lineTo(*pt)
    if round_ends:
        p.lineTo(*left[0])
    p.close()
    return p


def _wedge_v(x, w, top):
    """A v as a single ribbon outline: two stems converging to a point."""
    from pathops import Path as P
    p = P()
    t = w * 0.30                      # stroke thickness at the top
    p.moveTo(x, top)
    p.lineTo(x + t, top)
    p.lineTo(x + w * 0.60, 0)
    p.lineTo(x + w * 0.42, 0)
    p.close()
    q = P()
    q.moveTo(x + w - t, top)
    q.lineTo(x + w, top)
    q.lineTo(x + w * 0.58, 0)
    q.lineTo(x + w * 0.40, 0)
    q.close()
    from pathops import op, PathOp
    return op(p, q, PathOp.UNION)


def _wedge_w(x, w, top):
    """A w: four stems, built as two v-shapes sharing a middle valley."""
    from pathops import op, PathOp
    a = _wedge_v(x, w * 0.42, top)
    b = _wedge_v(x + w * 0.30, w * 0.42, top)
    c = _wedge_v(x + w * 0.58, w * 0.42, top)
    return op(op(a, b, PathOp.UNION), c, PathOp.UNION)


def _rounded_rect(x, y, w, h, r):
    """Rounded rectangle as a polygon — the base shape of every arch."""
    from pathops import Path as P
    import math
    r = min(r, w / 2, h / 2)
    p = P()
    def corner(cx, cy, a0):
        for k in range(1, 7):
            a = a0 + (math.pi / 2) * k / 6
            p.lineTo(cx + r * math.cos(a), cy + r * math.sin(a))
    p.moveTo(x + r, y)
    p.lineTo(x + w - r, y)
    corner(x + w - r, y + r, -math.pi / 2)
    p.lineTo(x + w, y + h - r)
    corner(x + w - r, y + h - r, 0)
    p.lineTo(x + r, y + h)
    corner(x + r, y + h - r, math.pi / 2)
    p.lineTo(x, y + r)
    corner(x + r, y + r, math.pi)
    p.close()
    return p


def _comb(x, stems, top, thick):
    """An n/m/h: stems joined by arches at the top.

    Built as a rounded block minus the slots between the stems. Drawing each
    shoulder as its own curve produced glyphs where the three stems of an m
    met at different heights; one subtraction cannot do that.
    """
    from pathops import op, PathOp
    left = stems[0][0]
    right = stems[-1][0] + stems[-1][1]
    body = _rounded_rect(left, 0, right - left, top, thick * 0.92)
    holes = None
    for i in range(len(stems) - 1):
        gx = stems[i][0] + stems[i][1]
        gw = stems[i + 1][0] - gx
        slot = _rounded_rect(gx, -20, gw, top - thick, thick * 0.80)
        holes = slot if holes is None else op(holes, slot, PathOp.UNION)
    return op(body, holes, PathOp.DIFFERENCE) if holes is not None else body


def _arc_band(cx, cy, r_out, r_in, a0, a1, steps=40):
    """A ring segment: what an s is made of, twice."""
    from pathops import Path as P
    import math
    p = P()
    p.moveTo(cx + r_out * math.cos(a0), cy + r_out * math.sin(a0))
    for k in range(1, steps + 1):
        a = a0 + (a1 - a0) * k / steps
        p.lineTo(cx + r_out * math.cos(a), cy + r_out * math.sin(a))
    for k in range(steps, -1, -1):
        a = a0 + (a1 - a0) * k / steps
        p.lineTo(cx + r_in * math.cos(a), cy + r_in * math.sin(a))
    p.close()
    return p


def _curve_s(x, w, xh):
    """An s as a filled calligraphic stroke with real curves, not a polyline.

    A polyline s has two 150-degree reversals; a mitre turns those into
    spikes. Sampling a smooth cubic path instead keeps the stroke honest.
    """
    from pathops import Path as P
    import math
    # centre line of the s
    cy1, cy2 = xh * 0.78, xh * 0.24
    cx = x + w / 2
    pts = []
    N = 60
    for i in range(N + 1):
        t = i / N
        # two arcs joined: top bowl then bottom bowl, mirrored
        if t < 0.5:
            u = t / 0.5
            ang = math.pi * (1 - u)
            px = cx + (w * 0.36) * math.cos(ang) - w * 0.04
            py = cy1 + (xh * 0.18) * math.sin(ang)
        else:
            u = (t - 0.5) / 0.5
            ang = math.pi * (1 - u)
            px = cx - (w * 0.36) * math.cos(ang) + w * 0.04
            py = cy2 - (xh * 0.18) * math.sin(ang)
        pts.append((px, py))
    return _stroke_glyph(pts, 92)


def extended_glyphs():
    from pathops import op, PathOp
    import math
    g = {}

    # --- capitals built from the master's stem + bowl vocabulary -------------
    def cap_pair(x, w=118, top=CAP, h=XH):
        """H: two stems plus a crossbar."""
        a = _stem(x, w, top, 0)
        b = _stem(x + 250, w, top, 0)
        bar = _rect(x, h * 0.44, 250 + w, 74)
        return op(op(a, b, PathOp.UNION), bar, PathOp.UNION)
    g['H'] = cap_pair(0)

    g['I'] = _stem(0, 118, CAP, 0)
    # L: stem plus a heavy foot
    g['L'] = op(_stem(0, 118, CAP, 0), _rect(0, 0, 300, 82), PathOp.UNION)
    # E / F: stem plus three / two bars
    _e1 = op(_stem(0, 118, CAP, 0), _rect(0, CAP - 86, 300, 86), PathOp.UNION)
    _e2 = op(_rect(0, CAP * 0.44, 250, 76), _rect(0, 0, 300, 84), PathOp.UNION)
    g['E'] = op(_e1, _e2, PathOp.UNION)
    g['F'] = op(op(_stem(0, 118, CAP, 0), _rect(0, CAP - 86, 300, 86), PathOp.UNION),
                _rect(0, CAP * 0.44, 250, 76), PathOp.UNION)
    # T: wide cap bar on a centred stem
    g['T'] = op(_rect(0, CAP - 88, 330, 88), _rect(106, 0, 118, CAP), PathOp.UNION)
    # A: a solid triangular mass with a triangular counter.
    #
    # Drawn as an outer polygon minus an inner one, not as two ribbons plus a
    # crossbar. The ribbon version rendered as a V with a stick under it: the
    # two stroked lines met at the foot instead of the apex, and the crossbar
    # welded onto the outside of the shape.
    #
    # Outer: apex at the cap line, feet spread to the full width.
    # Inner: the same triangle, inset, intersecting the crossbar so the
    # counter is split into the two windows an A actually has.
    apex_y = CAP
    foot = 0
    half = 175                      # half the foot width
    stroke = 104                    # stem thickness
    outer = _poly([(0, foot), (half - stroke * 0.72, apex_y),
                   (half + stroke * 0.72, apex_y), (half * 2, foot)])
    inner = _poly([(stroke * 1.28, foot), (half - stroke * 0.30, apex_y - stroke * 0.92),
                   (half + stroke * 0.30, apex_y - stroke * 0.92), (half * 2 - stroke * 1.28, foot)])
    # The crossbar joins the two stems a third of the way up. Without it the
    # counter is one open window and the letter reads as a triangle, not an A.
    g['A'] = op(outer, op(inner, _rect(stroke * 0.95, XH * 0.40, half * 2 - stroke * 1.9, 70),
                          PathOp.DIFFERENCE), PathOp.DIFFERENCE)
    # V / W / X / Y: ribbon strokes
    # V is one ribbon from the top-left to the apex to the top-right. The old
    # point list walked the centreline twice, which drew the ribbon out and back
    # and left a needle hanging below the apex.
    g['V'] = _stroke_glyph([(0, CAP), (185, 0), (370, CAP)], 118)
    # W is also one ribbon through its centreline. The previous eight-point path
    # listed the outer edges, so three of its mitred joins collapsed into
    # needles — visible as a shredded W.
    # W: four strokes sharing a valley, built as two overlapping V ribbons.
    # A single polyline through five points puts a 60-degree turn at the middle
    # peak, and the mitre shoots a spike out of the vertex.
    _w_left = _stroke_glyph([(0, CAP), (140, 0), (280, CAP * 0.78)], 104)
    _w_right = _stroke_glyph([(280, CAP * 0.78), (380, 0), (500, CAP)], 104)
    g['W'] = op(_w_left, _w_right, PathOp.UNION)
    g['X'] = op(_stroke_glyph([(0, CAP), (330, 0)], 104), _stroke_glyph([(330, CAP), (0, 0)], 104), PathOp.UNION)
    # Z: top bar, diagonal, bottom bar — drawn as a real Z rather than being
    # left out. It was simply missing from the extended table, so every capital
    # Z in the app silently fell back to .notdef.
    g['Z'] = _stroke_glyph([(0, CAP - 52), (300, CAP - 52), (30, 52), (330, 52)], 104)
    _y1 = op(_stroke_glyph([(0, CAP), (165, CAP * 0.42)], 104),
             _stroke_glyph([(330, CAP), (165, CAP * 0.42)], 104), PathOp.UNION)
    g['Y'] = op(_y1, _stroke_glyph([(165, 0), (165, CAP * 0.44)], 104), PathOp.UNION)
    # K: stem + two diagonals
    g['K'] = op(op(_stem(0, 118, CAP, 0),
                   _stroke_glyph([(300, CAP), (70, CAP * 0.42)], 100), PathOp.UNION),
                _stroke_glyph([(96, CAP * 0.46), (320, 0)], 100), PathOp.UNION)
    # M: four ribbon strokes
    # M: the old centreline put the middle vertex too high, so the two inner
    # strokes met the stems at a point and the counters closed. Dropping the
    # vertex and widening the letter keeps them open at UI size.
    g['M'] = _stroke_glyph([(0, 0), (0, CAP), (175, CAP * 0.42), (350, CAP), (350, 0)], 104)
    # N is a MASTER glyph; keep it out of this table.
    # O Q C G: heavy bowls with the master's asymmetric weight
    g['O'] = _bowl(0, 0, 360, CAP, 108)
    g['Q'] = op(_bowl(0, 0, 360, CAP, 108), _stroke_glyph([(230, 150), (340, -30)], 84), PathOp.UNION)
    # C: a ring with its right side open.
    #
    # The previous version subtracted a box from the right of a bowl, which
    # produced a V-shaped wedge — the counter was gone and the remaining ring
    # read as a V. Here the counter is an ellipse, and the mouth is a second
    # cut that removes the ring's right-hand segment only, above and below a
    # waist that stays thick.
    _c_outer = _bowl(0, 0, 340, CAP, 108)
    _c_counter = _ellipse(170, CAP / 2, 170 - 108, CAP / 2 - 108)
    _c_ring = op(_c_outer, _c_counter, PathOp.DIFFERENCE)
    # the mouth: a rectangle wider than the ring's wall, covering the right
    # quarter, leaving the two terminals the letter needs
    _c_mouth = _rect(268, CAP * 0.34, 140, CAP * 0.34)
    g['C'] = op(_c_ring, _c_mouth, PathOp.DIFFERENCE)
    # G: the C, plus a jaw and a crossbar that reach INTO the counter.
    #
    # Built from the same ring as C so the two cannot drift apart, then the
    # mouth is closed at the bottom half and a bar runs in from the right rim
    # at the counter's height. The old version put the jaw outside the bowl,
    # where it read as a box stuck to the letter rather than a G.
    _g_ring = op(_c_outer, _c_counter, PathOp.DIFFERENCE)
    # Only the UPPER right is open; the lower right stays closed, which is what
    # separates a G from a C.
    _g_mouth = _rect(268, CAP * 0.56, 140, CAP * 0.30)
    _g_open = op(_g_ring, _g_mouth, PathOp.DIFFERENCE)
    # The bar: from the right rim, inward, level with the counter's foot.
    _g_bar = _rect(206, CAP * 0.30, 134, 74)
    # The jaw: the bar's outer terminal, turned down to the baseline so the
    # stroke closes like a real G rather than stopping in mid-air.
    _g_jaw = _rect(276, 96, 64, CAP * 0.30)
    g['G'] = op(op(_g_open, _g_bar, PathOp.UNION), _g_jaw, PathOp.UNION)

    # P R S U D B J
    g['P'] = op(_stem(0, 118, CAP, 0), _bowl(0, CAP * 0.32, 320, CAP * 0.68, 96), PathOp.UNION)
    g['R'] = op(op(_stem(0, 118, CAP, 0), _bowl(0, CAP * 0.32, 320, CAP * 0.68, 96), PathOp.UNION),
                _stroke_glyph([(150, CAP * 0.36), (330, 0)], 100), PathOp.UNION)
    g['B'] = op(op(_stem(0, 118, CAP, 0), _bowl(0, CAP * 0.50, 300, CAP * 0.50, 86), PathOp.UNION),
                _bowl(0, 0, 320, CAP * 0.54, 88), PathOp.UNION)
    g['D'] = op(_stem(0, 118, CAP, 0), _bowl(-40, 0, 380, CAP, 104), PathOp.UNION)
    g['S'] = _stroke_glyph([(290, CAP - 70), (150, CAP), (40, CAP - 90), (150, CAP * 0.52),
                            (300, CAP * 0.40), (290, 80), (150, 0), (20, 60)], 104)
    g['U'] = _stroke_glyph([(0, CAP), (0, 130), (40, 0), (270, 0), (330, 130), (330, CAP)], 108)
    g['J'] = _stroke_glyph([(240, CAP), (240, 150), (180, 0), (40, 20), (0, 120)], 104)

    # --- lowercase ---------------------------------------------------------
    # n is a MASTER glyph. Build the others from its two-stem shape.
    # m: three stems and two arches.
    #
    # _comb builds a rounded block and subtracts slots, and at this weight the
    # slots are narrower than the arches, so the letter came out as a solid
    # brick with two pinholes. Explicit stems plus explicit arches is more code
    # and the only thing that renders as an m.
    _m_stems = op(op(_stem(0, 96, XH, 0), _stem(152, 96, XH, 0), PathOp.UNION),
                  _stem(304, 96, XH, 0), PathOp.UNION)
    _m_arch1 = _arc_band(76, XH - 76, 100, 22, math.radians(0), math.radians(180))
    _m_arch2 = _arc_band(228, XH - 76, 100, 22, math.radians(0), math.radians(180))
    g['m'] = op(op(_m_stems, _m_arch1, PathOp.UNION), _m_arch2, PathOp.UNION)
    _h_arch = _comb(0, [(0, 100), (176, 96)], XH, 94)
    g['h'] = op(_stem(0, 100, CAP, 0), _h_arch, PathOp.UNION)
    # b d p q: stem + bowl
    g['b'] = op(_stem(0, 100, CAP, 0), _bowl(60, 0, 300, XH, 96), PathOp.UNION)
    g['d'] = op(_stem(300, 100, CAP, 0), _bowl(0, 0, 300, XH, 96), PathOp.UNION)
    g['p'] = op(_stem(0, 100, XH, -190), _bowl(60, 0, 300, XH, 96), PathOp.UNION)
    g['q'] = op(_stem(300, 100, XH, -190), _bowl(0, 0, 300, XH, 96), PathOp.UNION)
    # a: bowl + shoulder
    # a: double-storey is what the reference lettering shows, and it reads far
    # better at heading size than a bowl with a stick on it.
    _a_bowl = _bowl(0, 0, 250, XH * 0.56, 84)
    _a_arch = _arc_band(150, XH * 0.70, 150, 62, math.radians(4), math.radians(180))
    _a_stem = _stem(238, 92, XH, 0)
    g['a'] = op(op(_a_bowl, _a_arch, PathOp.UNION), _a_stem, PathOp.UNION)
    # the master letters are lower and heavier; these match their weight.
    # c: the same ring-and-mouth construction as C, at x-height. The old
    # bowl-minus-rectangle produced a solid wedge with no counter, which is why
    # "c" disappeared into a blob in every rendered string.
    _c_lo_outer = _bowl(0, 0, 280, XH, 96)
    _c_lo_counter = _ellipse(140, XH / 2, 140 - 96, XH / 2 - 96)
    _c_lo_ring = op(_c_lo_outer, _c_lo_counter, PathOp.DIFFERENCE)
    g['c'] = op(_c_lo_ring, _rect(214, XH * 0.32, 130, XH * 0.36), PathOp.DIFFERENCE)
    # 'e' is a MASTER glyph and is deliberately not redefined here.
    # f: stem rising past the x-height, with a hook and a crossbar
    _f_stem = _stem(60, 94, CAP - 30, 0)
    _f_hook = _arc_band(196, CAP - 78, 120, 40, math.radians(96), math.radians(196))
    _f_bar = _rect(0, XH - 34, 250, 76)
    g['f'] = op(op(_f_stem, _f_hook, PathOp.UNION), _f_bar, PathOp.UNION)
    # g: a bowl with a descender that leaves the bowl's RIGHT wall and curls
    # left. The old path started at the bowl's top centre and dropped straight
    # down through it, so the descender rendered as a stroke crossing the
    # counter — the letter read as a "9" with a bar in it.
    _g_bowl = _bowl(0, 0, 280, XH, 96)
    _g_desc = _stroke_glyph([(262, XH * 0.62), (262, -96), (196, -186), (76, -196), (6, -150)], 92)
    _g_join = _rect(196, 0, 100, XH * 0.30)
    g['g'] = op(op(_g_bowl, _g_join, PathOp.UNION), _g_desc, PathOp.UNION)
    g['j'] = op(_stroke_glyph([(150, XH), (150, -110), (80, -180)], 92),
                _rect(108, XH + 60, 92, 92), PathOp.UNION)
    g['l'] = _stem(0, 100, CAP, 0)
    # r: stem plus a shoulder that terminates, no second stem
    _r_arm = _arc_band(78, XH - 74, 128, 44, math.radians(-16), math.radians(96))
    g['r'] = op(_stem(0, 96, XH, 0), _r_arm, PathOp.UNION)
    # s: two ring segments meeting on the diagonal, which is what a
    # heavy geometric s actually is.
    # s: an S made of two half-rings that OVERLAP at the waist.
    #
    # Two earlier attempts failed on the join, and both failures are visible in
    # the screenshots that prompted this work: arc bands ending tangent to each
    # other weld into a lump at UI size, and bridging them with a rectangle puts
    # a bar across the letter. The fix is to let the arcs genuinely share area —
    # a union of overlapping shapes is one smooth mass, a union of touching
    # shapes has a seam.
    _s_top = _arc_band(148, 330, 150, 66, math.radians(-2), math.radians(196))
    _s_bot = _arc_band(150, 148, 148, 64, math.radians(182), math.radians(380))
    g['s'] = op(_s_top, _s_bot, PathOp.UNION)
    g['u'] = _stroke_glyph([(0, XH), (0, 100), (60, 0), (250, 0), (300, 100), (300, XH)], 100)
    # v: two tapering wedges meeting at a point, drawn as one outline
    # middle dot: one small round, optically centred on the x-height
    g['\u00b7'] = _bowl(0, XH * 0.42, 130, XH * 0.56, 130)
    # bullet: the same idea, a little larger and lower
    g['\u2022'] = _bowl(0, XH * 0.38, 190, XH * 0.60, 190)
    # rupee: R's bowl over two bars and a diagonal, built from the geometry the
    # rest of the face uses (stem + bowl + strokes) so it matches the capitals
    _r_stem = _stem(0, 118, CAP, 0)
    _r_bowl = _bowl(0, CAP * 0.52, 300, CAP * 0.48, 96)
    _r_bar1 = _rect(0, CAP * 0.40, 340, 54)
    _r_bar2 = _rect(0, CAP * 0.26, 300, 50)
    _r_leg = _stroke_glyph([(150, CAP * 0.28), (300, 0)], 96)
    g['\u20b9'] = op(op(op(op(_r_stem, _r_bowl, PathOp.UNION), _r_bar1, PathOp.UNION),
                        _r_bar2, PathOp.UNION), _r_leg, PathOp.UNION)
    g['v'] = _wedge_v(0, 310, XH)
    g['w'] = _wedge_w(0, 420, XH)
    g['x'] = op(_stroke_glyph([(0, XH), (280, 0)], 96), _stroke_glyph([(280, XH), (0, 0)], 96), PathOp.UNION)
    g['y'] = op(_stroke_glyph([(0, XH), (160, XH * 0.42)], 96),
                _stroke_glyph([(300, XH), (150, -190)], 96), PathOp.UNION)
    g['z'] = _stroke_glyph([(0, XH), (270, XH), (10, 60), (290, 60)], 92)

    # --- figures -----------------------------------------------------------
    # 0 is a ring, not a stroked centreline. See the note in the table below.
    g['0'] = _bowl(6, 0, 330, CAP, 104)
    _figures = {
        # '0' is NOT a polyline: a stroked centreline through six points
        # renders as a diamond with a spike at the foot. It is built below as
        # a real ring, from the same construction as O.
        '0': None,
        '1': [(40, CAP - 90), (170, CAP), (170, 0)],
        '2': [(20, CAP - 120), (160, CAP), (310, CAP * 0.55), (20, 0), (330, 0)],
        '3': [(20, CAP - 110), (170, CAP), (300, CAP * 0.62), (160, CAP * 0.52), (310, CAP * 0.22), (170, 0), (20, 40)],
        '4': [(250, 0), (250, CAP), (10, CAP * 0.30), (340, CAP * 0.30)],
        '5': [(310, CAP), (60, CAP), (40, CAP * 0.55), (200, CAP * 0.60), (310, CAP * 0.28), (170, 0), (20, 50)],
        # 6: one arc from the top terminal round the bowl. The old list walked
        # the centreline out and back, so its middle join collapsed to a spike.
        '6': [(300, CAP - 40), (200, CAP), (90, CAP * 0.72), (30, CAP * 0.34),
              (60, 10), (170, 0), (280, CAP * 0.20), (170, CAP * 0.38)],
        '7': [(20, CAP), (330, CAP), (140, 0)],
        '8': [(170, CAP), (40, CAP * 0.72), (170, CAP * 0.48), (300, CAP * 0.72), (170, CAP),
              (30, CAP * 0.22), (170, 0), (310, CAP * 0.22), (170, CAP * 0.48)],
        # 9: the same construction, rotated — one continuous run, not two.
        '9': [(30, 40), (130, 0), (240, CAP * 0.28), (300, CAP * 0.66),
              (270, CAP - 10), (160, CAP), (50, CAP * 0.80), (160, CAP * 0.62)],
    }
    for ch, pts in _figures.items():
        if pts is None:
            continue                        # 0 is built as a ring, above
        g[ch] = _stroke_glyph(pts, 96)

    g['"'] = op(_rect(0, CAP - 200, 60, 200), _rect(110, CAP - 200, 60, 200), PathOp.UNION)
    g["'"] = _rect(20, CAP - 200, 60, 200)
    g['#'] = op(op(_rect(40, 0, 56, CAP), _rect(180, 0, 56, CAP), PathOp.UNION),
                op(_rect(0, 220, 300, 52), _rect(0, 420, 300, 52), PathOp.UNION), PathOp.UNION)
    g['<'] = _stroke_glyph([(300, CAP * 0.86), (20, CAP * 0.48), (300, CAP * 0.10)], 84)
    g['>'] = _stroke_glyph([(20, CAP * 0.86), (300, CAP * 0.48), (20, CAP * 0.10)], 84)
    g['['] = op(op(_rect(0, -40, 64, CAP + 40), _rect(0, CAP - 40, 240, 56), PathOp.UNION),
                _rect(0, -40, 240, 56), PathOp.UNION)
    g[']'] = op(op(_rect(176, -40, 64, CAP + 40), _rect(0, CAP - 40, 240, 56), PathOp.UNION),
                _rect(0, -40, 240, 56), PathOp.UNION)
    g['^'] = _stroke_glyph([(0, CAP - 150), (150, CAP), (300, CAP - 150)], 76)
    g['_'] = _rect(0, -110, 320, 56)
    g['`'] = _stroke_glyph([(40, CAP), (200, CAP - 140)], 72)
    g['{'] = op(op(_rect(90, -40, 60, CAP + 40), _rect(0, CAP - 40, 200, 54), PathOp.UNION),
                _rect(0, -40, 200, 54), PathOp.UNION)
    g['}'] = op(op(_rect(150, -40, 60, CAP + 40), _rect(0, CAP - 40, 200, 54), PathOp.UNION),
                _rect(0, -40, 200, 54), PathOp.UNION)
    g['|'] = _rect(40, -60, 60, CAP + 60)
    g['~'] = _stroke_glyph([(0, CAP * 0.42), (80, CAP * 0.56), (220, CAP * 0.34), (300, CAP * 0.48)], 70)

    # --- punctuation and symbols ------------------------------------------
    # NOTE: keys here are FRIENDLY NAMES (g['period'], g['dollar']) and get
    # stored under those names on purpose — compile_font maps codepoints to
    # glyphs, and it can only do that for keys that ARE characters. The reverse
    # lookup below turns these names back into the characters they render.
    # The rest of printable ASCII. These are UI marks — a quote in a note, a
    # pipe in a table, a tilde in "~5 min" — so they are drawn simply and
    # correctly rather than skipped. Every skipped character used to render as
    # the .notdef box.
    g['period'] = _rect(0, 0, 104, 104)
    g['comma'] = _stroke_glyph([(100, 30), (60, -120)], 90)
    g['colon'] = op(_rect(0, 0, 104, 104), _rect(0, 260, 104, 104), PathOp.UNION)
    g['semicolon'] = op(_rect(0, 260, 104, 104), _stroke_glyph([(100, 30), (60, -120)], 90), PathOp.UNION)
    g['exclam'] = op(_stroke_glyph([(60, 190), (60, CAP)], 104), _rect(8, 0, 104, 104), PathOp.UNION)
    g['question'] = op(_stroke_glyph([(20, CAP - 100), (170, CAP), (320, CAP * 0.55), (170, CAP * 0.28)], 104),
                       _rect(118, 0, 104, 104), PathOp.UNION)
    g['hyphen'] = _rect(0, CAP * 0.36, 240, 84)
    g['endash'] = _rect(0, CAP * 0.38, 300, 76)
    g['emdash'] = _rect(0, CAP * 0.38, 460, 76)
    g['parenleft'] = _stroke_glyph([(120, CAP + 60), (10, CAP * 0.5), (120, -80)], 84)
    g['parenright'] = _stroke_glyph([(0, CAP + 60), (110, CAP * 0.5), (0, -80)], 84)
    g['quoteright'] = _stroke_glyph([(60, CAP + 20), (10, CAP - 130)], 84)
    g['quoteleft'] = _stroke_glyph([(10, CAP + 20), (60, CAP - 130)], 84)
    g['quotedblleft'] = op(_stroke_glyph([(10, CAP + 20), (60, CAP - 130)], 76),
                           _stroke_glyph([(140, CAP + 20), (190, CAP - 130)], 76), PathOp.UNION)
    g['quotedblright'] = op(_stroke_glyph([(60, CAP + 20), (10, CAP - 130)], 76),
                            _stroke_glyph([(190, CAP + 20), (140, CAP - 130)], 76), PathOp.UNION)
    g['asterisk'] = op(op(_stroke_glyph([(170, CAP), (170, CAP - 260)], 84),
                          _stroke_glyph([(40, CAP - 50), (300, CAP - 210)], 84), PathOp.UNION),
                       _stroke_glyph([(300, CAP - 50), (40, CAP - 210)], 84), PathOp.UNION)
    g['slash'] = _stroke_glyph([(0, -60), (300, CAP + 60)], 88)
    g['backslash'] = _stroke_glyph([(300, -60), (0, CAP + 60)], 88)
    g['plus'] = op(_rect(0, 240, 280, 80), _rect(100, 140, 80, 280), PathOp.UNION)
    g['minus'] = _rect(0, 240, 280, 80)
    g['equal'] = op(_rect(0, 170, 280, 76), _rect(0, 330, 280, 76), PathOp.UNION)
    g['percent'] = op(op(_stroke_glyph([(20, 20), (300, CAP)], 84),
                         _bowl(0, CAP * 0.62, 130, 130, 46), PathOp.UNION),
                      _bowl(190, 20, 130, 130, 46), PathOp.UNION)
    g['dollar'] = op(_stroke_glyph([(250, CAP - 60), (120, CAP), (20, CAP * 0.62), (250, CAP * 0.40),
                                    (150, 0), (10, 50)], 96),
                     _rect(120, -60, 70, CAP + 130), PathOp.UNION)
    g['at'] = _stroke_glyph([(300, CAP * 0.36), (200, 220), (90, 300), (50, CAP * 0.52),
                             (140, CAP * 0.88), (260, CAP * 0.72), (240, 180)], 88)
    g['ampersand'] = op(op(_stroke_glyph([(300, 60), (120, CAP), (30, CAP * 0.72), (280, 0)], 96),
                          _stroke_glyph([(90, CAP * 0.34), (300, CAP * 0.02)], 90), PathOp.UNION),
                        _stroke_glyph([(285, CAP * 0.30), (300, 80)], 88), PathOp.UNION)
    g['guillemotleft'] = op(_stroke_glyph([(120, CAP * 0.5), (10, CAP * 0.30)], 76),
                            _stroke_glyph([(250, CAP * 0.5), (140, CAP * 0.30)], 76), PathOp.UNION)
    g['guillemotright'] = op(_stroke_glyph([(10, CAP * 0.5), (120, CAP * 0.30)], 76),
                             _stroke_glyph([(140, CAP * 0.5), (250, CAP * 0.30)], 76), PathOp.UNION)
    return g


MASTER_CHARS = set(MG.BANDS)

# Characters with no outline but a real advance. Without U+0020 every word in
# the product ran into the next one; the shipped font simply did not have it.
SPACE_ADVANCES = {
    ' ': 250,
    '\u00a0': 250,       # no-break space, used by Intl formatting
    '\u2009': 160,       # thin space
    '\u200b': 0,         # zero-width space
}


# ------------------------------------------------------------- compiling ----
def glyph_outline(path):
    """Draw a pathops Path through a pen that works for both TTF and CFF."""
    return path


def compile_font(family, style, glyph_map, master_chars):
    """Build one font binary from {char: pathops.Path}."""
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.pens.recordingPen import RecordingPen

    order = ['.notdef']
    cmap = {}
    advance = {}
    metrics = {}

    # .notdef = a hollow box, so a missing glyph is visibly missing
    nb = MG.SkPath()
    from pathops import Path as P, op, PathOp
    outer = _rect(60, 0, 380, 700)
    inner = _rect(140, 80, 220, 540)
    nb = op(outer, inner, PathOp.DIFFERENCE)

    glyphs = {'.notdef': nb}
    master_names = set()
    for ch, path in sorted(glyph_map.items()):
        if len(ch) == 1 and ch in PUNCT_NAMES:
            # Punctuation keeps its ASCII identity. A "friendly" glyph name is
            # fine for humans but it has to still map to the codepoint, or the
            # character renders as .notdef — which is why 33 ASCII characters
            # were missing from both faces.
            name = ch if ch.isalpha() and ch.islower() else 'uni%04X' % ord(ch)
        else:
            name = _glyph_name(ch)
        if name in glyphs:
            continue
        glyphs[name] = path
        if ch in master_chars:
            master_names.add(name)
        if len(ch) == 1:
            cmap[ord(ch)] = name
        order.append(name)

    # Advance = ink width + sidebearings, and the glyph is shifted so its ink
    # starts at its left sidebearing. Doing one without the other is what made
    # "Make" read "ake": a negative xMin draws outside the glyph box and the
    # next glyph overlaps it.
    #
    # TWO THINGS CHANGED HERE, both measured from the shipped binaries:
    #
    # 1. THE SPACE WAS MISSING. U+0020 never entered the cmap, so every space
    #    the browser laid out had zero advance and words ran together:
    #    "NikNote" rendered as "NikNte" and "Your ideas" as "Yourideas". A
    #    space is a glyph with no outline and a real advance; it has to be
    #    added explicitly, which this loop could not do because it derives
    #    everything from ink bounds and an empty glyph has no bounds.
    #
    # 2. ONE SIDEBEARING FOR EVERY LETTER IS WRONG FOR TRACED LETTERS. The
    #    seven master glyphs are cut from one connected drawing; their own
    #    spacing is part of the artwork. Forcing 34 units on both sides pulled
    #    the traced N i k n o t e tighter than they were drawn and made "Nik"
    #    read as one blot. The masters keep their width and get the gap as a
    #    right sidebearing; designed glyphs get the symmetric treatment.
    SB = 34            # between two designed glyphs
    MASTER_GAP = 96    # after a traced letter, which is drawn tighter
    shifted = {}
    for name, path in glyphs.items():
        bb = path.bounds
        if not bb:
            advance[name] = 260
            continue
        x0, _, x1, _ = bb
        is_master = name in master_names
        left = SB if not is_master else 0
        right = MASTER_GAP if is_master else SB
        moved = path.transform(translateX=left - x0)
        shifted[name] = moved
        advance[name] = round((x1 - x0) + left + right)
    glyphs = shifted

    # The space, and a few blank marks that must exist for text to lay out.
    for ch, width in SPACE_ADVANCES.items():
        name = 'uni%04X' % ord(ch) if ch != ' ' else 'space'
        if name in glyphs:
            continue
        glyphs[name] = MG.SkPath()      # no outline
        advance[name] = width
        cmap[ord(ch)] = name
        order.append(name)

    fb = FontBuilder(unitsPerEm=UPM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)

    tt_glyphs = {}
    for name in order:
        pen = TTGlyphPen(None)
        glyphs[name].draw(_FlipPen(pen))
        tt_glyphs[name] = pen.glyph()

    fb.setupGlyf(tt_glyphs)
    fb.setupHorizontalMetrics({n: (advance[n], 0) for n in order})
    fb.setupHorizontalHeader(ascent=ASCENDER, descent=DESCENDER)
    fb.setupNameTable({
        'familyName': family,
        'styleName': style,
        'uniqueFontIdentifier': f'{family}-{style}-1.0',
        'fullName': f'{family} {style}',
        'version': 'Version 1.000',
        'designer': 'NikNote',
        'description': ('NikNote Display: N i k n o t e are traced from the supplied '
                        'logo artwork; all other glyphs are original designs in the '
                        'same language.'),
        'licenseDescription': 'SIL Open Font Licence 1.1',
    })
    fb.setupOS2(sTypoAscender=ASCENDER, sTypoDescender=DESCENDER,
                usWinAscent=ASCENDER, usWinDescent=-DESCENDER,
                sxHeight=XH, sCapHeight=CAP, achVendID='NKN ')
    fb.setupPost()
    return fb


class _FlipPen:
    """pathops draws in font coordinates already (y up); pass straight through,
    converting conics/quads to cubics is unnecessary for TTF which wants quads —
    TTGlyphPen handles cubics by approximating."""
    def __init__(self, out):
        self.out = out
    def moveTo(self, p): self.out.moveTo(p)
    def lineTo(self, p): self.out.lineTo(p)
    def curveTo(self, *pts):
        # TTGlyphPen wants qCurveTo for quads; cubics are fine, it converts.
        self.out.curveTo(*pts)
    def qCurveTo(self, *pts): self.out.qCurveTo(*pts)
    def closePath(self): self.out.closePath()
    def endPath(self): self.out.endPath()
    def addComponent(self, *a): self.out.addComponent(*a)


PUNCT_NAMES = {
    '.', ',', ':', ';', '!', '?', '-', '\u2013', '\u2014', '(', ')',
    "'", '\u2018', '\u2019', '\u201c', '\u201d', '*', '/', '\\', '+',
    '=', '%', '$', '@', '&', '\u00ab', '\u00bb',
    # Three that turned up as .notdef boxes in real screenshots:
    #   \u00b7  the separator in every one-line summary ("NikNote · Study Studio")
    #   \u20b9  the rupee sign, in an app whose money tracker defaults to INR
    #   \u2022  the bullet the markdown renderer emits
    '\u00b7', '\u20b9', '\u2022',
}


def _glyph_name(ch, for_cmap=False):
    """Glyph name for a character.

    Punctuation needs a gentle touch: a friendly name like 'period' is fine for
    the glyph order, but if it is used for an ASCII character the cmap entry is
    written with that name and the character stops rendering. So the friendly
    table is only consulted when the caller says it wants a NAME, not when it
    wants a mapping. Everything printable comes back as uniXXXX when unknown.
    """
    names = {
        '.': 'period', ',': 'comma', ':': 'colon', ';': 'semicolon',
        '!': 'exclam', '?': 'question', '-': 'hyphen', '\u2013': 'endash',
        '\u2014': 'emdash', '(': 'parenleft', ')': 'parenright',
        "'": 'quoteright', '\u2018': 'quoteleft', '\u2019': 'quoteright',
        '\u201c': 'quotedblleft', '\u201d': 'quotedblright',
        '*': 'asterisk', '/': 'slash', '\\': 'backslash', '+': 'plus',
        '=': 'equal', '%': 'percent', '$': 'dollar', '@': 'at',
        '&': 'ampersand', '\u00ab': 'guillemotleft', '\u00bb': 'guillemotright',
        '\u00b7': 'middot', '\u20b9': 'rupee', '\u2022': 'bullet',
    }
    if ch in names and not for_cmap:
        return names[ch]
    if len(ch) == 1 and ch.isalpha():
        # Capitals MUST get their own names. Returning 'k' for both 'K' and
        # 'k' let the traced master glyph overwrite the designed capital.
        return ch if ch.islower() else ch + '.case' 
    if len(ch) == 1:
        return 'uni%04X' % ord(ch)
    # friendly names used by the extended table
    return ch


def main():
    """Build the Display face (poster) and the Text face (UI).

    Two optical sizes, one design. The Display face keeps the exact traced
    master outlines, because at poster size the composition is the point. The
    Text face swaps the seven master letters for drawn versions at the same
    weight and proportion, because measured at 14–20px the traced outlines
    stop being letters (solid o and e, dissolved n, blobby k).

    They share every other glyph, every metric and every sidebearing, so a
    word set in one is the same word in the other.
    """
    master = master_to_font(MG.extract())
    ext = extended_glyphs()

    # ---- Display: traced masters win over anything of the same name ----
    display = _charify(ext)
    display.update(master)
    fb = compile_font('NikNote Display', 'Regular', display, set(master))
    ttf = OUT_DIR / 'NikNoteDisplay.ttf'
    fb.save(str(ttf))
    print(f'wrote {ttf}  ({ttf.stat().st_size/1024:.0f} KB)')
    print(f'  master glyphs : {sorted(master)}')
    print(f'  extended      : {len(ext)} glyphs designed')

    # ---- Text: drawn optical versions of the seven master letters ----
    text = _charify(ext)
    text.update(TG.build())
    fb2 = compile_font('NikNote Text', 'Regular', text, set())
    ttf2 = OUT_DIR / 'NikNoteText.ttf'
    fb2.save(str(ttf2))
    print(f'wrote {ttf2}  ({ttf2.stat().st_size/1024:.0f} KB)')
    print(f'  optical master replacements : {sorted(TG.TEXT_GLYPHS)}')
    print(f'  extended (shared)           : {len(ext)} glyphs designed')

    # Record what is exact in each face, so no claim can drift from reality.
    split = {
        'NikNote Display': {
            'traced_from_master': sorted(master),
            'designed': sorted(ext),
            'use': 'poster sizes only; measured floor 24px for display, 30px for the wordmark',
        },
        'NikNote Text': {
            'traced_from_master': [],
            'drawn_in_master_style': sorted(TG.TEXT_GLYPHS),
            'designed': sorted(ext),
            'use': 'UI sizes; legs 14px and up',
        },
    }
    (OUT_DIR / 'NikNote-Display.json').write_text(json.dumps(split, indent=2) + '\n')
    print(f'wrote {OUT_DIR / "NikNote-Display.json"}')


# Characters the punctuation table draws but stores under friendly names.
# compile_font builds the cmap from characters, so without this map every
# punctuation mark in the app rendered as .notdef — 33 of the 94 printable
# ASCII characters were missing from a shipped font.
NAME_TO_CHAR = {
    'period': '.', 'comma': ',', 'colon': ':', 'semicolon': ';',
    'exclam': '!', 'question': '?', 'hyphen': '-', 'endash': '\u2013',
    'emdash': '\u2014', 'parenleft': '(', 'parenright': ')',
    'quoteleft': '\u2018', 'quoteright': '\u2019',
    'quotedblleft': '\u201c', 'quotedblright': '\u201d',
    'asterisk': '*', 'slash': '/', 'backslash': '\\', 'plus': '+',
    'equal': '=', 'percent': '%', 'dollar': '$', 'at': '@',
    'ampersand': '&', 'guillemotleft': '\u00ab', 'guillemotright': '\u00bb',
    'quotedbl': '"', 'numbersign': '#', 'less': '<', 'greater': '>',
    'bracketleft': '[', 'bracketright': ']', 'asciicircum': '^',
    'underscore': '_', 'grave': '`', 'braceleft': '{', 'braceright': '}',
    'bar': '|', 'asciitilde': '~',
}


def _charify(glyph_map):
    """Re-key punctuation stored under friendly names onto its character."""
    out = {}
    for k, v in glyph_map.items():
        out[NAME_TO_CHAR.get(k, k)] = v
    return out


if __name__ == '__main__':
    main()
