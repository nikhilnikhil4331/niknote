import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Regression: on a phone, every ResponsivePage route rendered MobileExperience.
 *
 * Tapping "Money Tracker" navigated to /money and the phone rendered the home
 * screen again, so the tracker looked impossible to open. The destination has
 * to actually render, or the control is decorative.
 */
describe('responsive routes keep their destination on mobile', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('names only the home routes that should render the mobile shell', async () => {
    const src = await import('node:fs').then((fs) =>
      fs.readFileSync('src/App.tsx', 'utf8'),
    );
    const m = /const MOBILE_SHELL_ROUTES = \[([^\]]+)\]/.exec(src);
    expect(m).toBeTruthy();
    const routes = m![1].split(',').map((r) => r.trim().replace(/['"]/g, ''));
    // the shell owns the home screen and nothing that has a page of its own
    expect(routes).toContain('/home');
    for (const own of ['/money', '/habit', '/routine', '/notebooks', '/focus']) {
      expect(routes, `${own} has its own page and must not be swallowed`).not.toContain(own);
    }
  });

  it('gates the shell swap on the pathname, not only on viewport', async () => {
    const src = await import('node:fs').then((fs) =>
      fs.readFileSync('src/App.tsx', 'utf8'),
    );
    const body = src.slice(src.indexOf('function ResponsivePage'));
    const fn = body.slice(0, body.indexOf('\n}') + 2);
    // The old implementation was `return mobile ? <MobileExperience /> : ...`
    expect(fn).toContain('pathname');
    expect(fn).toContain('MOBILE_SHELL_ROUTES');
  });
});
