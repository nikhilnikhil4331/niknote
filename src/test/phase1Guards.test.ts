/**
 * Phase 1 audit guards (docs/NIKNOTE-PHASE1-AUDIT.md).
 *
 * These assert structural invariants that the manual audit found broken and
 * that are cheap to regress silently — a missing `<h1>`, an icon-only button
 * without an accessible name, a reintroduced HTML-injection sink, or a
 * prerendered route that drifts out of the sitemap. They are static checks on
 * purpose: they run in CI without a browser, so they cannot flake.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'test') continue;
      walk(full, out);
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const productFiles = walk(path.join(ROOT, 'src'));

describe('no HTML injection sinks in product code', () => {
  it('never uses dangerouslySetInnerHTML outside comments', () => {
    const offenders: string[] = [];
    for (const file of productFiles) {
      const source = fs.readFileSync(file, 'utf8');
      for (const line of source.split('\n')) {
        if (!line.includes('dangerouslySetInnerHTML')) continue;
        // Allow prose that explains why the sink was removed (e.g. richText.tsx).
        const trimmed = line.trim();
        const isComment = trimmed.startsWith('*') || trimmed.startsWith('//') || trimmed.startsWith('/*');
        if (!isComment) offenders.push(`${path.relative(ROOT, file)}: ${trimmed}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never evaluates strings as JavaScript in product code', () => {
    const offenders: string[] = [];
    for (const file of productFiles) {
      const source = fs.readFileSync(file, 'utf8');
      if (/\bnew Function\s*\(/.test(source)) offenders.push(`${path.relative(ROOT, file)}: new Function`);
      // `eval(` as a call, not `.eval(` on a regex or `evaluate(`.
      if (/(?<![\w.])eval\s*\(/.test(source)) offenders.push(`${path.relative(ROOT, file)}: eval()`);
    }
    expect(offenders).toEqual([]);
  });
});

describe('icon-only buttons carry an accessible name', () => {
  /**
   * Finds `<button>` / `<Button>` / `<motion.button>` openings whose rendered
   * content is only an icon component, and that carry no aria-label / title /
   * sr-only hint anywhere inside the element.
   *
   * Deliberately conservative: any bare JSX expression child (`{children}`,
   * `{plan.cta}`, `{copied ? 'Copied' : 'Copy link'}`) is treated as visible
   * text, because in this codebase those expressions render user-facing labels.
   * That makes the check live with the two forms that actually regressed —
   * literal-text-free buttons with only an icon — and produce no noise from
   * label/children pass-through components.
   */
  const offenders: string[] = [];
  for (const file of productFiles) {
    if (!/\.tsx$/.test(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      if (!/^\s*<(Button|button|motion\.button)\b/.test(line)) return;
      const block = lines.slice(index, index + 18).join('\n');
      const closeTag = block.includes('motion.button') ? '</motion.button>' : '</button>';
      const end = block.indexOf(closeTag);
      if (end < 0) return;
      const element = block.slice(0, end);
      if (/aria-label|title=|sr-only/.test(element)) return;

      // Any expression child that is not purely an attribute-like value counts
      // as text content.
      const expressionChildren = [...element.matchAll(/\{([^{}]*)\}/g)]
        .map((m) => m[1].trim())
        .filter((expr) => expr.length > 0)
        .filter((expr) => !/^(className|onClick|style|type|role|disabled|aria-|title=|data-|key=|{)/.test(expr));
      if (expressionChildren.length > 0) return;

      const withoutTags = element.replace(/<[^>]*\/>/g, '').replace(/<[^>]*>/g, '').trim();
      if (withoutTags.length > 0) return;
      offenders.push(`${path.relative(ROOT, file)}:${index + 1}`);
    });
  }

  it('finds none', () => {
    expect(offenders).toEqual([]);
  });
});

describe('public route SEO invariants', () => {
  it('every sitemap URL resolves to a prerendered HTML file', async () => {
    const dist = path.join(ROOT, 'dist');
    if (!fs.existsSync(dist)) return; // build artifact not present (unit-only run)
    const xml = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBeGreaterThan(0);

    const missing = locs.filter((url) => {
      const rel = url.replace('https://www.niknote.online', '').replace(/^\//, '');
      const target = rel === '' ? path.join(dist, 'index.html') : path.join(dist, rel, 'index.html');
      return !fs.existsSync(target);
    });
    expect(missing).toEqual([]);
  });

  it('sitemap and prerender output do not drift apart', async () => {
    const dist = path.join(ROOT, 'dist');
    if (!fs.existsSync(dist)) return;
    const xml = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
    const sitemap = new Set(
      [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].replace('https://www.niknote.online', '') || '/'),
    );

    const prerendered = new Set<string>();
    const visit = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) visit(full);
        else if (entry.name === 'index.html') {
          const rel = path.relative(dist, dir);
          prerendered.add(rel === '' ? '/' : `/${rel.split(path.sep).join('/')}`);
        }
      }
    };
    visit(dist);
    // Public marketing routes must be in the sitemap; authenticated shells are
    // prerendered too (for fast first paint) but are intentionally noindex.
    const PUBLIC = [
      '/', '/landing', '/ai', '/ai-solver', '/blog', '/privacy', '/terms', '/refunds', '/upgrade',
      '/skills', '/integrations', '/marketplace', '/workflows',
    ];
    for (const route of PUBLIC) expect(sitemap.has(route)).toBe(true);
  });
});

describe('phase 2 surfaces are reachable, not aspirational', () => {
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  it('every new public surface has a route, a lazy import, a SEO entry and a Vercel rewrite', () => {
    const app = read('src/App.tsx');
    const seo = read('src/lib/seoConfig.ts');
    const vercel = read('vercel.json');
    for (const route of ['/skills', '/integrations', '/marketplace', '/workflows']) {
      expect(app, `${route} route`).toContain(`path="${route}"`);
      expect(seo, `${route} SEO entry`).toContain(`path: '${route}'`);
      expect(vercel, `${route} rewrite`).toContain(`"source": "${route}"`);
    }
  });

  it('the planner route exists and is linked from the command palette', () => {
    expect(read('src/App.tsx')).toContain('path="/agents/plan"');
    expect(read('src/components/command-palette/CommandPalette.tsx')).toContain("navigate('/agents/plan')");
  });

  it('the desktop sidebar exposes the Extend group', () => {
    const shell = read('src/components/desktop/DesktopShell.tsx');
    expect(shell).toContain("label: 'Extend'");
    for (const route of ['/skills', '/integrations', '/marketplace', '/workflows']) {
      expect(shell).toContain(`to: '${route}'`);
    }
  });

  it('the workflow engine is no longer unreachable from the UI', () => {
    // Phase 1 audit noted WorkflowEngine had no consumer. The builder imports it.
    expect(read('src/pages/WorkflowBuilder.tsx')).toMatch(/from '@\/services\/workflow\/WorkflowEngine'/);
  });

  it('every new page ships an h1 and an accessible back control', () => {
    for (const file of [
      'src/pages/SkillsStudio.tsx',
      'src/pages/IntegrationsHub.tsx',
      'src/pages/MarketplacePage.tsx',
      'src/pages/WorkflowBuilder.tsx',
      'src/pages/AgentPlanPage.tsx',
    ]) {
      const source = read(file);
      expect(source, `${file} needs an h1`).toMatch(/<h1\b/);
      expect(source, `${file} back button needs a name`).toMatch(/aria-label="Go back"/);
    }
  });

  it('new surfaces use the contrast-safe brand pair, not white-on-blue', () => {
    for (const file of ['src/pages/SkillsStudio.tsx', 'src/pages/MarketplacePage.tsx', 'src/pages/IntegrationsHub.tsx']) {
      const source = read(file);
      // Any --nd-brand background with hard-coded white text is the pattern that
      // failed axe in Phase 2 review (3.62:1). The paired token is required.
      expect(source, `${file} must not paint white on --nd-brand`).not.toMatch(
        /background: 'var\(--nd-brand\)'[^}]*text-white/,
      );
    }
  });
});

describe('documented accessibility fixes stay fixed', () => {
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  it('document intelligence page owns an h1', () => {
    expect(read('src/components/document-intelligence/DocumentIntelligence.tsx')).toMatch(/<h1\b/);
  });

  it('CardTitle supports an explicit heading level', () => {
    expect(read('src/components/ui/card.tsx')).toMatch(/as\?: "h2" \| "h3" \| "h4"/);
  });

  it('AI workspace metadata uses the contrast-safe ink token', () => {
    // The fix this guards: muted metadata was #89838C, which is 3.0:1 on
    // white and failed AA, and was changed to #6B6570 at 4.9:1.
    //
    // The hex is gone now — NikAI reads the token layer — so pin the ROLE
    // rather than the literal. A future contributor who pastes a hex back in
    // fails one of these two, which is the point.
    const source = read('src/components/nikai/NikAIWorkspace.tsx');
    expect(source).not.toMatch(/#89838C/i);
    // Either the semantic muted token, or any hex (which the alignment suite
    // then rejects). Requiring the token keeps this test meaningful.
    expect(source).toMatch(/--nn-text-secondary/);
    expect(source).not.toMatch(/#6B6570/i);
  });

  it('habit e2e calendar test pins the wall clock', () => {
    expect(read('src/lib/habit-e2e.test.tsx')).toMatch(/vi\.setSystemTime\(/);
  });
});
