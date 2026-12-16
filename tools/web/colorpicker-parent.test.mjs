import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript-ast";

class Element {
  constructor(component) {
    this.id = `${component}-actual-root`;
    this.dataset = { antgoComponent: component };
  }
}

for (const [component, api, initial, next] of [
  ["segmented", "Segmented", "single", "gradient"],
  ["inputnumber", "InputNumber", 0, 50],
]) {
  const source = await readFile(
    new URL(`../../internal/browser/shared/${component}-parent.ts`, import.meta.url),
    "utf8",
  );
  const load = () => {
    const module = { exports: {} };
    runInNewContext(
      ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
      }).outputText,
      { HTMLElement: Element, module, exports: module.exports },
    );
    return module.exports;
  };

  test(`${api} parent follows the actual source across both mount orders without holding a value`, () => {
    for (const parentFirst of [false, true]) {
      const bridge = load(),
        root = new Element(component),
        views = [],
        changes = [];
      let value = initial;
      const parent = { value: () => value, change: (next) => changes.push(next) };
      const register = () => bridge[`register${api}Parent`](root, parent);
      const observe = () =>
        bridge[`observe${api}Parent`](root, () =>
          views.push(bridge[`read${api}ParentValue`](root)?.value),
        );
      let controller, release;
      if (parentFirst) {
        controller = register();
        release = observe();
      } else {
        release = observe();
        controller = register();
      }
      assert.deepEqual(views, [initial]);
      value = next;
      controller.sync();
      assert.deepEqual(views, [initial, next]);
      bridge[`notify${api}ParentChange`](root, initial);
      assert.deepEqual(changes, [initial]);
      assert.equal(bridge[`read${api}ParentValue`](root).value, next);
      value = undefined;
      controller.sync();
      assert.equal(views.at(-1), undefined);
      assert.throws(register, /duplicate parent/);
      release();
      controller.dispose();
      assert.equal(bridge[`read${api}ParentValue`](root), undefined);
      assert.throws(() => controller.sync(), /disposed parent/);
    }
  });

  test(`${api} failed attachment leaves no parent and rejects invalid controller values`, () => {
    const bridge = load(),
      root = new Element(component);
    let fail = true;
    const release = bridge[`observe${api}Parent`](root, () => {
      if (fail) throw Error("child failed to attach");
    });
    assert.throws(
      () => bridge[`register${api}Parent`](root, { value: () => initial, change() {} }),
      /child failed/,
    );
    assert.equal(bridge[`read${api}ParentValue`](root), undefined);
    fail = false;
    const controller = bridge[`register${api}Parent`](root, {
      value: () => Number.NaN,
      change() {},
    });
    assert.throws(() => bridge[`read${api}ParentValue`](root), /invalid parent value/);
    assert.throws(
      () => bridge[`notify${api}ParentChange`](root, Number.NaN),
      /invalid parent change/,
    );
    assert.throws(
      () =>
        bridge[`register${api}Parent`](new Element("button"), {
          value: () => initial,
          change() {},
        }),
      /actual/,
    );
    controller.dispose();
    release();
  });
}
