#!/usr/bin/env python3
# ============================================================
# NikNote — trace the master logo artwork into public/brand/niknote-mark.svg
#
# The user supplied the final logo as a PNG. The product needs it as vectors:
# one inline SVG for the UI, PNG icons for the PWA/OS, and a scalable file for
# the OG card. This script is the one way that conversion happens, so a re-trace
# is reproducible instead of being whatever parameters someone had in a shell
# history on the day.
#
# Usage, from the repo root:
#   python3 scripts/brand/trace-mark.py /tmp/out.svg 2.5 1.4
#     arg 1  output SVG path
#     arg 2  epsilon, in SOURCE pixels, for the big smooth shapes
#     arg 3  epsilon for the fine shapes (blue wave, coral disc, ink outline)
#
# Then: node scripts/sync-brand-mark.mjs
#
# Why the parameters are what they are
# ------------------------------------
# * 2x upscale before tracing. Tracing at native 1024 is measurably worse at
#   every display size (mean per-pixel error 28.5 at 512 px versus 15.3 with
#   the 2x trace). The upscale costs nothing after approxPolyDP in absolute-
#   pixel units, because the tolerance is scaled with the artwork.
# * The tolerance must be an ABSOLUTE pixel count, not a fraction of the
#   contour perimeter. Approximating with "epsilon * arcLength" makes the
#   tolerance scale with the size of the shape, so the longest contour (the
#   page outline) is simplified by ~25 px and its corners get cut off. That is
#   the bug that made the first trace's bottom-right page corner disappear.
# * Clean-up is median -> close -> open only. An earlier version also applied a
#   blur plus an offset drop-shadow before thresholding; that reads as "smooth
#   the hand-drawn wobble" but it actually merges the star's points and rounds
#   every corner. This artwork is line art, so it needs denoising, not smoothing.
# * Straight polylines, not curves. Catmull-Rom between detected corners renders
#   acceptably (error 16.6 at 512 px) but costs 37 KB and smears the star; the
#   polyline trace is both smaller (11.9 KB) and truer (15.3).
# * Every path carries its own fill and even-odd fill rule. The ink outline and
#   the star have holes, and scripts/sync-brand-mark.mjs reads the file with
#   /<path fill="..." d="..."/>, so a <g fill="..."> wrapper would silently
#   produce an empty markPaths.ts.
#
# Dependencies: opencv-python, numpy, Pillow.
# ============================================================

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MASTER = ROOT / 'scripts/brand/niknote-master.png'

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/niknote-mark.svg'
EPS_MAIN = float(sys.argv[2]) if len(sys.argv) > 2 else 2.5
EPS_EDGE = float(sys.argv[3]) if len(sys.argv) > 3 else 1.4

UP = 2                      # supersampling factor
VB = 1024 * UP              # viewBox is square, in SVG user units

PALETTE = {
    'ivory': (0xFF, 0xFD, 0xF5),
    'sun':   (0xFF, 0xDF, 0x72),
    'blue':  (0x32, 0x85, 0xED),
    'coral': (0xFF, 0x88, 0x84),
}
HEX = {
    'sil':   '#fffdf5',
    'ivory': '#fffdf5',
    'sun':   '#ffdf72',
    'blue':  '#3285ed',
    'coral': '#ff8884',
    'ink':   '#100c0a',
}

a = np.array(Image.open(MASTER).convert('RGBA').resize((VB, VB), Image.LANCZOS))
rgb = a[:, :, :3].astype(np.int16)
alpha = a[:, :, 3]

# The artwork's fill-in is a light-shifted near-black while the outline is pure
# ink, so a strict #100C0A compare catches only about half the ink. Thresholding
# on the max channel separates ink from every brand colour cleanly (the max
# channel of the brand blue is 237).
ink = ((rgb.max(axis=2) < 150) & (alpha > 170)).astype(np.uint8)
masks = {
    name: ((np.abs(rgb - np.array(c)).sum(axis=2) < 70) & (alpha > 170)).astype(np.uint8)
    for name, c in PALETTE.items()
}


def denoise(mask, k=9, opening=5):
    x = cv2.medianBlur(mask * 255, k)
    x = cv2.morphologyEx(x, cv2.MORPH_CLOSE, np.ones((k, k), np.uint8))
    if opening:
        x = cv2.morphologyEx(x, cv2.MORPH_OPEN, np.ones((opening, opening), np.uint8))
    return (x > 127).astype(np.uint8)


ink = denoise(ink)
for name in masks:
    masks[name] = denoise(masks[name], 7, 3)
# The silhouette is the paper base everything else sits on, so it is the union
# of every layer rather than its own colour match: the ivory scroll and the
# white star points are the same colour but the scroll also has to cover the
# areas the disc and wave will later paint over.
silhouette = np.clip(
    ink | masks['ivory'] | masks['sun'] | masks['blue'] | masks['coral'], 0, 1
).astype(np.uint8)


def trace(mask, min_area, eps):
    """Return one even-odd path string per shape, with true holes."""
    contours, hierarchy = cv2.findContours(mask * 255, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hierarchy is None:
        return []
    hierarchy = hierarchy[0]
    out = []

    def poly(contour):
        # ABSOLUTE pixels — see the header note on why this must not be a
        # fraction of the contour perimeter.
        approx = cv2.approxPolyDP(contour, eps, True).reshape(-1, 2)
        return approx if len(approx) >= 4 else None

    for i, contour in enumerate(contours):
        if hierarchy[i][3] != -1:                       # this is a hole, drawn with its parent
            continue
        if abs(cv2.contourArea(contour)) < min_area:
            continue
        outer = poly(contour)
        if outer is None:
            continue
        parts = ['M' + 'L'.join(f'{x} {y}' for x, y in outer) + 'Z']
        for j, hole in enumerate(contours):
            if hierarchy[j][3] == i and abs(cv2.contourArea(hole)) > 60:
                inner = poly(hole)
                if inner is not None:
                    parts.append('M' + 'L'.join(f'{x} {y}' for x, y in inner) + 'Z')
        out.append(''.join(parts))
    return out


svg = [
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VB} {VB}" role="img" aria-label="NikNote">',
    '  <title>NikNote</title>',
    '  <desc>NikNote mark: a rolled paper scroll with a coral compass disc, '
    'a blue wave and an eight-point star in brand blue and sun yellow.</desc>',
]

total = 0
# Draw order matters: paper base, then colour fills, then the ink outline on
# top so it always reads as an outline.
for name, mask, min_area, eps in [
    ('sil',   silhouette,       1200, EPS_MAIN),
    ('ivory', masks['ivory'],    400, EPS_MAIN),
    ('sun',   masks['sun'],      400, EPS_MAIN),
    ('blue',  masks['blue'],     400, EPS_EDGE),
    ('coral', masks['coral'],   1000, EPS_EDGE),
    ('ink',   ink,               120, EPS_EDGE),
]:
    shapes = trace(mask, min_area, eps)
    for d in shapes:
        svg.append(f'  <path fill="{HEX[name]}" fill-rule="evenodd" d="{d}"/>')
        total += 1

svg.append('</svg>')
body = '\n'.join(svg) + '\n'
Path(OUT).write_text(body)
print(f'{OUT}: {total} paths, {len(body.encode())} bytes')
