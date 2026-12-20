import { appendFileSync, writeFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export function resultStatus(test) {
  const result = test.results.at(-1);
  if (!result) return "notExecuted";
  if (test.outcome() === "flaky") return "flaky";
  if (result.status === "skipped")
    return test.annotations.some((a) => a.type === "skip" || a.type === "fixme")
      ? "skipped"
      : "notExecuted";
  if (test.expectedStatus === "failed" && result.status === "failed") return "expectedFailure";
  return result.status;
}

function testRecord(test, root) {
  return {
    id: test.id,
    project: test.parent.project().name,
    file: path.basename(test.location.file),
    selectorFile: path.relative(root, test.location.file).replaceAll(path.sep, "/"),
    title: test.titlePath().slice(3),
    smoke: test.tags.includes("@smoke"),
    tags: [...test.tags],
    status: resultStatus(test),
    durationMs: test.results.reduce((total, item) => total + item.duration, 0),
    attempts: test.results.length,
    annotations: structuredClone(test.annotations),
    errors: test.results.flatMap((item) => item.errors.map((e) => e.message ?? String(e))),
  };
}

function countsOf(tests) {
  const counts = {};
  for (const test of tests) counts[test.status] = (counts[test.status] ?? 0) + 1;
  return counts;
}

export async function recoverReport(outputPath) {
  let finalError;
  try {
    const existing = JSON.parse(await readFile(outputPath, "utf8"));
    if (Array.isArray(existing.tests) && typeof existing.status === "string") return existing;
    finalError = "The final Playwright report has an invalid shape.";
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    finalError = `The final Playwright report is unavailable: ${error.message}`;
  }
  const journalPath = `${outputPath}.journal.jsonl`;
  const lines = (await readFile(journalPath, "utf8")).split("\n");
  const latest = new Map();
  const errors = [finalError];
  let planned;
  let lastAt;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch (error) {
      if (index !== lines.length - 1) throw error;
      errors.push(`Truncated final journal record at line ${index + 1}: ${error.message}`);
      continue;
    }
    lastAt = entry.at;
    if (entry.kind === "planned") {
      if (planned || !Array.isArray(entry.tests)) throw Error("Invalid planned journal record");
      planned = entry;
      errors.push(...entry.errors);
    } else if (entry.kind === "testEnd") {
      if (!planned?.tests.some((test) => test.id === entry.test.id))
        throw Error(`Journal result has no planned test: ${entry.test.id}`);
      latest.set(entry.test.id, entry.test);
    } else if (entry.kind === "error") {
      errors.push(entry.message);
    } else {
      throw Error(`Unknown journal record: ${entry.kind}`);
    }
  }
  if (!planned) throw Error(`Missing planned tests in ${journalPath}`);
  const tests = planned.tests.map((test) => latest.get(test.id) ?? test);
  errors.push(
    `Playwright did not produce a complete final report; recovered ${latest.size}/${tests.length} test-end records from ${journalPath}. Remaining tests are notExecuted.`,
  );
  const report = {
    status: "interrupted",
    rootDir: planned.rootDir,
    sourceRoot: planned.sourceRoot,
    startedAt: planned.at,
    wallMs: Date.parse(lastAt) - Date.parse(planned.at),
    counts: countsOf(tests),
    tests,
    errors,
  };
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

export default class AcceptanceReporter {
  constructor(options) {
    this.output = options.output;
    this.journal = `${this.output}.journal.jsonl`;
    this.planned = [];
    this.latest = new Map();
    this.errors = [];
    this.started = Date.now();
  }
  onBegin(config, suite) {
    this.root = config.rootDir;
    const tests = suite.allTests();
    this.planned = tests.map((test) => testRecord(test, this.root));
    this.sourceRoot = tests.length ? path.dirname(tests[0].location.file) : null;
    writeFileSync(
      this.journal,
      `${JSON.stringify({
        kind: "planned",
        at: new Date(this.started).toISOString(),
        rootDir: this.root,
        sourceRoot: this.sourceRoot,
        tests: this.planned,
        errors: this.errors,
      })}\n`,
    );
  }
  onTestEnd(test, result) {
    const record = testRecord(test, this.root);
    this.latest.set(record.id, record);
    appendFileSync(
      this.journal,
      `${JSON.stringify({
        kind: "testEnd",
        at: new Date().toISOString(),
        test: record,
        errorDetails: test.results.flatMap((item) => item.errors),
      })}\n`,
    );
    // Playwright retains results until the engine exits. Completed assertion
    // steps can hold entire CSS snapshots. Only failures need their step tree
    // for diagnostics. Attachments, traces and the journal stay intact.
    if (record.status === "passed") result.steps.length = 0;
  }
  onError(error) {
    const message = error.message ?? String(error);
    this.errors.push(message);
    appendFileSync(
      this.journal,
      `${JSON.stringify({ kind: "error", at: new Date().toISOString(), message, error })}\n`,
    );
  }
  async onEnd(result) {
    const tests = this.planned.map((test) => this.latest.get(test.id) ?? test);
    await writeFile(
      this.output,
      `${JSON.stringify(
        {
          status: result.status,
          rootDir: this.root,
          sourceRoot: this.sourceRoot,
          startedAt: new Date(this.started).toISOString(),
          wallMs: Date.now() - this.started,
          counts: countsOf(tests),
          tests,
          errors: this.errors,
        },
        null,
        2,
      )}\n`,
    );
  }
}
