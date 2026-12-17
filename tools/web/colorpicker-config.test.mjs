import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

const built = await build({
  entryPoints: [
    new URL("../../internal/browser/shared/configuration.ts", import.meta.url).pathname,
  ],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { configuration, resolveConfiguration } = await import(
  `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString("base64")}`
);
const semantic = { class: "", style: {}, classNames: {}, styles: [] };

test("ColorPicker Provider validates canonical parts and legacy styles and replaces parent arrow and styles together", () => {
  const parts = ["root", "body", "content", "description", "popup.root", "popup.container"],
    defaults = {
      arrow: false,
      pointAtCenter: true,
      semantic: {
        ...semantic,
        classNames: Object.fromEntries(parts.map((part) => [part, `custom-${part}`])),
        styles: [...parts, "popupOverlayInner"].map((part) => ({
          part,
          properties: { opacity: "0.7" },
        })),
      },
    };
  assert.doesNotThrow(() => configuration({ colorPicker: defaults }));
  const parent = resolveConfiguration({ colorPicker: defaults });
  assert.equal(resolveConfiguration({}, parent).colorPicker, defaults);
  const local = { semantic };
  assert.equal(resolveConfiguration({ colorPicker: local }, parent).colorPicker, local);
  assert.equal(Object.hasOwn(local, "arrow"), false);
  assert.throws(() =>
    configuration({
      colorPicker: {
        semantic: { ...semantic, classNames: { popupOverlayInner: "wrong" } },
      },
    }),
  );
});
