// Regression guard for the two sidebar entries that used to drop users out
// of the desktop product. /habit and /money rendered mobile pages full screen
// (no shell, no breadcrumb, greeting as the h1).
//
// This asserts the wiring rather than the pixels: both routes must render a
// desktop page component, and neither may point at the legacy mobile page.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

/** The JSX element rendered for a given route path. */
function routeElement(path: string): string {
  const line = app.split('\n').find((l) => l.includes(`path="${path}"`));
  if (!line) throw new Error(`route ${path} not found in App.tsx`);
  return line;
}

describe('desktop shell coverage for sidebar routes', () => {
  it('/habit renders the desktop habit page inside ResponsivePage', () => {
    const el = routeElement('/habit');
    expect(el).toContain('DesktopHabit');
    expect(el).toContain('ResponsivePage');
    // Mobile still gets MobileExperience through ResponsivePage.
    expect(el).not.toContain('NikHabitPage');
  });

  it('/money renders the desktop money page inside ResponsivePage', () => {
    const el = routeElement('/money');
    expect(el).toContain('DesktopMoney');
    expect(el).toContain('ResponsivePage');
    expect(el).not.toContain('MoneyTrackerPage');
  });

  it('every route in the sidebar points at a route that exists', () => {
    // GROUPS in DesktopShell is the source of truth for what the sidebar links
    // to. Anything there that resolves to a mobile page is a trap.
    const shell = readFileSync(resolve(process.cwd(), 'src/components/desktop/DesktopShell.tsx'), 'utf8');
    const targets = [...shell.matchAll(/to: '(\/[a-z-]+)'/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(8);
    // Some pages own their shell internally (Playground renders <DesktopShell>
    // itself), so the assertion is "the route resolves" rather than "it names a
    // desktop component". The two routes that specifically regressed onto mobile
    // pages are covered by the two tests above.
    for (const target of targets) {
      expect(() => routeElement(target), `${target} has no route`).not.toThrow();
    }
  });
});
