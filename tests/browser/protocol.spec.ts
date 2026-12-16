import { readFile } from "node:fs/promises";
import path from "node:path";
import { definitions } from "../../internal/browser/generated/protocol";
import { validate } from "../../internal/browser/shared/schema";
import { expect, test } from "../../tools/web/testing";

test("TypeScript decoder agrees with the shared Go protocol fixtures", async () => {
  const file = path.resolve(__dirname, "../../internal/protocol/testdata/validation.json");
  const cases: { name: string; type: string; value: unknown; valid: boolean }[] = JSON.parse(
    await readFile(file, "utf8"),
  );
  for (const fixture of cases) {
    let valid = true;
    try {
      validate(definitions.types, fixture.type, fixture.value);
    } catch {
      valid = false;
    }
    expect(valid, fixture.name).toBe(fixture.valid);
  }
});
