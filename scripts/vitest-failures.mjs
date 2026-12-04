#!/usr/bin/env node
/**
 * Turn a vitest JSON report into failing-test annotations for GitHub.
 *
 * WHY THIS IS A FILE AND NOT A `node -e` BLOB.
 *
 * The previous version lived inline in ci.yml and read the report like this:
 *
 *     const failed = (report?.testResults || []).flatMap((f) =>
 *       (f.assertionResults || []).filter((t) => t.status === "failed"))
 *
 * That only sees failures attached to an individual test. It is blind to the
 * other kind: a whole file can fail before any test in it runs — a module that
 * throws at import, a missing dependency, a worker killed for using too much
 * memory, a collection timeout. Vitest records those as
 *
 *     testResults[i].status === "failed"
 *     testResults[i].message  === "Error: Cannot find module ..."
 *
 * with `assertionResults: []`. The old gate found zero "failed tests" in that
 * report and printed
 *
 *     vitest reported a failure but listed no failing test — see the log above
 *
 * which is true, unhelpful, and — because it discards `message` — actively
 * misleading. It sent us looking for a flaky test when the real answer was in
 * the field it had just thrown away.
 *
 * THIS HAPPENED.
 *
 * Run 47366508224 on main, after PR #65 merged: job failed, every assertion
 * that ran had passed, and the annotation said "listed no failing test". The
 * suite was fine; a file had crashed at collection and the gate hid why.
 *
 * So the script now reports *both* kinds of failure, quotes the message, and
 * exits 1 when the report says the run failed even if it cannot name a test.
 * "I don't know why" is a legitimate outcome; "nothing failed" is not.
 *
 * Usage: node scripts/vitest-failures.mjs <report.json> [log]
 * Exit:  0 = no failures found (the caller should trust this only when the
 *             test step itself succeeded), 1 = failures found or unreadable.
 */

import fs from 'node:fs';

const [, , reportPath = '/tmp/vitest.json', logPath = '/tmp/vitest.log'] = process.argv;

function readIfExists(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** GitHub annotations escape %, CR, LF; file paths additionally escape : and , */
function escapeData(value) {
  return String(value ?? '').replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}
function escapeProp(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

function annotate({ file, title, message }) {
  const props = [`file=${escapeProp(file || 'unknown')}`];
  if (title) props.push(`title=${escapeProp(title.slice(0, 240))}`);
  console.log(`::error ${props.join(',')}::${escapeData(String(message || '').slice(0, 1200))}`);
}

const raw = readIfExists(reportPath);
let report = null;
if (raw) {
  try {
    report = JSON.parse(raw);
  } catch (err) {
    console.log(`vitest report at ${reportPath} is not valid JSON: ${err.message}`);
  }
}

const log = readIfExists(logPath);

function printLogTail() {
  // The tail is the only clue when a worker dies before it can report. Print
  // it rather than telling the reader to go and open the job log.
  if (log) {
    console.log('\n--- last 8000 characters of the vitest log ---');
    console.log(log.slice(-8000));
  } else {
    // Not fatal: `npm run test:ci` writes the report but only the CI wrapper
    // pipes stdout into a log. Say where the report came from and move on.
    console.log(`\n(no log at ${logPath}; the report above is the evidence)`);
  }
}

// ── no report at all ────────────────────────────────────────────────────────
if (!report) {
  console.log(
    raw
      ? `vitest wrote an unreadable report to ${reportPath}`
      : `vitest produced no report at ${reportPath} — the run probably never started or was killed`,
  );
  annotate({
    file: '.github/workflows/ci.yml',
    title: 'vitest produced no report',
    message:
      'The test process died before writing a JSON report. This is usually a crash at startup (missing dependency, config error) or the runner killing the job. The log tail below is the only evidence.',
  });
  printLogTail();
  process.exit(1);
}

const suites = Array.isArray(report.testResults) ? report.testResults : [];

// ── 1. individual test failures ─────────────────────────────────────────────
const failedTests = suites.flatMap((suite) =>
  (Array.isArray(suite.assertionResults) ? suite.assertionResults : [])
    .filter((test) => test.status === 'failed')
    .map((test) => ({
      kind: 'test',
      file: suite.name,
      name: test.fullName || test.title || '(unnamed test)',
      message: (test.failureMessages || []).join('\n'),
    })),
);

// ── 2. suite-level failures: the ones the old gate could not see ────────────
const failedSuites = suites
  .filter((suite) => suite.status === 'failed' && !(suite.assertionResults || []).length)
  .map((suite) => ({
    kind: 'suite',
    file: suite.name,
    name: 'suite failed before or outside any test',
    message: suite.message || '(vitest recorded no message for this suite)',
  }));

// A suite can also be marked failed while *some* of its tests failed; that is
// already covered by the test loop above, so only the zero-assertion case is
// reported separately. Otherwise every ordinary failure would appear twice.

const failures = [...failedTests, ...failedSuites];

// ── 3. what actually happened, in the order that helps most ─────────────────
console.log(
  `vitest report: success=${report.success}  suites=${suites.length}  ` +
    `tests=${report.numTotalTests ?? '?'}  ` +
    `failedTests=${failedTests.length}  failedSuites=${failedSuites.length}`,
);

if (report.success === true && failures.length === 0) {
  // A clean report. Exit 0 and say nothing alarming: the script is also run on
  // success (to prove it is wired up), so a green run must not print warnings.
  console.log('no failures');
  process.exit(0);
}

if (failures.length === 0) {
  // The report does not claim success, yet names no failing test or suite.
  // Something outside the test model broke: an unhandled rejection during
  // teardown, a worker killed after its results were flushed, a stack overflow.
  console.log('The report lists no failures, but it is not marked successful.');
  console.log(
    'That usually means vitest exited non-zero for a reason it could not attribute: ' +
      'an unhandled rejection between files, a crash during teardown, a worker killed ' +
      'by the OS, or a stack overflow outside a test.',
  );
  annotate({
    file: '.github/workflows/ci.yml',
    title: 'tests failed with no attributed failure',
    message:
      'vitest exited non-zero but the JSON report contains neither a failing test nor a ' +
      'failing suite. This is a process-level failure (worker killed, unhandled rejection ' +
      'during teardown, or out of memory). The log tail below is the evidence.',
  });
  printLogTail();
  process.exit(1);
}

for (const failure of failures) {
  const where = failure.kind === 'suite' ? `${failure.file} (whole file)` : failure.file;
  annotate({ file: where, title: failure.name, message: failure.message });
}

// A compact summary for readers who scroll instead of reading annotations.
console.log(`\n${failures.length} failure(s):`);
for (const failure of failures) {
  const firstLine = failure.message.split('\n').find((l) => l.trim()) || '(no message)';
  console.log(`  [${failure.kind}] ${failure.file.replace(`${process.cwd()}/`, '')}`);
  console.log(`         ${failure.name}`);
  console.log(`         ${firstLine.trim().slice(0, 300)}`);
}

if (failedSuites.length) {
  printLogTail();
}

process.exit(1);
