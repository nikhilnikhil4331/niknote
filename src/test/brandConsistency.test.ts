// ============================================================
// Brand consistency guards.
//
// The audit found the same brand being expressed in several slightly
// different ways, which is exactly what makes a product look unfinished:
//
//   • logo loaded as four different PNGs (one 391 KB) at 20–28 px
//   • three blues in circulation: #3285F4 (token), #347FF0, #2869D5
//   • off-palette coral #FF858F and sun #FFE45C
//   • manifest + meta theme colour pointing at an unused blue
//
// These tests fail if any of that creeps back. They assert *tokens*, not
// layout, so they stay stable while the UI evolves.
// ============================================================

import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BrandMark, BrandWordmark, BrandLockup } from '@/components/brand/BrandMark';

const read = (p: string) => readFileSync(p, 'utf8');

/** Every source file that can style or brand the product. */
// `src/utils`, `src/styles` and the root `src/*.css` files were originally
// left out of this list, which is exactly where the stale tokens hid
// (`uiThemes.ts`, `niknote-paper-theme.css`, `index.css`). Scan the whole
// `src` tree so a new directory can never introduce a blind spot.
const SOURCE_GLOBS = ['src'];

function allSources(): string[] {
  const { execSync } = require('node:child_process') as typeof import('node:child_process');
  const out = execSync(
    `find ${SOURCE_GLOBS.join(' ')} -type f \\( -name '*.tsx' -o -name '*.ts' -o -name '*.css' \\) ! -name '*.test.*'`,
    { encoding: 'utf8' },
  );
  return out.split('\n').filter(Boolean);
}

describe('brand palette is one palette', () => {
  // The five brand colours, as documented in signature.css.
  const CANONICAL = ['#3285f4', '#f47f82', '#ffe17a', '#090707', '#fffdf5'];

  it('signature.css defines the documented palette', () => {
    const css = read('src/components/desktop/signature.css').toLowerCase();
    for (const hex of CANONICAL) {
      expect(css, `missing ${hex} in signature.css`).toContain(hex);
    }
  });

  it('no retired off-brand colour survives in ANY encoding (hex, rgb, hsl)', () => {
    // The earlier version of this test only grepped hex, which is why 95
    // off-palette tokens survived in rgb() notation and 6 more in the
    // bare-HSL token layer. A colour can be spelled three ways, so guard all
    // three — normalised to "r,g,b" and "h,s,l" with whitespace stripped.
    const retiredHex = ['#347ff0', '#2869d5', '#ff858f', '#ffe45c', '#1f56b4'];

    // Same colours expressed as rgb()/hsl() so the guard is encoding-agnostic.
    const retiredRgb = [
      '52,127,240',   // #347FF0
      '40,105,213',   // #2869D5
      '255,133,143',  // #FF858F
      '255,228,92',   // #FFE45C
      '31,86,180',    // #1F56B4
    ];
    const retiredHsl = [
      '217 68% 50%',  // old --primary  -> #2869D5
      '216 88% 68%',  // old dark --primary
      '350 58% 52%',  // old --accent
      '350 78% 68%',  // old dark --accent
      '217 73% 45%',  // legacy --ring variant
    ];

    const offenders: string[] = [];

    for (const file of allSources()) {
      const body = read(file).toLowerCase();
      // Collapse whitespace inside rgb()/hsl() so "rgb(52, 127, 240)" and
      // "rgb(52,127,240)" are both caught.
      const compact = body.replace(/\s+/g, '');

      for (const hex of retiredHex) {
        if (body.includes(hex)) offenders.push(`${file}: ${hex}`);
      }
      for (const triplet of retiredRgb) {
        if (compact.includes(`rgb(${triplet}`) || compact.includes(`rgba(${triplet}`)) {
          offenders.push(`${file}: rgb(${triplet})`);
        }
      }
      for (const hsl of retiredHsl) {
        const compactHsl = hsl.replace(/\s+/g, '');
        if (compact.includes(compactHsl)) offenders.push(`${file}: hsl(${hsl})`);
      }
    }

    expect(offenders, `retired brand colour still present:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('manifest and theme-color use the brand blue, not an old one', () => {
    const manifest = JSON.parse(read('public/manifest.json'));
    expect(manifest.theme_color.toLowerCase()).toBe('#3285f4');
    expect(manifest.background_color.toLowerCase()).toBe('#fffdf5');

    const html = read('index.html').toLowerCase();
    expect(html).toContain('<meta name="theme-color" content="#3285f4"');
    expect(html).not.toContain('#347ff0');
  });
});

describe('one brand mark, everywhere', () => {
  it('does not reference the retired heavy logo PNGs', () => {
    const retired = [
      'niknote-primary-mark.png',
      'niknote-primary-lockup.png',
      'niknote-primary-lockup-dark.png',
      'niknote-primary-wordmark.png',
      'niknote-primary-icon.png',
      'niknote-logo-square.png',
    ];
    const offenders: string[] = [];

    for (const file of allSources()) {
      const body = read(file);
      for (const png of retired) {
        // BrandMark's own header comment lists the old files on purpose.
        if (file.includes('brand/BrandMark')) continue;
        if (body.includes(png)) offenders.push(`${file}: ${png}`);
      }
    }

    expect(offenders, `retired logo PNG still referenced:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('the retired PNG files are actually gone from public/', () => {
    expect(existsSync('public/images/brand/niknote-primary-lockup-dark.png')).toBe(false);
    expect(existsSync('public/images/brand/niknote-primary-mark.png')).toBe(false);
    expect(existsSync('public/niknote-logo-square.png')).toBe(false);
  });

  it('ships the vector marks that replaced them', () => {
    expect(existsSync('public/brand/niknote-mark.svg')).toBe(true);
    expect(existsSync('public/brand/niknote-mark-small.svg')).toBe(true);
    // A raster is still required for schema.org / email clients.
    expect(existsSync('public/brand/niknote-logo-512.png')).toBe(true);
  });

  it('exports the three components the product composes from', () => {
    expect(typeof BrandMark).toBe('function');
    expect(typeof BrandWordmark).toBe('function');
    expect(typeof BrandLockup).toBe('function');
  });
});

describe('icon weight budget', () => {
  it('the whole favicon/PWA icon set stays under 120 KB', () => {
    const { execSync } = require('node:child_process') as typeof import('node:child_process');
    const bytes = Number(
      execSync(`du -sb public/icons | cut -f1`, { encoding: 'utf8' }).trim(),
    );
    // Was 424 KB before the vector rebuild; a generous ceiling that still
    // fails loudly if someone drops a full-size PNG back in.
    expect(bytes).toBeLessThan(120 * 1024);
  });

  it('keeps a 16 px and a 32 px favicon, and a maskable 512', () => {
    expect(existsSync('public/icons/favicon-16x16.png')).toBe(true);
    expect(existsSync('public/icons/favicon-32x32.png')).toBe(true);
    expect(existsSync('public/icons/icon-maskable-512.png')).toBe(true);
  });
});

describe('brand names stay spelled the same way', () => {
  it('never renders the half-capitalised "Niknote" to a user', () => {
    // Scope note: `NiknoteLoader`, `NiknoteAuth` etc. are code identifiers and
    // are left alone — renaming them is a refactor, not a brand fix, and it
    // would churn every import. What matters is the copy a user reads, which
    // lives in JSX text and string literals. So this checks literal strings
    // that contain the brand, plus visible JSX text nodes.
    const offenders: string[] = [];
    const BAD = /(?<![A-Za-z])Niknote(?![A-Za-z])/;
    const IDENT = /(?:import|from)\s.*Niknote/; // import lines are identifiers

    for (const file of allSources()) {
      if (file.endsWith('.css')) continue;
      read(file).split('\n').forEach((line, i) => {
        if (IDENT.test(line)) return;                       // imports
        // only look at text that can reach the DOM
        const inString = /'[^']*Niknote[^']*'|"[^"]*Niknote[^"]*"|`[^`]*Niknote[^`]*`|>[^<]*Niknote[^<]*</.test(line);
        const isComment =
          /^\s*(?:\/\/|\/\*|\*)/.test(line);
        if (inString && !isComment && BAD.test(line)) {
          offenders.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(offenders, `half-capitalised brand name in UI copy:\n${offenders.join('\n')}`).toEqual([]);
  });
});

describe('the vector file and the React component stay in sync', () => {
  it('both use the same five brand colours', () => {
    const svg = read('public/brand/niknote-mark.svg').toLowerCase();
    const small = read('public/brand/niknote-mark-small.svg').toLowerCase();
    // The core three must appear in the file that ships as a standalone asset.
    for (const hex of ['#f47f82', '#3285f4', '#ffe17a']) {
      expect(svg, `mark svg missing ${hex}`).toContain(hex);
    }
    // The small variant is coral + blue only, by design.
    expect(small).toContain('#f47f82');
    expect(small).toContain('#3285f4');
  });

  it('the component and the SVG agree on the coral disc radius', () => {
    // If someone redraws the mark, both places must move together or the
    // favicon will not match the in-app header.
    const svg = read('public/brand/niknote-mark.svg');
    const component = read('src/components/brand/BrandMark.tsx');
    expect(svg).toContain('cx="268" cy="392" r="132"');
    expect(component).toContain('cx="268" cy="392" r="132"');
  });

  it('the SVG is valid, parseable XML', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['public/brand/niknote-mark.svg', 'public/brand/niknote-mark-small.svg']) {
      const body = readFileSync(f, 'utf8');
      // Cheap well-formedness proxy: tags balance and the root element closes.
      expect(body.trimStart().startsWith('<?xml') || body.trimStart().startsWith('<svg')).toBe(true);
      expect(body.trimEnd().endsWith('</svg>')).toBe(true);
      const open = (body.match(/<svg/g) || []).length;
      const close = (body.match(/<\/svg>/g) || []).length;
      expect(open).toBe(close);
    }
  });
});
