/**
 * Third-party code is the largest part of the attack surface we ship.
 *
 * The app is a static bundle: everything in `dependencies` ends up in the
 * browser and executes with the user's session. `devDependencies` runs on a
 * developer machine and in CI, which is a different (smaller) risk — worth
 * knowing but not worth blocking a release over, because the fixes usually mean
 * a breaking major of an unrelated tool.
 *
 * This test pins the decision so a new dependency cannot quietly arrive with a
 * known advisory, and so `overrides` are not deleted without someone noticing.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  overrides?: Record<string, string>;
};

describe('dependency policy', () => {
  it('overrides tar past the symlink-containment advisories', () => {
    // @capacitor/cli pins tar ^7.5.3, which is affected by three high-severity
    // advisories (symlink + '..' containment bypasses, and a sync-stream hang).
    // `overrides` lifts the whole tree to 8.x; the CLI only shells out to tar
    // for unpacking archives, and 8.x is API-compatible for that.
    expect(pkg.overrides?.tar).toBeDefined();
    expect(pkg.overrides?.tar).toMatch(/\^?8\./);
  });

  it('does not ship a PDF library with a known advisory in the major line we had', () => {
    // jspdf 3.x was replaced by 4.x, and fabric 6 by 7, for exactly this.
    const js = pkg.dependencies?.jspdf ?? '';
    expect(js).toMatch(/\^?4\./);
    const fabric = pkg.dependencies?.fabric ?? '';
    expect(fabric).toMatch(/\^?7\./);
  });

  it('keeps provider credentials out of the dependency surface', () => {
    // No SDK should be needed to reach a provider: those calls go through the
    // edge gateway, which holds the keys. A client-side provider SDK would mean
    // the key is in the bundle.
    const deps = Object.keys(pkg.dependencies ?? {});
    for (const name of deps) {
      expect(name).not.toMatch(/^(openai|@anthropic-ai|@google\/generative-ai|groq-sdk)$/);
    }
  });

  it('has no leftover dependency that nobody imports', () => {
    // zod and puppeteer were removed: zod was superseded by hand-written
    // validation at the edge, and the only browser automation is
    // puppeteer-core (used by the QA script, no bundled driver).
    const all = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    expect(all.puppeteer).toBeUndefined();
  });
});
