// ============================================================
// NikNote — signature design tokens for the public site
//
// One typed source of truth for the marketing surfaces. The CSS in
// src/styles/niknote-site.css mirrors these values as custom
// properties; this module is what tests import, so a token can never
// silently drift into an unreadable pair.
//
// Rules baked into this file:
//  • Brand hues are *display* colours. Anything that renders normal-size
//    text uses the `text*` variant, which was contrast-checked against
//    the surface it sits on (WCAG 2.2 AA, 4.5:1).
//  • Yellow and coral are never text colours on paper. Yellow is a
//    highlighter (behind dark text) and coral is a shape.
//  • Colour never carries meaning alone: every state also has a label,
//    shape or icon.
// ============================================================

import type { HandwritingFont, InkColor, SitePaperStyle } from '@/types/notes';
import { brandFonts, brandPalette, semanticLight, semanticDark, radii as brandRadii } from '@/brand/identity';

export const brandColors = {
  /** Interaction, intelligence, productivity. */
  blue: brandPalette.blue,
  /** Creativity and personal expression. */
  coral: brandPalette.coral,
  /** Attention, highlighting, discovery. */
  yellow: brandPalette.yellow,
  /** Editorial clarity and structure. */
  black: brandPalette.ink,
  /** Paper, calm, writing. */
  ivory: brandPalette.ivory,
  white: '#FFFFFF',
  /** Supporting: feature categories only. */
  leaf: '#9ACB70',
  /** Accessible success text (Brand Bible v1.1 functional palette). */
  forest: '#397653',
} as const;

export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'light' | 'dark' | 'system';

/**
 * Semantic roles resolved per theme. Surfaces go up in elevation, text
 * goes down in emphasis; both directions are deliberate, not inverted.
 */
export interface ThemeRoles {
  /** Page background (warm ivory paper / midnight ink). */
  bg: string;
  /** Quiet band used to separate sections without a hard line. */
  bgSunken: string;
  /** Card and sheet surface. */
  surface: string;
  /** Secondary surface inside a card (inset panels, code, tabs). */
  surfaceRaised: string;
  /** Primary editorial text. */
  text: string;
  /** Long-form body text. */
  textBody: string;
  /** Supporting copy that still must pass AA (>= 4.5:1). */
  textMuted: string;
  /** Hairline borders. */
  border: string;
  /** Stronger border for interactive outlines and markers. */
  borderStrong: string;
  /** Interactive blue for links, outlines and filled buttons. */
  action: string;
  /** Text/icon colour that sits on `action`. */
  actionInk: string;
  /** Blue as a readable *text* colour. */
  textBlue: string;
  /** Coral as a readable text colour (coral is mostly a shape colour). */
  textCoral: string;
  /** Amber-ink for eyebrow labels that need to pass AA on paper. */
  textYellowInk: string;
  /** Marker fill (behind dark text) and the ink that sits on it. */
  marker: string;
  markerInk: string;
  /** Coral circle / illustration fill. */
  coralShape: string;
  /** Illustration outline (every illustration is drawn with this stroke). */
  outline: string;
  /** Focus ring — visible on both paper and ink. */
  focus: string;
  /** Selection (native ::selection). */
  selectionBg: string;
  selectionInk: string;
  success: string;
  warning: string;
  danger: string;
  /** Soft brand lighting used in the hero environment. */
  lightBlue: string;
  lightCoral: string;
  lightYellow: string;
  shadowSm: string;
  shadowMd: string;
  shadowLg: string;
}

export const lightTheme: ThemeRoles = {
  bg: semanticLight.background,
  bgSunken: '#FBF7E9',
  surface: semanticLight.surface,
  surfaceRaised: '#FFFCF2',
  text: semanticLight.textPrimary,
  textBody: '#2B2622',
  textMuted: semanticLight.textSecondary, // 7.13:1 on ivory
  border: '#EFE7D6',
  borderStrong: '#D9CDB4',
  action: semanticLight.actionPrimary, // 6.4:1 with a white label
  actionInk: semanticLight.actionText,
  textBlue: semanticLight.textBlue,
  textCoral: semanticLight.textCoral,
  textYellowInk: semanticLight.textYellowInk,
  marker: brandColors.yellow,
  markerInk: brandColors.black,
  coralShape: brandColors.coral,
  outline: brandColors.black,
  focus: '#2B6BE0',
  selectionBg: '#FFE9A6',
  selectionInk: brandColors.black,
  success: '#4E7A2E',
  warning: '#8A5A00',
  danger: '#B8352F',
  lightBlue: 'rgba(50, 133, 237,0.16)',
  lightCoral: 'rgba(255, 136, 132,0.20)',
  lightYellow: 'rgba(255, 223, 114,0.24)',
  shadowSm: '0 1px 2px rgba(24,18,10,0.05), 0 1px 1px rgba(24,18,10,0.04)',
  shadowMd: '0 10px 24px -14px rgba(24,18,10,0.28), 0 2px 6px rgba(24,18,10,0.05)',
  shadowLg: '0 30px 60px -32px rgba(24,18,10,0.35), 0 6px 18px -10px rgba(24,18,10,0.16)',
};

export const darkTheme: ThemeRoles = {
  bg: semanticDark.background,
  bgSunken: '#0B0C0F',
  surface: semanticDark.surface,
  surfaceRaised: semanticDark.surfaceSecondary,
  text: semanticDark.textPrimary,
  textBody: '#DAD8D1',
  textMuted: semanticDark.textSecondary,
  border: semanticDark.border,
  borderStrong: '#454A55',
  action: semanticDark.actionPrimary,
  actionInk: semanticDark.actionText,
  textBlue: '#7FB0FF',
  textCoral: '#F2A0A3',
  textYellowInk: brandColors.yellow,
  marker: '#FFDE7A',
  markerInk: '#101114',
  coralShape: '#E9707A',
  outline: '#F5F3ED',
  focus: '#FFDF72',
  selectionBg: '#3A4B76',
  selectionInk: '#F5F3ED',
  success: '#A9D68A',
  warning: '#FFDF72',
  danger: '#F2A0A3',
  lightBlue: 'rgba(88,140,235,0.20)',
  lightCoral: 'rgba(233,112,122,0.16)',
  lightYellow: 'rgba(255, 223, 114,0.10)',
  shadowSm: '0 1px 2px rgba(0,0,0,0.5)',
  shadowMd: '0 12px 28px -16px rgba(0,0,0,0.75), 0 2px 8px rgba(0,0,0,0.35)',
  shadowLg: '0 34px 64px -30px rgba(0,0,0,0.85), 0 8px 20px -12px rgba(0,0,0,0.5)',
};

export const themes: Record<ThemeMode, ThemeRoles> = { light: lightTheme, dark: darkTheme };

// ------------------------------------------------------------
// Typography
// Display face: Bricolage Grotesque (bold, friendly grotesk for headlines
// and the NikNote wordmark's energy). Body face: DM Sans. Creative accent:
// Caveat (already loaded for handwriting). Labels: DM Mono.
// Handwriting families are the editor's real families, reused by the
// playground instead of introducing new ones.
// ------------------------------------------------------------
export const fontFamilies = {
  /** Editorial display face — used for marketing headlines, never dense UI. */
  display: brandFonts.display,
  /** Application and body face. */
  body: brandFonts.body,
  /** Handwriting is editor *content*, not chrome. */
  accent: brandFonts.handwriting,
  /** Technical surfaces, timers with tabular numerals, code. */
  label: brandFonts.code,
} as const;

/** Fluid type scale (clamp min, preferred vw, max). */
export const typeScale = {
  display: { min: 2.75, vw: 6.4, max: 5.75, line: 0.96, tracking: '-0.035em' },
  h2: { min: 2, vw: 3.4, max: 3.25, line: 1.02, tracking: '-0.028em' },
  h3: { min: 1.25, vw: 1.4, max: 1.5, line: 1.15, tracking: '-0.015em' },
  lead: { min: 1.0625, vw: 0.6, max: 1.25, line: 1.6, tracking: '-0.005em' },
  body: { min: 0.9375, vw: 0.2, max: 1, line: 1.65, tracking: '0' },
  small: { min: 0.8125, vw: 0.1, max: 0.875, line: 1.5, tracking: '0.005em' },
  label: { min: 0.6875, vw: 0.05, max: 0.75, line: 1.4, tracking: '0.14em' },
} as const;

export function fluidSize(token: keyof typeof typeScale): string {
  const t = typeScale[token];
  return `clamp(${t.min}rem, calc(${t.min}rem + ${(t.vw).toFixed(2)}vw), ${t.max}rem)`;
}

// ------------------------------------------------------------
// Spacing, radii, layout
// ------------------------------------------------------------
export const spacing = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128] as const;

// The brand radius scale is deliberately tighter than the old one: it comes
// from the paper-scroll geometry rather than "generic rounded SaaS".
export const radii = {
  xs: brandRadii.xs,
  sm: brandRadii.sm,
  md: brandRadii.md,
  lg: brandRadii.lg,
  xl: brandRadii.xl,
  modal: brandRadii.modal,
  pill: brandRadii.pill,
} as const;

export const layout = {
  maxWidth: 1200,
  gutterDesktop: 40,
  gutterMobile: 20,
  breakpoints: { phone: 320, phoneLg: 390, tablet: 768, laptop: 1024, desktop: 1440, wide: 1920 },
} as const;

// ------------------------------------------------------------
// Motion — short, purposeful, interruptible.
// ------------------------------------------------------------
export const motion = {
  press: 120,
  hover: 180,
  theme: 250,
  enter: 340,
  stagger: 60,
  easing: {
    standard: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
  },
} as const;

// ------------------------------------------------------------
// Handwriting catalogue — mirrors src/types/notes.ts so the public demo
// can never advertise a style the editor does not ship.
// ------------------------------------------------------------
export interface SiteHandwritingStyle {
  value: HandwritingFont;
  label: string;
  className: string;
  /** Short personality label shown under the style chip. */
  note: string;
}

export const siteHandwritingStyles: SiteHandwritingStyle[] = [
  { value: 'caveat', label: 'Caveat', className: 'font-handwriting-1', note: 'Casual nib' },
  { value: 'kalam', label: 'Kalam', className: 'font-handwriting-2', note: 'Everyday pen' },
  { value: 'patrick-hand', label: 'Patrick Hand', className: 'font-handwriting-3', note: 'Class notes' },
  { value: 'architects-daughter', label: 'Architects Daughter', className: 'font-handwriting-7', note: 'Block print' },
  { value: 'shadows-into-light', label: 'Shadows Into Light', className: 'font-handwriting-4', note: 'Quick jot' },
  { value: 'dancing-script', label: 'Dancing Script', className: 'font-handwriting-6', note: 'Formal cursive' },
  { value: 'satisfy', label: 'Satisfy', className: 'font-handwriting-8', note: 'Signature' },
  { value: 'gloria-hallelujah', label: 'Gloria Hallelujah', className: 'font-handwriting-9', note: 'Marker notes' },
  { value: 'indie-flower', label: 'Indie Flower', className: 'font-handwriting-5', note: 'Journal' },
  { value: 'reenie-beanie', label: 'Reenie Beanie', className: 'font-handwriting-12', note: 'Fine liner' },
];

export interface SiteInk { value: InkColor; label: string; hex: string }

/** The exact 12 inks from src/types/notes.ts. */
export const siteInks: SiteInk[] = [
  { value: 'black', label: 'Black', hex: '#1a1a2e' },
  { value: 'blue', label: 'Blue', hex: '#1565c0' },
  { value: 'red', label: 'Red', hex: '#d32f2f' },
  { value: 'green', label: 'Green', hex: '#2e7d32' },
  { value: 'purple', label: 'Purple', hex: '#7b1fa2' },
  { value: 'brown', label: 'Brown', hex: '#795548' },
  { value: 'teal', label: 'Teal', hex: '#00897b' },
  { value: 'orange', label: 'Orange', hex: '#ef6c00' },
  { value: 'pink', label: 'Pink', hex: '#d81b60' },
  { value: 'navy', label: 'Navy', hex: '#1a237e' },
  { value: 'burgundy', label: 'Burgundy', hex: '#880e4f' },
  { value: 'gold', label: 'Gold', hex: '#ff8f00' },
];

export interface SitePaper {
  value: SitePaperStyle;
  label: string;
  /** Real editor class (src/index.css @layer components). */
  className: string;
}

export const sitePapers: SitePaper[] = [
  { value: 'plain', label: 'Plain', className: 'paper-plain' },
  { value: 'ruled', label: 'Ruled', className: 'paper-ruled' },
  { value: 'graph', label: 'Graph', className: 'paper-graph' },
  { value: 'dotted', label: 'Dotted', className: 'paper-dotted' },
  { value: 'legal', label: 'Legal pad', className: 'paper-legal' },
];

/**
 * One real, hand-written-feeling sample the playground seeds with.
 * Kept short so the note stays one page at every breakpoint.
 */
export const sampleNote = {
  title: 'Photosynthesis — quick revision',
  body: [
    'Photosynthesis turns light into food.',
    '',
    '6CO2 + 6H2O + light → C6H12O6 + 6O2',
    '',
    '· happens in the chloroplast',
    '· chlorophyll traps the light',
    '· glucose stores the energy',
    '',
    'Remember: light in, sugar out.',
  ].join('\n'),
};

// ------------------------------------------------------------
// Cursor states — the branded pointer only changes where it means
// something. Text stays a native text caret.
// ------------------------------------------------------------
export type CursorState = 'default' | 'interactive' | 'text' | 'drag' | 'pen';

export const cursorStates: Record<CursorState, { label: string; nativeFallback: string }> = {
  default: { label: 'NikNote arrow', nativeFallback: 'default' },
  interactive: { label: 'NikNote compass pointer', nativeFallback: 'pointer' },
  text: { label: 'Native text caret', nativeFallback: 'text' },
  drag: { label: 'Grab', nativeFallback: 'grab' },
  pen: { label: 'Pen nib', nativeFallback: 'crosshair' },
};
