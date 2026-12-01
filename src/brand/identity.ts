// ============================================================
// NikNote — typed brand identity for application code.
//
// SOURCE OF TRUTH is brand/brand.identity.json. This module is a typed
// mirror so components, the wheel system and the consistency tests can
// read the brand without JSON imports (tsconfig includes `src` only) and
// without re-typing hex values by hand.
//
// A test (src/test/brandIdentity.test.ts) fails if these values drift from
// the JSON, so there is exactly one place a colour or a radius is edited.
//
// Colour authority: every core value below is sampled from the master
// artwork. The Brand Bible v1.0 proposed a set of near-miss values (1-7
// units off per channel, yellow 20 off); those are deliberately NOT used.
// See brand/README.md for the measurements. Values are intentionally not
// repeated here, because the consistency suite greps source for retired
// colours in every encoding and a comment is source too.
// ============================================================

/** The five brand colours, sampled from the master logo artwork. */
export const brandPalette = {
  /** Interaction, intelligence, productivity. */
  blue: '#3285ED',
  /** Creativity and personal expression. */
  coral: '#FF8884',
  /** Discovery, highlighting, attention. */
  yellow: '#FFDF72',
  /** Editorial clarity and structure; every outline. */
  ink: '#100C0A',
  /** Paper, calm, writing. */
  ivory: '#FFFDF5',
} as const;

/** Secondary, functional colours. Never primary brand colour. */
export const functionalPalette = {
  white: '#FFFFFF',
  leaf: '#9ACB70',
  forest: '#397653',
  error: '#B83240',
  blueSoft: '#E7F0FF',
  coralSoft: '#FFE8E5',
  yellowSoft: '#FFF4CC',
  graphite: '#343230',
  muted: '#706D68',
  border: '#E4E1D9',
  borderStrong: '#C9C6BE',
} as const;

/**
 * Semantic roles for the light theme. Text roles are contrast-checked
 * against their surface (WCAG 2.2 AA); the display hues are shapes only.
 */
export const semanticLight = {
  background: brandPalette.ivory,
  surface: functionalPalette.white,
  surfaceSecondary: '#F7F5EE',
  textPrimary: brandPalette.ink,
  textSecondary: functionalPalette.muted,
  actionPrimary: '#175BC0',
  actionHover: '#124B9F',
  actionText: functionalPalette.white,
  textBlue: '#1F63C8',
  textCoral: '#B8352F',
  textYellowInk: '#8A5A00',
} as const;

export const semanticDark = {
  background: '#141413',
  surface: '#1E1E1C',
  surfaceSecondary: '#292927',
  textPrimary: brandPalette.ivory,
  textSecondary: '#B3B0A9',
  actionPrimary: '#78ACFF',
  actionHover: '#9CC2FF',
  actionText: brandPalette.ink,
  border: '#3C3B37',
} as const;

/** Target ink/neutral vs accent coverage on any given screen. */
export const colourDistribution = {
  neutral: 70,
  inkAndGrey: 15,
  blue: 7,
  coral: 5,
  yellow: 3,
} as const;

// ------------------------------------------------------------
// Typography
// The wordmark is artwork, not type. These faces are for everything
// else. All three are self-hosted (public/fonts/niknote) so there is no
// third-party font origin and no render-blocking stylesheet.
// ------------------------------------------------------------
export const brandFonts = {
  display: "'Fraunces', Georgia, 'Times New Roman', serif",
  ui: "'Manrope', system-ui, -apple-system, 'Segoe UI', sans-serif",
  body: "'Manrope', system-ui, -apple-system, 'Segoe UI', sans-serif",
  code: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  handwriting: "'Caveat', cursive",
} as const;

export const brandFontFiles = {
  fraunces: '/fonts/niknote/fraunces-latin.woff2',
  manrope: '/fonts/niknote/manrope-latin.woff2',
  jetbrainsMono: '/fonts/niknote/jetbrains-mono-latin.woff2',
} as const;

export const fontWeight = {
  body: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  display: 800,
} as const;

// ------------------------------------------------------------
// Shape language
// Derived from the logo: paper rectangle, coral circle, compass wheel,
// blue wave, triangular pointer.
// ------------------------------------------------------------
export const radii = {
  xs: 6,
  sm: 10,
  md: 12,
  lg: 16,
  xl: 20,
  modal: 24,
  pill: 999,
  circle: '50%',
} as const;

export const spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const;

export const borders = {
  subtle: `1px solid ${functionalPalette.border}`,
  functional: `1px solid ${functionalPalette.borderStrong}`,
  brand: `2px solid ${brandPalette.ink}`,
  illustration: `3px solid ${brandPalette.ink}`,
} as const;

// ------------------------------------------------------------
// Depth
// The hard offset is the logo's signature. It belongs on brand artwork
// and selected creative actions, never on every card.
// ------------------------------------------------------------
export const shadows = {
  none: 'none',
  soft: `0 2px 8px ${brandPalette.ink}0D`,
  panel: `0 8px 24px ${brandPalette.ink}14`,
  brand: `3px 3px 0 ${brandPalette.ink}`,
  illustration: `6px 6px 0 ${brandPalette.ink}`,
} as const;

// ------------------------------------------------------------
// Motion
// Short and purposeful. Everything here is decorative: the product must
// be fully usable with motion switched off.
// ------------------------------------------------------------
export const motionTokens = {
  fast: 120,
  normal: 180,
  page: 200,
  wheel: 300,
  reveal: 1600,
  easing: {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    expressive: 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
} as const;

/** Logo assets. The wordmark is artwork only — never re-typed in a font. */
export const logoAssets = {
  horizontal: '/brand/logos/niknote-horizontal.svg',
  horizontalMono: '/brand/logos/niknote-horizontal-monochrome-black.svg',
  stacked: '/brand/logos/niknote-stacked.svg',
  symbol: '/brand/niknote-mark.svg',
  symbolSmall: '/brand/niknote-mark-small.svg',
  symbolMonoBlack: '/brand/logos/niknote-symbol-monochrome-black.svg',
  symbolMonoWhite: '/brand/logos/niknote-symbol-monochrome-white.svg',
} as const;

export const logoRules = {
  /** Clear space on every side, as a fraction of symbol height. */
  clearSpaceRatio: 0.125,
  minWidth: { horizontal: 140, detailedSymbol: 48, simplifiedSymbol: 24, favicon: 16 },
} as const;

export const accessibility = {
  target: 'WCAG 2.2 AA',
  minTouchTarget: 44,
  keyboardNavigation: true,
  visibleFocus: true,
  colourOnlyIndicators: false,
} as const;

export const tagline = 'Make room for ideas.' as const;

// ------------------------------------------------------------
// Brand voice — the exact strings the product should use.
// ------------------------------------------------------------
export const brandVoice = {
  welcome: 'Make room for your ideas.',
  emptyNotes: 'A blank page. Endless possibilities.',
  newNote: 'Start with a thought.',
  focusTimer: 'One thing at a time.',
  tasksComplete: 'Look at you getting things done.',
  aiAssistant: 'What are we creating today?',
  search: 'Find your thoughts.',
  error: 'Something went wrong. Try again.',
  offline: "You're offline. Keep writing.",
  save: 'Saved to your workspace.',
  onboarding: 'Your ideas deserve a space.',
} as const;

/** Phrases the brand explicitly does not say. */
export const bannedMarketingPhrases = [
  'unlock your limitless potential',
  'revolutionize your productivity',
  'game-changing',
] as const;
