import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
assert.equal(require("antd/package.json").version, "6.7.4");
test("App prepareComponentToken has no private token defaults", () => {
  const original = require("antd/lib/app/style").prepareComponentToken;
  assert.deepEqual(original({}), {});
  assert.deepEqual(
    original({ colorText: "custom", fontSize: 18, lineHeight: 1.8, fontFamily: "custom" }),
    {},
  );
});
