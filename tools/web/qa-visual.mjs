import { createHash } from "node:crypto";
import { lstat, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { outsideOutput } from "./qa.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const nonempty = (value) => typeof value === "string" && value.trim().length > 0;
const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
};
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const dated = (value) => nonempty(value) && Number.isFinite(Date.parse(value));

function context(item) {
  if (!nonempty(item.id) || !nonempty(item.inputScope))
    throw Error("Visual requirement needs id and inputScope explaining its rendering inputs");
  const { scene, environment } = item;
  if (!["route", "selector", "state", "theme"].every((key) => nonempty(scene?.[key])))
    throw Error(`${item.id}: scene requires route, selector, state and theme`);
  if (
    ![
      "browser",
      "browserVersion",
      "platform",
      "locale",
      "direction",
      "timeZone",
      "colorScheme",
      "reducedMotion",
    ].every((key) => nonempty(environment?.[key])) ||
    !Array.isArray(environment?.fonts) ||
    !environment.fonts.length ||
    !environment.fonts.every(nonempty) ||
    !["width", "height", "dpr"].every(
      (key) => Number.isFinite(environment.viewport?.[key]) && environment.viewport[key] > 0,
    ) ||
    typeof environment.touch !== "boolean"
  )
    throw Error(
      `${item.id}: incomplete visual environment (including fonts, viewport/DPR and touch)`,
    );
  return { id: item.id, scene, environment, inputScope: item.inputScope };
}

// Scope is deliberately explicit: QA must include shared renderers, tokens,
// fixtures, fonts, dependencies and build inputs, not only the component file.
export async function fingerprint(repository, requirement, cache = new Map()) {
  repository = await realpath(repository);
  const base = context(requirement);
  if (!Array.isArray(requirement.inputPaths) || !requirement.inputPaths.length)
    throw Error(`${base.id}: empty inputPaths cannot prove reuse`);
  const inputPaths = [...new Set(requirement.inputPaths)].sort();
  const inputs = {};
  const visit = async (relative) => {
    if (
      !nonempty(relative) ||
      path.isAbsolute(relative) ||
      relative.split(/[\\/]/).some((part) => ["", ".", "..", ".git", "node_modules"].includes(part))
    )
      throw Error(`Invalid visual input path: ${relative}`);
    if (cache.has(relative)) {
      Object.assign(inputs, cache.get(relative));
      return;
    }
    const absolute = path.join(repository, relative);
    const info = await lstat(absolute);
    if (info.isSymbolicLink() || (await realpath(absolute)) !== absolute)
      throw Error(`Visual inputs must not follow symlinks: ${relative}`);
    if (info.isDirectory()) {
      for (const child of (await readdir(absolute)).sort()) await visit(`${relative}/${child}`);
    } else if (info.isFile()) {
      const entry = { [relative]: digest(await readFile(absolute)) };
      cache.set(relative, entry);
      Object.assign(inputs, entry);
    } else throw Error(`Visual input is not a regular file: ${relative}`);
  };
  for (const relative of inputPaths) await visit(relative);
  if (!Object.keys(inputs).length) throw Error(`${base.id}: no rendering input files`);
  return { ...base, inputPaths, inputs };
}

export async function planVisual(repository, current, prior = []) {
  if (!Array.isArray(current.visual?.requirements) || !current.visual.requirements.length)
    throw Error("Current QA summary needs nonempty visual.requirements");
  const shared = current.visual.defaults ?? {};
  const requirements = current.visual.requirements.map((item) => ({
    ...shared,
    ...item,
    environment: { ...shared.environment, ...item.environment },
    inputPaths: [...(shared.inputPaths ?? []), ...(item.inputPaths ?? [])],
  }));
  if (new Set(requirements.map((item) => item.id)).size !== requirements.length)
    throw Error("Duplicate visual requirement id");
  const records = [];
  for (const source of prior) {
    if (!Array.isArray(source.summary.visual?.evidence))
      throw Error(`${source.file}: missing visual.evidence`);
    for (const record of source.summary.visual.evidence) {
      context(record);
      if (
        !nonempty(record.capturedBuild) ||
        !nonempty(record.capturedRevision) ||
        !dated(record.capturedAt) ||
        record.kind !== "screenshot" ||
        !Array.isArray(record.inputPaths) ||
        !record.inputPaths.length ||
        !record.inputs ||
        !Object.keys(record.inputs).length ||
        !Object.values(record.inputs).every((value) => /^[a-f0-9]{64}$/.test(value)) ||
        !path.isAbsolute(record.artifact?.path ?? "") ||
        !/^[a-f0-9]{64}$/.test(record.artifact?.sha256 ?? "")
      )
        throw Error(`${source.file}: incomplete captured evidence for ${record.id}`);
      if (
        record.review &&
        (!nonempty(record.review.by) ||
          !dated(record.review.at) ||
          !["accepted", "rejected"].includes(record.review.decision) ||
          !nonempty(record.review.note))
      )
        throw Error(`${source.file}: invalid visual review for ${record.id}`);
      records.push({ record, source: source.file });
    }
  }
  const cache = new Map();
  const artifacts = new Map();
  const validArtifact = async (artifact) => {
    const key = JSON.stringify(artifact);
    if (!artifacts.has(key)) {
      let valid = false;
      try {
        const info = await lstat(artifact.path);
        valid = info.isFile() && digest(await readFile(artifact.path)) === artifact.sha256;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      artifacts.set(key, valid);
    }
    return artifacts.get(key);
  };
  const items = [];
  for (const requirement of requirements) {
    const expected = await fingerprint(repository, requirement, cache);
    const matches = [];
    for (const entry of records) {
      const { record } = entry;
      const captured = {
        ...context(record),
        inputPaths: [...new Set(record.inputPaths)].sort(),
        inputs: record.inputs,
      };
      if (equal(expected, captured) && (await validArtifact(record.artifact))) matches.push(entry);
    }
    const rejected = matches.some(({ record }) => record.review?.decision === "rejected");
    const accepted = matches.find(({ record }) => record.review?.decision === "accepted");
    let chosen = accepted ?? matches[0];
    let action = "capture-and-review";
    let reason = "No intact evidence matches all current rendering inputs, scene and environment";
    if (rejected) {
      chosen = matches.find(({ record }) => record.review?.decision === "rejected");
      action = "review-existing";
      reason = "Matching evidence has an unresolved rejection; resolve it before reuse";
    } else if (chosen) {
      action = accepted ? "reuse" : "review-existing";
      reason = "Rendering inputs, scene, environment and artifact bytes match";
    }
    items.push({
      id: expected.id,
      action,
      reason,
      fingerprint: expected,
      evidence: chosen ? { ...chosen.record, source: chosen.source } : null,
    });
  }
  return {
    kind: "visual-evidence-plan",
    acceptanceComplete: false,
    boundary:
      "Input scope still requires QA review. This plans static screenshot reuse; it does not inspect images, prove motion/touch behavior, or complete visual/user acceptance.",
    items,
  };
}

export async function main(args) {
  const { values } = parseArgs({
    args,
    options: {
      current: { type: "string" },
      reuse: { type: "string", multiple: true, default: [] },
      output: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "qa-visual.mjs --current QA-SUMMARY.json [--reuse PRIOR-QA.json ...] [--output OUTSIDE-REPO.json]\nReads visual.requirements and prior visual.evidence. No browser, screenshots, generation or automatic visual approval. See CONVENTIONS.md: 视觉验收与证据复用.",
    );
    return;
  }
  if (!values.current) throw Error("--current is required");
  const read = async (file) => JSON.parse(await readFile(file, "utf8"));
  const prior = [];
  for (const file of values.reuse)
    prior.push({ file: await realpath(file), summary: await read(file) });
  const result = await planVisual(root, await read(values.current), prior);
  const output = `${JSON.stringify(result, null, 2)}\n`;
  if (values.output)
    await writeFile(await outsideOutput(root, values.output), output, { flag: "wx" });
  else console.log(output.trimEnd());
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
