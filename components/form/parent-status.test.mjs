import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { build } from "../../tools/web/node_modules/esbuild/lib/main.js";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url)),
  ts = require("typescript-ast"),
  bundle = await build({
    entryPoints: [new URL("./parent-status.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  }),
  { registerParentStatus } = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  );
const flush = () => Promise.resolve();
// These objects are identity tokens only. The bridge never queries or emulates DOM.
const root = () => ({}),
  contribution = (source, target, key, errors = [], warnings = []) => ({
    source,
    target,
    key,
    errors,
    warnings,
  });

function originalNotifier() {
  assert.equal(require("antd/package.json").version, "6.6.7");
  const filename = path.join(
      path.dirname(require.resolve("antd/package.json")),
      "lib/form/FormItem/index.js",
    ),
    file = ts.createSourceFile(
      filename,
      readFileSync(filename, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
  let declaration;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === "onSubItemMetaChange")
      declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(declaration);
  let current = {};
  const notify = new Function(
    "setSubFieldErrors",
    "NAME_SPLIT",
    "_toConsumableArray2",
    `return (${declaration.initializer.getText(file)});`,
  )(
    (update) => {
      current = update(current);
    },
    "__SPLIT__",
    { default: require("@babel/runtime/helpers/toConsumableArray") },
  );
  return {
    notify,
    get current() {
      return current;
    },
  };
}

function originalField(ref, notify) {
  assert.equal(require("@rc-component/form/package.json").version, "1.8.6");
  const filename = path.join(
      path.dirname(require.resolve("@rc-component/form/package.json")),
      "lib/Field.js",
    ),
    file = ts.createSourceFile(
      filename,
      readFileSync(filename, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
  let declaration;
  const visit = (node) => {
    if (ts.isPropertyDeclaration(node) && node.name.getText(file) === "triggerMetaEvent")
      declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  assert.ok(declaration);
  const field = {
    props: { onMetaChange: notify },
    metaCache: null,
    getMeta: () => ({ ...ref().meta, errors: ref().errors, warnings: ref().warnings }),
  };
  return new Function("_util", `return (${declaration.initializer.getText(file)});`).call(
    field,
    require("@rc-component/util"),
  );
}

test("live contributions notify the actual parent once per changed fingerprint and clear on removal", async () => {
  const events = {},
    source = root();
  let refs = [contribution(source, "item", "name", ["first"])],
    paints = 0;
  let parent;
  parent = registerParentStatus(events, root(), {
    read: () => [],
    targets: () => ["item"],
    repaint() {
      paints++;
      parent.read("item");
      parent.publish();
    },
  });
  const child = registerParentStatus(events, root(), {
    read: () => refs,
    targets: () => [],
    repaint: () => assert.fail("child does not own the parent Item"),
  });
  assert.equal(parent.read("item")[0], refs[0]);
  assert.equal(parent.read("item")[0].errors, refs[0].errors);
  await flush();
  assert.equal(paints, 1);
  refs = [contribution(source, "item", "name", ["first"])];
  child.publish();
  await flush();
  assert.equal(paints, 1);
  assert.equal(parent.read("item")[0], refs[0]);
  refs[0].errors.push("changed");
  child.publish();
  child.publish();
  await flush();
  assert.equal(paints, 2);
  await flush();
  assert.equal(paints, 2);
  child.dispose();
  assert.deepEqual(parent.read("item"), []);
  await flush();
  assert.equal(paints, 3);
  parent.dispose();
});

test("original merged-name keys overwrite across independent Forms and destroy never revives an older source", async () => {
  const original = originalNotifier(),
    name = ["user", "email"],
    sourceA = root(),
    sourceB = root(),
    events = {},
    parent = registerParentStatus(events, root(), {
      read: () => [],
      targets: () => ["item"],
      repaint: () => {},
    });
  let refA = contribution(sourceA, "item", "", ["A"]),
    refB = contribution(sourceB, "item", "", ["B"]);
  refA.meta = { name, touched: false, validating: false, validated: false };
  refB.meta = { name, touched: false, validating: false, validated: false };
  let changesA = 0;
  const notifyA = originalField(
      () => refA,
      (meta) => {
        changesA++;
        original.notify(meta, name);
      },
    ),
    notifyB = originalField(
      () => refB,
      (meta) => original.notify(meta, name),
    );
  notifyA();
  const key = Object.keys(original.current)[0];
  assert.equal(key, "user__SPLIT__user__SPLIT__email");
  const list = originalNotifier();
  list.notify({ name: ["users", 0, "email"], errors: [], warnings: [] }, [4, "email"]);
  assert.equal(Object.keys(list.current)[0], "users__SPLIT__0__SPLIT__4__SPLIT__email");
  refA.key = key;
  refB.key = key;
  const a = registerParentStatus(events, root(), {
    read: () => [refA],
    targets: () => [],
    repaint: () => {},
  });
  const b = registerParentStatus(events, root(), {
    read: () => [refB],
    targets: () => [],
    repaint: () => {},
  });
  notifyB();
  assert.deepEqual(
    parent.read("item").map((ref) => ref.errors),
    Object.values(original.current).map((meta) => meta.errors),
  );
  assert.equal(parent.read("item")[0], refB);
  const unchangedErrors = refA.errors;
  for (const change of [{ validating: true }, { touched: true }]) {
    refA.meta = { ...refA.meta, ...change };
    a.publish();
    notifyA();
    assert.equal(parent.read("item")[0], refA);
    assert.equal(parent.read("item")[0].errors, unchangedErrors);
    assert.deepEqual(
      parent.read("item").map((ref) => ref.errors),
      Object.values(original.current).map((meta) => meta.errors),
    );
  }
  assert.equal(changesA, 3);
  refB.meta = { ...refB.meta, validated: true };
  b.publish();
  notifyB();
  assert.equal(parent.read("item")[0], refB);
  b.dispose();
  notifyB(true);
  a.publish();
  notifyA();
  assert.equal(changesA, 3);
  assert.deepEqual(parent.read("item"), Object.values(original.current));
  refA = { ...refA, errors: ["A changed"] };
  a.publish();
  notifyA();
  assert.deepEqual(
    parent.read("item").map((ref) => ref.errors),
    Object.values(original.current).map((meta) => meta.errors),
  );
  a.dispose();
  parent.dispose();
  await flush();
});

test("queued paints honor registration lifetime, Events identity and changed target ownership", async () => {
  const events = {},
    otherEvents = {},
    parentRoot = root(),
    field = root();
  let oldPaints = 0,
    freshPaints = 0,
    secondPaints = 0,
    otherPaints = 0,
    refs = [contribution(field, "first", "key", ["error"])];
  const old = registerParentStatus(events, parentRoot, {
    read: () => [],
    targets: () => ["first"],
    repaint: () => oldPaints++,
  });
  const child = registerParentStatus(events, root(), {
    read: () => refs,
    targets: () => [],
    repaint: () => {},
  });
  old.dispose();
  const fresh = registerParentStatus(events, parentRoot, {
      read: () => [],
      targets: () => ["first"],
      repaint: () => freshPaints++,
    }),
    second = registerParentStatus(events, root(), {
      read: () => [],
      targets: () => ["second"],
      repaint: () => secondPaints++,
    }),
    other = registerParentStatus(otherEvents, root(), {
      read: () => [],
      targets: () => ["first"],
      repaint: () => otherPaints++,
    });
  await flush();
  assert.equal(oldPaints, 0);
  assert.equal(freshPaints, 1);
  assert.equal(otherPaints, 0);
  refs = [contribution(field, "second", "key", ["error"])];
  child.publish();
  await flush();
  assert.equal(freshPaints, 2);
  assert.equal(secondPaints, 1);
  assert.equal(otherPaints, 0);
  assert.deepEqual(fresh.read("first"), []);
  assert.equal(second.read("second")[0], refs[0]);
  assert.throws(() => fresh.read("second"), /not owned/);
  child.dispose();
  second.dispose();
  fresh.dispose();
  other.dispose();
  await flush();
  assert.equal(secondPaints, 1);
  assert.equal(freshPaints, 2);
});
