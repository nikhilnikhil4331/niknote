// ============================================================
// NikAI — the Dark Studio.
//
// The old workspace was a light sheet with its own private palette. It was
// dragged onto the brand tokens in an earlier round, which is the only reason
// this redesign is a stylesheet rather than a rewrite: the surfaces are read
// by NAME in 175 places, so redefining the names turns the room dark.
//
// These tests exist because that trick is fragile in a specific way — a single
// component that hardcodes `bg-white` or an ivory hex escapes the remap and
// glows in the dark. So the assertions are about what the token layer promises,
// not about how any one component looks.
// ============================================================

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

const css = fs.readFileSync('src/components/nikai/nikai.css', 'utf8');
const workspace = fs.readFileSync('src/components/nikai/NikAIWorkspace.tsx', 'utf8');

/** The block of a single declaration, so a test can say "inside .nn-nikai". */
const blockFor = (selector: string) => {
  const i = css.indexOf(selector);
  if (i === -1) return '';
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
};

describe('the room is the logo\'s ink', () => {
  it('does not paint the studio on an ivory sheet', () => {
    // The inline style that shipped before: background ivory + a pastel
    // landscape image. No stylesheet can override an inline background, so it
    // had to be removed from the component.
    expect(workspace).not.toMatch(/nikai-horizon-bg/);
    expect(workspace).not.toMatch(/backgroundColor:\s*'var\(--nn-ivory\)'/);
  });

  it('gives the stage its own class instead of an inline background', () => {
    expect(workspace).toMatch(/nn-nikai-stage/);
  });

  it('redefines the surface tokens under the studio scope', () => {
    // Only surfaces. The accents must survive untouched, because they are the
    // signal colours and they were chosen to work on both grounds.
    const scope = blockFor('.nn-nikai {\n  --nn-background');
    expect(scope).not.toBe('');
    for (const token of ['--nn-background', '--nn-surface', '--nn-border', '--nn-text-primary']) {
      expect(scope, token).toContain(token);
    }
  });

  it('leaves the three accents alone', () => {
    // A redefinition here would mean the brand colours were being "corrected",
    // which is how the private palette got in the first place.
    const scope = blockFor('.nn-nikai {\n  --nn-background');
    expect(scope).not.toMatch(/--nn-blue:\s*#/);
    expect(scope).not.toMatch(/--nn-coral:\s*#/);
    expect(scope).not.toMatch(/--nn-yellow:\s*#/);
  });
});

describe('the shadow survives the flip', () => {
  it('turns the brand offset shadow ivory, because ink on ink is no shadow', () => {
    expect(css).toMatch(/--nn-shadow-brand:\s*3px 3px 0 color-mix\(in srgb, var\(--nn-ivory\)/);
  });

  it('keeps a primary action that is the brightest thing on screen', () => {
    const primary = blockFor('.nn-nikai-primary {');
    expect(primary).toContain('var(--nn-yellow)');
    expect(primary).toContain('var(--nn-shadow-brand)');
  });

  it('gives the primary a focus ring that is visible on ink', () => {
    expect(css).toMatch(/\.nn-nikai-primary:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--nn-blue\)/);
  });
});

describe('the answer has a hierarchy', () => {
  it('sets one display line in the drawn face, with a yellow clause', () => {
    const display = blockFor('.nn-nikai-display {');
    expect(display).toContain('var(--nn-font-display)');
    expect(css).toMatch(/\.nn-nikai-display em\s*\{[^}]*color:\s*var\(--nn-yellow\)/);
  });

  it('holds prose at a readable measure rather than the full width', () => {
    const prose = blockFor('.nn-nikai-prose {');
    const measure = /max-width:\s*(\d+)ch/.exec(prose);
    expect(measure).not.toBeNull();
    // 60-80 characters is the range that does not turn reading into scanning.
    expect(Number(measure![1])).toBeGreaterThanOrEqual(60);
    expect(Number(measure![1])).toBeLessThanOrEqual(80);
  });

  it('treats a produced chart as a labelled figure, not a floating image', () => {
    expect(css).toMatch(/\.nn-nikai-figure\s*\{[^}]*border:/);
    expect(css).toMatch(/\.nn-nikai-figure > figcaption/);
  });
});

describe('the thread list reads at a glance', () => {
  it('marks the active thread with a bar, not a filled row', () => {
    // A filled row made every row look equally active; the bar is a point, and
    // a point can be found without reading.
    expect(css).toMatch(/\.nn-nikai-thread\[data-active='true'\]::before,[\s\S]*?width:\s*3px/);
  });

  it('keeps a visible focus ring on every interactive element', () => {
    for (const sel of ['.nn-nikai-thread:focus-visible', '.nn-nikai-starter:focus-visible']) {
      expect(css, sel).toMatch(new RegExp(`${sel.replace(/[.\\[\\]]/g, '\\$&')}\\s*\\{[^}]*outline`));
    }
  });
});

describe('the studio does not leak light', () => {
  it('has no bare white or black utilities in the workspace component', () => {
    // These are the exact classes the token migration replaced. A new one
    // appearing here is a surface that will glow on the dark ramp.
    expect(workspace).not.toMatch(/\bbg-white\b/);
    expect(workspace).not.toMatch(/\btext-black\b/);
    expect(workspace).not.toMatch(/\bborder-white\b/);
  });

  it('keeps hex literals to the three root tokens', () => {
    // Colour belongs to the token layer. Comments may name a colour to explain
    // a decision — that is documentation, not a declaration — so they are
    // stripped before the check.
    //
    // The page design needs exactly three literal colours to exist at all:
    // the paper, the ink, and the one accent. Every other value in the file is
    // mixed from those. The check is therefore not "no hex anywhere" but "no
    // hex outside the roots", which is the stronger statement of the same rule:
    // a fourth literal appearing later means somebody stopped deriving.
    const declarations = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const hexLines = declarations
      .split('\n')
      .filter((line) => /#[0-9a-fA-F]{3,8}\b/.test(line));
    for (const line of hexLines) {
      expect(line, `root tokens only: ${line.trim()}`).toMatch(/--nk-(paper|paper-2|ink|coral):/);
    }
  });

  it('respects a reduced-motion preference', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it('restyles selection and scrollbars so neither is the OS default', () => {
    expect(css).toMatch(/\.nn-nikai ::selection/);
    expect(css).toMatch(/\.nn-nikai \*::-webkit-scrollbar-thumb/);
  });
});

describe('the voice can actually reach its model', () => {
  // Kokoro's weights live on the Hugging Face CDN. If connect-src does not
  // list it, the fetch fails silently in the browser and the neural voice
  // simply never arrives — which looks like a slow network, not like a
  // misconfiguration. So the policy is asserted here, next to the engine.
  const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  const header = vercel.headers
    .flatMap((h: { headers: { key: string; value: string }[] }) => h.headers)
    .find((h: { key: string }) => h.key === 'Content-Security-Policy');

  it('lists the model CDN in connect-src', () => {
    const connect = /connect-src([^;]*)/.exec(header.value)?.[1] ?? '';
    expect(connect).toContain('https://huggingface.co');
    expect(connect).toContain('*.huggingface.co');
  });

  it('still refuses arbitrary origins', () => {
    const connect = /connect-src([^;]*)/.exec(header.value)?.[1] ?? '';
    // A wildcard of everything would defeat the point of having the header.
    expect(connect).not.toMatch(/connect-src[^;]*\shttps:\/\/\*\s/);
    expect(connect).not.toContain("*'");
  });

  it('permits wasm-unsafe-eval, which the ONNX runtime needs', () => {
    const script = /script-src([^;]*)/.exec(header.value)?.[1] ?? '';
    expect(script).toContain("'wasm-unsafe-eval'");
  });

  it('permits blob workers, which is how transformers.js runs the model', () => {
    const worker = /worker-src([^;]*)/.exec(header.value)?.[1] ?? '';
    expect(worker).toContain('blob:');
  });
});

describe('the neural voice can be installed and deployed', () => {
  // kokoro-js pulls in onnxruntime-node, which runs a postinstall that
  // downloads a CUDA build of ONNX Runtime from GitHub releases. On Vercel
  // that download is a hard build failure — the linux-x64-gpu 1.21.0 tarball
  // 404s, `npm install` exits 1, and the deployment dies before Vite ever
  // runs. The browser build never loads the native runtime, so the download is
  // pure cost. The flag below is read by the package's install script and
  // short-circuits it; it has to live in the repo, because Vercel installs
  // from the repo.
  it('tells onnxruntime-node to skip its CUDA binary download', () => {
    const npmrc = fs.readFileSync('.npmrc', 'utf8');
    expect(npmrc).toMatch(/onnxruntime-node-install-cuda\s*=\s*skip/);
  });

  it('keeps the skip in npm terms, not some other runner', () => {
    const npmrc = fs.readFileSync('.npmrc', 'utf8');
    // npm turns `a-b=c` into npm_config_a_b, which is what install.js reads.
    // Spelling it with capitals or underscores would be silently ignored.
    expect(npmrc).not.toMatch(/onnxruntime-node-install-cuda\s*=\s*["'`]/);
    expect(npmrc).not.toMatch(/ONNXRUNTIME_NODE_INSTALL_CUDA/);
  });
});
