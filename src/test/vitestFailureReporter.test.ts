// ============================================================
// The CI failure reporter.
//
// This is a test of the *tool that reports test failures*, which sounds
// circular until you remember what happened: run 47366508224 failed with
// "vitest reported a failure but listed no failing test" while every assertion
// that ran had passed. The gate was blind to suite-level crashes, so it
// discarded the one field — `testResults[].message` — that said what broke.
//
// A reporter that cannot report is worse than no reporter, because it looks
// like one. So the reporter is tested against fabricated reports for every
// shape vitest actually produces.
// ============================================================

import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = 'scripts/vitest-failures.mjs';

/** Run the reporter against a fabricated report; return stdout + exit code. */
function run(report: unknown | string, log = ''): { out: string; code: number } {
  const dir = mkdtempSync(path.join(tmpdir(), 'vitest-reporter-'));
  const reportPath = path.join(dir, 'report.json');
  const logPath = path.join(dir, 'vitest.log');
  writeFileSync(
    reportPath,
    typeof report === 'string' ? report : JSON.stringify(report),
    'utf8',
  );
  writeFileSync(logPath, log, 'utf8');

  try {
    const out = execFileSync(process.execPath, [SCRIPT, reportPath, logPath], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { out, code: 0 };
  } catch (err) {
    const e = err as { stdout?: string; status?: number };
    return { out: e.stdout ?? '', code: e.status ?? 1 };
  }
}

/** A report shaped like vitest's, with a passing suite. */
function report(overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    numTotalTestSuites: 1,
    numTotalTests: 1,
    numFailedTests: 0,
    numFailedTestSuites: 0,
    testResults: [
      {
        name: '/repo/src/test/passing.test.ts',
        status: 'passed',
        assertionResults: [{ status: 'passed', fullName: 'works', failureMessages: [] }],
      },
    ],
    ...overrides,
  };
}

describe('the CI failure reporter sees what the old gate could not', () => {
  it('passes a clean report', () => {
    const { code } = run(report());
    // Exit 0 means "I found nothing". The caller decides whether that is a
    // problem, based on the test step's own outcome.
    expect(code).toBe(0);
  });

  it('reports an ordinary failing test with its assertion message', () => {
    const { out, code } = run(
      report({
        success: false,
        numFailedTests: 1,
        testResults: [
          {
            name: '/repo/src/test/broken.test.ts',
            status: 'failed',
            assertionResults: [
              {
                status: 'failed',
                fullName: 'adds up > does not add up',
                failureMessages: ['AssertionError: expected 2 to be 3'],
              },
            ],
          },
        ],
      }),
    );

    expect(code).toBe(1);
    expect(out).toContain('does not add up');
    expect(out).toContain('expected 2 to be 3');
    expect(out).toContain('failedTests=1');
  });

  it('reports a suite that failed before any test ran — THE REGRESSION', () => {
    // This is the exact shape of the crash that broke main. `assertionResults`
    // is empty; the reason lives in `message`. The old gate looked only at
    // assertionResults, found nothing, and printed "listed no failing test".
    const { out, code } = run(
      report({
        success: false,
        numFailedTestSuites: 1,
        testResults: [
          {
            name: '/repo/src/test/import-crash.test.ts',
            status: 'failed',
            message: "Error: Cannot find module '@/lib/nonexistent' imported from import-crash.test.ts",
            assertionResults: [],
          },
        ],
      }),
    );

    expect(code).toBe(1);
    // The message is the whole point: it must reach the annotation.
    expect(out).toContain('Cannot find module');
    expect(out).toContain('import-crash.test.ts');
    expect(out).toContain('[suite]');
    expect(out).toContain('failedSuites=1');
    // And it must NOT claim nothing failed.
    expect(out).not.toMatch(/listed no failing test/);
  });

  it('reports several suite crashes in one run', () => {
    const { out, code } = run(
      report({
        success: false,
        numFailedTestSuites: 2,
        testResults: [
          { name: '/repo/a.test.ts', status: 'failed', message: 'heap out of memory', assertionResults: [] },
          { name: '/repo/b.test.ts', status: 'failed', message: 'worker exited unexpectedly', assertionResults: [] },
          { name: '/repo/c.test.ts', status: 'passed', assertionResults: [] },
        ],
      }),
    );
    expect(code).toBe(1);
    expect(out).toContain('heap out of memory');
    expect(out).toContain('worker exited unexpectedly');
    expect(out).toContain('failedSuites=2');
  });

  it('prints the log tail when a suite fails, so the runner has the evidence', () => {
    const { out } = run(
      report({
        success: false,
        testResults: [
          { name: '/repo/a.test.ts', status: 'failed', message: 'boom', assertionResults: [] },
        ],
      }),
      'line one\nFATAL ERROR: Reached heap limit Allocation failed\n',
    );
    expect(out).toContain('last 8000 characters');
    expect(out).toContain('Reached heap limit');
  });

  it('treats a missing report as a failure, not a pass', () => {
    // The old gate handled this case, but only by accident. A run that writes
    // no report has not passed — the process died.
    const dir = mkdtempSync(path.join(tmpdir(), 'vitest-reporter-'));
    let out = '';
    let code = 0;
    try {
      execFileSync(process.execPath, [SCRIPT, path.join(dir, 'nope.json'), path.join(dir, 'nope.log')], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      const e = err as { stdout?: string; status?: number };
      out = e.stdout ?? '';
      code = e.status ?? 1;
    }
    expect(code).toBe(1);
    expect(out).toContain('no report');
  });

  it('treats unparseable JSON as a failure', () => {
    const { out, code } = run('{ this is not json');
    expect(code).toBe(1);
    expect(out).toMatch(/not valid JSON|no report/i);
  });

  it('says plainly when the report is clean but the run still failed', () => {
    // The fourth possibility: vitest exited non-zero, but the report it wrote
    // contains neither a failing test nor a failing suite. Something outside
    // the test model broke — an unhandled rejection during teardown, a worker
    // killed after its results were flushed. The gate must say so rather than
    // invent a cause or stay silent.
    const { out, code } = run(report({ success: false }), 'Error: worker exited\n');
    expect(code).toBe(1);
    expect(out).toContain('no failures');
    expect(out).toMatch(/process-level failure|process\.exit|unhandled/i);
  });

  it('escapes newlines so an annotation stays one line', () => {
    const { out } = run(
      report({
        success: false,
        testResults: [
          {
            name: '/repo/a.test.ts',
            status: 'failed',
            assertionResults: [
              {
                status: 'failed',
                fullName: 'multi line',
                failureMessages: ['line one\nline two\nline three'],
              },
            ],
          },
        ],
      }),
    );
    const errorLine = out.split('\n').find((l) => l.startsWith('::error') && l.includes('multi'))!;
    expect(errorLine).toBeTruthy();
    // GitHub annotations cannot contain raw newlines: they break the directive.
    expect(errorLine.endsWith('%0Aline two%0Aline three')).toBe(true);
  });
});

describe('the CI workflow actually uses the reporter', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');

  it('calls the script instead of an inline node -e blob', () => {
    expect(workflow).toContain('scripts/vitest-failures.mjs');
  });

  it('no longer carries the inline node -e that was blind to suite failures', () => {
    // The old blob is what lost the message. Keeping it around as a fallback
    // would mean the same blind spot persists wherever it runs.
    expect(workflow).not.toMatch(/node -e '[\s\S]{0,400}assertionResults/);
  });

  it('runs the same command a developer can reproduce locally', () => {
    // The runner and the developer must be running the same thing, or "works
    // on my machine" becomes unfalsifiable.
    expect(workflow).toContain('npm run test:ci');
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts['test:ci']).toContain('--outputFile=/tmp/vitest.json');
    expect(pkg.scripts['test:report']).toContain('scripts/vitest-failures.mjs');
  });

  it('gates on the test step outcome, not on the reporter exit code alone', () => {
    // The reporter exits 1 when it finds failures AND when it cannot tell.
    // The job must fail when the test step failed, whatever the reporter did.
    expect(workflow).toMatch(/if: steps\.tests\.outcome == 'failure'[\s\S]{0,400}exit 1/);
  });
});
