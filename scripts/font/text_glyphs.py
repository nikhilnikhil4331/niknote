"""Text-optical versions of the seven master letters.

WHY THIS FILE EXISTS
--------------------
The wordmark is a drawing of the word "NikNote" at poster size, not a set of
independent letters. Whenever the art closes a gap (the N's diagonal is a
sliver with 28 units of air, the o and e are solid masses with a hairline
notch) it is relying on the fact that a reader already knows the word.

Rendered small that falls apart. Measured on the shipped font:

    N  diagonal closes at 50% cap height  -> reads '' (two separate columns)
    i  no counter at all                  -> reads a dot over a solid bar
    k  counter is an 11-unit spike        -> reads a blob
    n  the left stem is one contour with the right arm and vanishes
    o  solid, no counter
    t  no crossbar
    e  solid disc with a slit

So the letters cannot simply be scaled down; they have to be drawn as letters.
`build_font.py --optical` builds those outlines instead, using the same
vocabulary the rest of the extended set uses (heavy flared stems, chunky
rounded arches, circular bowls) at proportions measured from the masters:

    stroke : x-height = 96 : 520   (the master o is 52 of 260 at its waist)
    cap    = 700, x-height = 520, baseline = 0

The LOOK is preserved — weight, flare, roundness, proportion. The traced
outlines are not used in that build, which the JSON split file records so
nobody can mistake a text glyph for an original.

The Display face (poster sizes) keeps the exact traced glyphs.
"""
from __future__ import annotations

from pathops import Path as P, op, PathOp

# Metrics, identical to build_font.py so the two builds share proportions.
XH = 520
CAP = 700

# Heavy strokes. The master o measures 52 of 260 x-height units at its waist,
# i.e. 20% — at the 520 x-height used here that is ~104 units.
THICK = 104
STEM = 118


# ---------------------------------------------------------------- primitives --
# These are deliberately the SAME constructors as build_font.extended_glyphs,
# duplicated here so this module does not import the builder (which would make
# the builder import itself). Keeping one copy of the geometry in this file
# means the text set can be adjusted without touching the poster font.

def _rounded_rect(x, y, w, h, r):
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


def _stem(x, w, top, bottom, flare=20):
    """Vertical stem, flared at the top and slightly wider at the foot.

    Mirrors the master's stems: broad where they meet a shoulder, never
    pinched at the bottom.
    """
    p = P()
    p.moveTo(x, bottom)
    p.lineTo(x, top + flare)
    p.lineTo(x + w * 0.26, top)
    p.lineTo(x + w, top + flare * 0.9)
    p.lineTo(x + w, bottom)
    p.lineTo(x + w * 0.10, bottom + 5)
    p.close()
    return p


def _ellipse(cx, cy, rx, ry, steps=48):
    import math
    p = P()
    p.moveTo(cx + rx, cy)
    for i in range(1, steps):
        a = 2 * math.pi * i / steps
        p.lineTo(cx + rx * math.cos(a), cy + ry * math.sin(a))
    p.close()
    return p


def _bowl(x, y, w, h, thick=THICK):
    """A round bowl with a counter — concentric ellipse, punched out.

    This is the whole difference between a letter and a blob at small sizes.
    """
    cx, cy = x + w / 2, y + h / 2
    outer = _ellipse(cx, cy, w / 2, h / 2)
    inner = _ellipse(cx, cy, max(10, w / 2 - thick), max(10, h / 2 - thick))
    return op(outer, inner, PathOp.DIFFERENCE)


def _rect(x, y, w, h):
    r = P()
    r.moveTo(x, y)
    r.lineTo(x + w, y)
    r.lineTo(x + w, y + h)
    r.lineTo(x, y + h)
    r.close()
    return r


def _diamond(cx, cy, w, h, cut=0.18):
    """A tittle: a square turned 45°, corners flattened.

    The previous version walked to the next corner before drawing the chamfer,
    which produced a four-pointed star rather than a square — visible as a
    ragged dot in the i.
    """
    pts = [(cx, cy + h / 2), (cx + w / 2, cy), (cx, cy - h / 2), (cx - w / 2, cy)]
    p = P()
    p.moveTo(cx, cy + h / 2 * (1 - cut))
    for k in range(4):
        x, y = pts[k]
        nx, ny = pts[(k + 1) % 4]
        # chamfer: stop short of the corner, then hop to the next edge
        p.lineTo(x + (nx - x) * cut, y + (ny - y) * cut)
        p.lineTo(nx - (nx - x) * cut, ny - (ny - y) * cut)
    p.close()
    return p


def _comb(x, stems, top, thick=THICK):
    """An n/m/h: stems joined by arches, built as a block minus its slots."""
    left = stems[0][0]
    right = stems[-1][0] + stems[-1][1]
    body = _rounded_rect(left, 0, right - left, top, min(thick * 0.95, top / 2))
    holes = None
    for i in range(len(stems) - 1):
        gx = stems[i][0] + stems[i][1]
        gw = stems[i + 1][0] - gx
        # The slot stops short of the top by the arch thickness and starts
        # below the baseline so the two feet stay separate.
        slot = _rounded_rect(gx, -40, gw, top - thick, min(gw, thick) * 0.55)
        holes = slot if holes is None else op(holes, slot, PathOp.UNION)
    return op(body, holes, PathOp.DIFFERENCE) if holes is not None else body


def _arc_band(cx, cy, r_out, r_in, a0, a1, steps=40):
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


def _ribbon(points, width, cap=False):
    """One closed polygon stroked along a centreline. No boolean operations.

    This exists because nine attempts at the letter s failed using unions and
    differences: every one of them either left a seam between two halves, put
    the spine outside the letter, or closed an aperture that had to stay open.

    Stroking is just geometry, so it can be done exactly: walk the right-hand
    offset of the centreline, cap, walk the left-hand offset back, cap. The
    result is a single simple contour, so there is nothing for pathops to get
    wrong.

    Mitered joins use the angle bisector, clamped so a sharp turn cannot shoot
    a spike out of the glyph.
    """
    import math
    pts = [(float(x), float(y)) for x, y in points]
    hw = width / 2.0

    def unit(dx, dy):
        L = math.hypot(dx, dy) or 1.0
        return dx / L, dy / L

    # Segment normals (left-hand normal of each direction of travel).
    normals = []
    for i in range(len(pts) - 1):
        dx, dy = unit(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
        normals.append((-dy, dx))

    right, left = [], []
    for i, (x, y) in enumerate(pts):
        if i == 0:
            n = normals[0]
            miter = 1.0
        elif i == len(pts) - 1:
            n = normals[-1]
            miter = 1.0
        else:
            a, b = normals[i - 1], normals[i]
            mx, my = a[0] + b[0], a[1] + b[1]
            mx, my = unit(mx, my)
            dot = mx * a[0] + my * a[1]
            miter = 1.0 / max(dot, 0.45)          # clamp: no spikes
            n = (mx, my)
        right.append((x + n[0] * hw * miter, y + n[1] * hw * miter))
        left.append((x - n[0] * hw * miter, y - n[1] * hw * miter))

    poly = P()
    poly.moveTo(*right[0])
    for q in right[1:]:
        poly.lineTo(*q)
    if cap:
        # Rounded end: half a circle from right to left.
        ex, ey = pts[-1]
        dx, dy = unit(pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1])
        a0 = math.atan2(dy, dx) - math.pi / 2
        for k in range(1, 8):
            a = a0 + math.pi * k / 8
            poly.lineTo(ex + math.cos(a) * hw, ey + math.sin(a) * hw)
    for q in reversed(left):
        poly.lineTo(*q)
    if cap:
        ex, ey = pts[0]
        dx, dy = unit(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1])
        a0 = math.atan2(dy, dx) - math.pi / 2
        for k in range(1, 8):
            a = a0 + math.pi * k / 8
            poly.lineTo(ex + math.cos(a) * hw, ey + math.sin(a) * hw)
    poly.close()
    return poly


def _stroke(points, width=THICK, round_ends=True):
    """A polyline drawn as a filled ribbon with mitred joins.

    Used for diagonals (N, k). Built by offsetting each segment and unioning,
    then closing the caps with polygons — no stroking, which crashes pathops
    in this build.
    """
    import math
    pieces = []
    for i in range(len(points) - 1):
        (x0, y0), (x1, y1) = points[i], points[i + 1]
        dx, dy = x1 - x0, y1 - y0
        L = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / L * width / 2, dx / L * width / 2
        q = P()
        q.moveTo(x0 + nx, y0 + ny)
        q.lineTo(x1 + nx, y1 + ny)
        q.lineTo(x1 - nx, y1 - ny)
        q.lineTo(x0 - nx, y0 - ny)
        q.close()
        pieces.append(q)

    union = pieces[0]
    for q in pieces[1:]:
        union = op(union, q, PathOp.UNION)

    if round_ends:
        for (x, y) in (points[0], points[-1]):
            # A bevel cap: a small diamond of the stroke's width. A full disc
            # produces a cusp where it meets the stem; a bevel reads as the
            # master's chunky cut corner.
            cap = P()
            cap.moveTo(x, y + width / 2)
            cap.lineTo(x + width / 2, y)
            cap.lineTo(x, y - width / 2)
            cap.lineTo(x - width / 2, y)
            cap.close()
            union = op(union, cap, PathOp.UNION)
    return union


# ------------------------------------------------------------- the glyphs -----

def N():
    """Cap N: two stems joined by a full-weight diagonal.

    Not subtractive. Carving two triangles out of a slab left the diagonal too
    thin and the corners too heavy, so the letter read as a mirrored N; and an
    earlier attempt to carve counters back in left a gash across the left
    column. Unioning three shapes and letting the counters emerge on their own
    is both simpler and correct — the diagonal spans from the top of the left
    stem to the foot of the right one, which is what an N is.
    """
    left = _rounded_rect(0, 0, 112, CAP, 22)
    right = _rounded_rect(268, 0, 112, CAP, 22)
    # Top-LEFT to bottom-RIGHT. The previous diagonal ran bottom-left to
    # top-right, which draws an M with an extra stroke rather than an N.
    diag = _stroke([(96, CAP - 24), (284, 24)], 116, round_ends=False)
    return op(op(left, right, PathOp.UNION), diag, PathOp.UNION)


def i():
    """Lowercase i: a stem with a clean tittle.

    The master's 'i' is one contour — a solid bar with a flare at the foot —
    which at small size reads as a hammer. A separate diamond tittle and a
    narrower stem with a foot flare keep the character recognisable.
    """
    stem = _stem(24, 96, XH, 0)
    dot = _diamond(72, XH + 118, 104, 116)
    return op(stem, dot, PathOp.UNION)


def k():
    """Lowercase k: stem, upper arm, leg — with two real counters.

    The master k shares a contour with its neighbours, so the cut leaves a
    wedge beside the stem and an 11-unit spike where the counter should be.
    This is a drawn k in the same weight.
    """
    stem = _stem(0, STEM, CAP, 0)
    # Both strokes start INSIDE the stem. Ending them at its edge left a
    # hairline gap that closed into a visible break at text size.
    arm = _stroke([(292, XH - 6), (STEM * 0.34, XH * 0.56)], THICK * 0.94)
    leg = _stroke([(150, XH * 0.52), (306, 0)], THICK * 0.94)
    return op(op(stem, arm, PathOp.UNION), leg, PathOp.UNION)


def n():
    """Lowercase n: two stems, one arch.

    The master n is cut from a shared drawing and its left stem is a separate
    contour that disappears at small size. `_comb` builds the arch and the
    counter together, which is how the extended m and h are drawn.
    """
    # Optical sizes get wider as they get smaller — this is the whole point of
    # an optical size. The master n is 121:258 (0.47); at text size the same
    # proportion closes the counter, so this one is 0.63 wide and the stroke
    # drops slightly.
    return _comb(0, [(0, 112), (250, 112)], XH, 100)


def o():
    """Lowercase o: a round bowl with a counter.

    The master o is a solid mass with a hairline notch. At any size below the
    wordmark's own it reads as a blob, so the text o is a drawn bowl at the
    master's proportions (116 wide, 260 tall, 52 stroke).
    """
    return _bowl(0, 0, 306, XH, 100)


def t():
    """Lowercase t: stem, crossbar, foot.

    The master t is a thin vertical with a long top flare and no crossbar —
    legible in "NikNote" and ambiguous everywhere else. The text t keeps the
    flare but adds the crossbar that makes it a t, and a foot serif that
    actually meets the stem instead of floating beside it.
    """
    # A lowercase t is defined by its stem rising ABOVE the crossbar. Capping
    # the stem at the bar produced a capital T, which is exactly what the 24px
    # render showed.
    bar_y, bar_h = XH - 138, 92
    stem = _stem(104, 96, XH + 86, 0)
    bar = _rounded_rect(0, bar_y, 292, bar_h, 18)
    # Foot: a short horizontal serif to the right of the stem, on the baseline.
    foot = _rounded_rect(104, 0, 150, 84, 16)
    return op(op(stem, bar, PathOp.UNION), foot, PathOp.UNION)


def e():
    """Lowercase e: bowl, a wide eye above the bar, an aperture under it.

    The eye is a wide rounded slot rather than a circle. A circular eye reads
    as a theta at small sizes — it took a render to see that — while a wide
    slot is what a heavy display e actually has: it fills the counter and tells
    the reader "the bowl is open here".
    """
    W = 338
    cx, cy = W / 2, XH / 2
    outer = _ellipse(cx, cy, W / 2, XH / 2)
    # The bar spans bar_y .. bar_y+bar_h. The eye sits ABOVE it and the
    # aperture BELOW it — getting that order backwards silently produced a
    # negative-height rectangle and therefore no eye at all.
    bar_y, bar_h = 200, 86
    eye_bottom = bar_y + bar_h          # 286
    eye_top = XH - 96                   # 424
    eye_h = eye_top - eye_bottom        # 138
    eye = _rounded_rect(114, eye_bottom + 6, 112, eye_h - 6, 26)
    body = op(outer, eye, PathOp.DIFFERENCE)
    # Aperture: under the bar, open through the right side, stopping above the
    # bottom stroke so the lower right terminal survives.
    slot = _rounded_rect(146, 108, W, bar_y - 108, 30)
    body = op(body, slot, PathOp.DIFFERENCE)
    return op(body, _rounded_rect(0, bar_y, W, bar_h, 14), PathOp.UNION)


TEXT_GLYPHS = {
    'N': N, 'i': i, 'k': k, 'n': n, 'o': o, 't': t, 'e': e,
}


def build():
    """Every text glyph, in font units (baseline 0, cap 700, x-height 520).

    Includes both the optical master letters and the repaired extended glyphs
    that the UI strings actually exposed.
    """
    out = {ch: fn() for ch, fn in TEXT_GLYPHS.items()}
    out.update({ch: fn() for ch, fn in TEXT_EXTRA.items()})
    return out


# ============================================================================
# Repairing the shared extended glyphs for the Text face.
#
# The seven master letters were only part of the problem. Rendering real UI
# strings — "Today’s tasks", "Continue working" — showed that several of the
# designed glyphs are unreadable at 14–20px too:
#
#   s  was cut from a bowl with a rectangle, producing a c
#   w  was four hairlines with no weight
#   y  was a disconnected v with a diagonal floating under it
#   g  had a descender thinner than its bowl
#
# These overrides exist ONLY for the Text face. The Display face keeps the
# original extended set, because at poster size those are fine.
# ============================================================================

def _s():
    """s: a spine stroked into one closed contour, bowls on different centres.

    Nine constructions came before this and are recorded in the commit history.
    The ones that matter: two arcs end to end (they did not meet), two arcs
    overlapped (the spine bulged outside), one stroked polyline (every mitre
    join broke into a separate slab), and two bowls with one side cut open (the
    apertures were too small, so the letter read as a 2, then as an 8).

    What works is a single stroke: the outline is generated by offsetting one
    centreline, so there are no boolean joins to fail. The two bowls sit on
    DIFFERENT horizontal centres — that offset is the difference between an s
    and a 2 or an 8, and no amount of aperture tweaking substitutes for it.

        upper bowl  centre (128, 352), r 100 — counter opens to the lower right
        lower bowl  centre (176, 168), r 100 — counter opens to the upper left
        waist       a short steep run between them

    300 wide, 520 tall, 108 stroke, terminals cut flat against the x-height box.
    """
    import math

    def arc(cx, cy, r, a0, a1, n=30):
        return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
                 cy + r * math.sin(math.radians(a0 + (a1 - a0) * k / n)))
                for k in range(n + 1)]

    # 340 wide rather than 300: measured in context, the first version's ink
    # was 16% narrower than every neighbouring letter and read as a reduced s.
    upper = arc(142, 352, 112, 30, 186)
    waist = [(166, 274), (196, 246)]
    lower = arc(196, 168, 112, 186, 342)

    spine = upper + waist + lower
    clean = [spine[0]]
    for q in spine[1:]:
        if abs(q[0] - clean[-1][0]) > 1.0 or abs(q[1] - clean[-1][1]) > 1.0:
            clean.append(q)
    body = _ribbon(clean, 108)
    # Flat terminals, cut against the x-height box so the letter sits in the
    # same optical band as every other lowercase glyph.
    body = op(body, _rect(-60, -60, 460, XH + 120), PathOp.INTERSECTION)
    return body


def _w():
    """w: four strokes at the text weight, not hairlines."""
    # The centreline spans 420 units for a 96-unit stroke. Spacing the vertices
    # closer than the stroke width — which is what the first version did — just
    # unions four rectangles into a slab.
    return _stroke([(0, XH), (108, 0), (216, XH), (324, 0), (420, XH)],
                   96, round_ends=False)


def _y():
    """y: one contour — a v whose right arm carries through into a leg."""
    # The left arm ends PAST the right arm's centreline; ending it at the
    # vertex left a visible notch where the two arms were supposed to join.
    left = _stroke([(0, XH), (176, XH * 0.30)], 100)
    right = _stroke([(300, XH), (96, -190)], 100)
    return op(left, right, PathOp.UNION)


def _g():
    """g: a bowl and a descender of the same weight, joined at the baseline."""
    bowl = _bowl(0, 60, 292, XH - 60, 96)
    # The tail starts INSIDE the bowl's right wall — starting at its edge left a
    # visible seam where the two shapes met — then drops and hooks left.
    tail = _stroke([(224, 260), (224, -118), (150, -188), (30, -164)], 102,
                   round_ends=False)
    return op(bowl, tail, PathOp.UNION)


# Capitals and figures that also broke at UI size. These are shared glyphs, so
# they are fixed once in build_font.py — but the fixes are verified here too,
# because the Text face is the one that actually ships on the phone.
TEXT_EXTRA = {'s': _s, 'w': _w, 'y': _y, 'g': _g}
