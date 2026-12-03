# NikNote — Motion Identity

Motion is derived from the logo's geometry: paper unfolding, a wave drawing,
a compass star expanding, a pointer moving, a hard shadow compressing on press.

Nothing functional may depend on motion. Everything here is decoration, and
every duration collapses to `0ms` under `prefers-reduced-motion: reduce`.

## Durations

| token | ms | use |
|---|---:|---|
| `--nn-motion-fast` | 120 | button press, shadow compression |
| `--nn-motion-normal` | 180 | selection, hover, pointer slide |
| `--nn-motion-page` | 200 | route transitions |
| `--nn-motion-wheel` | 300 | radial segment movement |
| `--nn-motion-reveal` | 1600 | signature logo animation, once |

## Easings

| token | curve | character |
|---|---|---|
| `--nn-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | UI work: quick out, settled |
| `--nn-ease-expressive` | `cubic-bezier(0.22, 1, 0.36, 1)` | brand reveals |

## Named behaviours

| animation | behaviour | ms |
|---|---|---:|
| compass reveal | star rays expand from the centre | 500 |
| paper unfold | paper opens naturally | 450 |
| wave draw | blue line draws along its path | 650 |
| coral circle | gentle scale-in | 280 |
| pointer movement | directional slide | 180 |
| button press | hard shadow reduces | 120 |
| wheel selection | segment rotates or expands | 300 |
| note creation | paper slides into the workspace | 250 |
| task completion | small checkmark and star | 280 |
| AI processing | blue wave + compass motion | contextual |
| page transition | opacity and slight movement | 200 |
| theme transition | controlled colour change | 250 |

## Signature logo animation

The only long animation in the product, used on splash and brand videos:

1. paper unfolds
2. coral circle appears
3. blue wave draws
4. compass star expands
5. black pointer enters
6. wordmark reveals

Total 1.4–1.8s. **The final resting frame must match the approved logo
exactly** — an animation that ends on a slightly different composition is a
logo that has been redesigned.

## Prohibited

- continuous spinning, floating or pulsing logos
- background particles or ambient noise
- parallax on functional surfaces
- staggered animations that delay reading
- anything that overrides a `prefers-reduced-motion` preference

## Implementation

Use the tokens in `brand/brand.tokens.css`. If a component needs a duration
that is not on this list, add the token — do not hardcode a millisecond value.
