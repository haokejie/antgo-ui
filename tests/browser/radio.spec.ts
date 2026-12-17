import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type Health = { errors: string[]; pageErrors: string[] };
type NativePart = {
  target: string;
  tag: string;
  classTokens: string[];
  attributes: Record<string, string | null>;
  computed: Record<string, string>;
  after: Record<string, string>;
};
type NativeCase = {
  id: string;
  theme: string;
  input: { kind: string; generatedName?: boolean };
  parts: NativePart[];
  inputState: {
    checked: boolean;
    defaultChecked: boolean;
    disabled: boolean;
    value: string;
    name: string;
  }[];
  text: string;
  groupClassTokens: string[] | null;
};
type NativeState = {
  id: string;
  theme: string;
  auditID: string;
  index: number;
  state: "hover" | "active" | "focus";
  parts: { target: string; computed: Record<string, string>; after: Record<string, string> }[];
  checked: boolean;
  focusVisible: boolean;
};
const wrapper = (page: Page, id: string) => page.locator(`#${id}-root`);
const holder = (page: Page, id: string) => page.locator(`#${id}-holder`);
function watch(page: Page): Health {
  const log: Health = { errors: [], pageErrors: [] };
  page.on("pageerror", (error) => log.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") log.errors.push(message.text());
  });
  return log;
}
async function navigate(page: Page, suffix = "") {
  const response = await page.goto(`/components/radio?csp=strict&fixtures=1${suffix}`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["content-security-policy"]).toContain("style-src-attr 'none'");
  await expect(page.locator("html")).toHaveAttribute("data-antgo-ready", "true");
}
async function open(page: Page) {
  const log = watch(page);
  await navigate(page);
  return log;
}
function healthy(log: Health) {
  expect(log.errors).toEqual([]);
  expect(log.pageErrors).toEqual([]);
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  await page.evaluate(
    async ({ id, action }) => {
      const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const root = document.getElementById(id);
      if (!entry || !root) throw Error("missing Radio public runtime root");
      const module = await import(entry.src);
      await module[action](root);
    },
    { id, action },
  );
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((node) => ({ id: node.id, text: node.textContent })));
}
async function revision(page: Page) {
  return Number(await page.locator("#radio-region-target").getAttribute("data-antgo-revision"));
}
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/radio-region");
  await page.locator("#radio-region-editor").fill(mode);
  return response;
}
async function update(page: Page, mode: string) {
  const before = await revision(page);
  expect((await replace(page, mode)).status()).toBe(200);
  await expect(page.locator("#radio-region-target")).toHaveAttribute(
    "data-antgo-revision",
    String(before + 1),
  );
}
async function fixture() {
  return JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/radio.json"), "utf8"),
  ) as {
    cases: NativeCase[];
    stateEvidence: { cases: NativeState[] };
  };
}
// The native CSS-in-JS component-registration class has no public Go counterpart.
// Every actual prefix/state/caller class and the real CSSVar key remain compared.
const nativeClasses = (tokens: string[]) => tokens.filter((token) => token !== "ant-radio-css-var");

test("SSR retains label, native holder/input, raw wrapper checked state and Group role", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/components/radio?csp=strict&fixtures=1");
  await expect(page.getByRole("heading", { name: "Radio 单选框", exact: true })).toHaveCount(1);
  await expect(wrapper(page, "radio-default")).toHaveJSProperty("tagName", "LABEL");
  await expect(holder(page, "radio-default")).toHaveJSProperty("tagName", "SPAN");
  await expect(page.locator("#radio-default")).toBeChecked();
  await expect(holder(page, "radio-default")).toHaveClass(/ant-radio-checked/);
  await expect(wrapper(page, "radio-default")).not.toHaveClass(/ant-radio-wrapper-checked/);
  await expect(page.locator("#radio-controlled")).not.toBeChecked();
  await expect(page.locator("#radio-disabled")).toBeDisabled();
  await expect(page.locator("#radio-group")).toHaveAttribute("role", "radiogroup");
  await expect(page.locator("#radio-ref-holder")).toHaveJSProperty("tagName", "SPAN");
  await expect(wrapper(page, "radio-ref").locator('[data-antgo-part="radio-label"]')).toHaveText(
    "0",
  );
  await expect(page.locator(".ant-radio-inner")).toHaveCount(0);
  await expect(page.locator("[style]")).toHaveCount(0);
  await context.close();
});

test("uncontrolled state changes the holder/input without inventing a wrapper checked class", async ({
  page,
}) => {
  const log = await open(page);
  const pending = page.waitForResponse("**/actions/radio-single");
  await wrapper(page, "radio-uncontrolled").locator('[data-antgo-part="radio-label"]').click();
  expect((await pending).status()).toBe(200);
  await expect(page.locator("#radio-uncontrolled")).toBeChecked();
  await expect(holder(page, "radio-uncontrolled")).toHaveClass(/ant-radio-checked/);
  await expect(wrapper(page, "radio-uncontrolled")).not.toHaveClass(/ant-radio-wrapper-checked/);
  await expect(page.locator("#radio-single-reply")).toHaveValue("checked=true");
  healthy(log);
});

test("bound and static controlled radios report proposals while preserving the declared owner @smoke", async ({
  page,
}) => {
  const log = await open(page);
  await wrapper(page, "radio-bound").click();
  await expect(page.locator("#radio-bound")).toBeChecked();
  await expect(wrapper(page, "radio-bound")).toHaveClass(/ant-radio-wrapper-checked/);
  const pending = page.waitForResponse("**/actions/radio-single");
  await wrapper(page, "radio-controlled").click();
  expect((await pending).status()).toBe(200);
  await expect(page.locator("#radio-controlled")).not.toBeChecked();
  await expect(holder(page, "radio-controlled")).not.toHaveClass(/ant-radio-checked/);
  await expect(page.locator("#radio-single-reply")).toHaveValue("checked=true");
  healthy(log);
});

test("a canceled real input click still publishes the React-compatible checked proposal", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#radio-uncontrolled").evaluate((input) => {
    input.addEventListener("click", (event) => event.preventDefault(), { once: true });
  });
  const pending = page.waitForResponse("**/actions/radio-single");
  await page.locator("#radio-uncontrolled").click();
  expect((await pending).status()).toBe(200);
  await expect(page.locator("#radio-uncontrolled")).not.toBeChecked();
  await expect(holder(page, "radio-uncontrolled")).toHaveClass(/ant-radio-checked/);
  await expect(page.locator("#radio-single-reply")).toHaveValue("checked=true");
  healthy(log);
});

test("Group changes once per strict value change and member callbacks are published before Group", async ({
  page,
}) => {
  const log = await open(page);
  const requests: string[] = [];
  page.on("request", (request) => {
    const name = new URL(request.url()).pathname;
    if (name === "/actions/radio-group" || name === "/actions/radio-member") requests.push(name);
  });
  await wrapper(page, "radio-options-b").click();
  await expect(page.locator("#radio-member-reply")).toHaveValue("成员：b");
  await expect(page.locator("#radio-group-reply")).toHaveValue("选择：b");
  expect(requests).toEqual(["/actions/radio-member", "/actions/radio-group"]);
  await wrapper(page, "radio-options-b").click();
  expect(requests).toHaveLength(2);
  await wrapper(page, "radio-group-b").click();
  await expect(page.locator("#radio-group-b")).toBeChecked();
  await expect(page.locator("#radio-group-a")).not.toBeChecked();
  expect(requests).toHaveLength(3);
  healthy(log);
});

test("nonempty Options replace children, while empty Options preserve explicit Choice content", async ({
  page,
}) => {
  const log = await open(page);
  await expect(page.locator("#radio-options")).not.toContainText("这段被 Options 遮蔽");
  await expect(page.locator("#radio-empty-options")).toContainText("来自 children");
  await wrapper(page, "radio-child-choice").click();
  await expect(page.locator("#radio-child-choice")).toBeChecked();
  healthy(log);
});

test("number, string and false values stay strictly distinct despite matching HTML value text", async ({
  page,
}) => {
  const log = await open(page);
  for (const id of ["radio-number", "radio-string", "radio-false"]) {
    await wrapper(page, id).click();
    for (const other of ["radio-number", "radio-string", "radio-false"])
      await expect(page.locator(`#${other}`)).toBeChecked({ checked: other === id });
  }
  healthy(log);
});

test("child disabled false overrides Group, option false does not, and empty Provider replaces semantics", async ({
  page,
}) => {
  const log = await open(page);
  await expect(page.locator("#radio-child-enabled")).toBeEnabled();
  await expect(page.locator("#radio-child-disabled")).toBeDisabled();
  await expect(page.locator("#radio-option-disabled")).toBeDisabled();
  await expect(wrapper(page, "radio-child-enabled")).toHaveClass(/radio-provider-class/);
  await expect(wrapper(page, "radio-child-enabled")).toHaveClass(/radio-provider-off/);
  await wrapper(page, "radio-child-enabled").click();
  await expect(page.locator("#radio-child-enabled")).toBeChecked();
  await expect(wrapper(page, "radio-child-enabled")).toHaveClass(/radio-provider-on/);
  await expect(wrapper(page, "radio-provider-reset")).not.toHaveClass(/radio-provider-class/);
  await expect(page.locator("#radio-provider-group")).not.toHaveClass(/radio-provider-class/);
  healthy(log);
});

test("Group sizes, solid/block, orientation and Radio.Button context retain native layout", async ({
  page,
}) => {
  const log = await open(page);
  for (const [size, height, line] of [
    ["small", "24px", "22px"],
    ["medium", "32px", "30px"],
    ["large", "40px", "38px"],
  ]) {
    await expect(wrapper(page, `radio-size-${size}-a`)).toHaveCSS("height", height as string);
    await expect(wrapper(page, `radio-size-${size}-a`)).toHaveCSS("line-height", line as string);
  }
  await expect(page.locator("#radio-solid")).toHaveClass(/ant-radio-group-block/);
  await expect(wrapper(page, "radio-solid-b")).toHaveCSS("background-color", "rgb(22, 119, 255)");
  await expect(page.locator("#radio-vertical")).toHaveCSS("flex-direction", "column");
  await expect(page.locator("#radio-orientation")).not.toHaveClass(/ant-radio-group-vertical/);
  await expect(wrapper(page, "radio-context-button")).toHaveClass(/ant-radio-button-wrapper/);
  healthy(log);
});

test("native keyboard navigation skips disabled members, Space selects and Enter does not change", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#radio-group-a").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#radio-group-b")).toBeFocused();
  await expect(page.locator("#radio-group-b")).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#radio-group-a")).toBeFocused();
  await expect(page.locator("#radio-group-a")).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.locator("#radio-group-a")).toBeChecked();
  await page.locator("#radio-uncontrolled").focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#radio-uncontrolled")).toBeChecked();
  healthy(log);
});

test("public Ref focus and blur target the actual input and retain its separate native holder", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#radio-ref-focus").click();
  await expect(page.locator("#radio-ref")).toBeFocused();
  await expect(page.locator("#radio-ref-holder")).not.toBeFocused();
  await page.locator("#radio-ref-blur").click();
  await expect(page.locator("#radio-ref")).not.toBeFocused();
  healthy(log);
});

test("ordinary form.reset resets only native inputs and same-name owners restore existing component state", async ({
  page,
}) => {
  const log = await open(page);
  await wrapper(page, "radio-native-b").click();
  await expect(page.locator("#radio-native-b")).toBeChecked();
  await page.locator("#radio-native-reset").click();
  await expect(page.locator("#radio-native-a")).toBeChecked();
  await expect(page.locator("#radio-native-b")).not.toBeChecked();
  await expect(holder(page, "radio-native-b")).toHaveClass(/ant-radio-checked/);
  await expect(wrapper(page, "radio-native-b")).toHaveClass(/ant-radio-wrapper-checked/);
  await wrapper(page, "radio-native-peer").click();
  // React restores the preexisting group state after the peer's selection intent.
  await expect(page.locator("#radio-native-b")).toBeChecked();
  await expect(page.locator("#radio-native-peer")).not.toBeChecked();
  await expect(holder(page, "radio-native-peer")).toHaveClass(/ant-radio-checked/);
  healthy(log);
});

test("same-name cousin restoration and native reset retain checked trackers without extra synthetic callbacks", async ({
  page,
}) => {
  const log = await open(page);
  const calls: string[] = [];
  page.on("request", (request) => {
    const route = new URL(request.url()).pathname;
    if (route === "/actions/radio-single" || route === "/actions/radio-group") calls.push(route);
  });
  for (const method of ["label", "input"]) {
    if (method === "input") await navigate(page);
    calls.length = 0;
    await expect(page.locator("#radio-tracker-a")).toBeChecked();
    await expect(page.locator("#radio-tracker-b")).not.toBeChecked();
    for (let click = 1; click <= 2; click++) {
      const response = page.waitForResponse("**/actions/radio-single");
      if (method === "label") await wrapper(page, "radio-tracker-b").click();
      else await page.locator("#radio-tracker-b").click();
      expect((await response).status(), `${method} B click ${click}`).toBe(200);
      expect(calls, `${method} B click ${click}`).toEqual(
        Array(click).fill("/actions/radio-single"),
      );
      await expect(page.locator("#radio-tracker-a")).toBeChecked();
      await expect(page.locator("#radio-tracker-b")).not.toBeChecked();
      for (const id of ["radio-tracker-a", "radio-tracker-b"]) {
        await expect(holder(page, id)).toHaveClass(/ant-radio-checked/);
        await expect(wrapper(page, id)).not.toHaveClass(/ant-radio-wrapper-checked/);
      }
    }
    if (method === "label") await wrapper(page, "radio-tracker-a").click();
    else await page.locator("#radio-tracker-a").click();
    expect(calls, `${method} A reselect`).toEqual([
      "/actions/radio-single",
      "/actions/radio-single",
    ]);
  }
  const selected = page.waitForResponse("**/actions/radio-group");
  await wrapper(page, "radio-native-b").click();
  expect((await selected).status()).toBe(200);
  await page.locator("#radio-native-reset").click();
  await expect(page.locator("#radio-native-a")).toBeChecked();
  await expect(page.locator("#radio-native-b")).not.toBeChecked();
  await expect(holder(page, "radio-native-b")).toHaveClass(/ant-radio-checked/);
  await page.locator("#radio-native-b").evaluate((input) => {
    input.addEventListener("change", () => input.setAttribute("data-test-native-change", "true"), {
      once: true,
    });
  });
  await wrapper(page, "radio-native-b").click();
  await expect(page.locator("#radio-native-b")).toHaveAttribute("data-test-native-change", "true");
  await expect(page.locator("#radio-native-b")).toBeChecked();
  expect(calls).toEqual(["/actions/radio-single", "/actions/radio-single", "/actions/radio-group"]);
  healthy(log);
});

test("duplicate value DOM changes do not emit member/group change while canceled click still emits its proposal", async ({
  page,
}) => {
  const log = await open(page);
  const calls: string[] = [];
  page.on("request", (request) => {
    const route = new URL(request.url()).pathname;
    if (["/actions/radio-single", "/actions/radio-group", "/actions/radio-member"].includes(route))
      calls.push(route);
  });
  await expect(page.locator("#radio-duplicate-a")).not.toBeChecked();
  await expect(page.locator("#radio-duplicate-b")).toBeChecked();
  for (const id of ["radio-duplicate-a", "radio-duplicate-b"]) {
    await expect(wrapper(page, id)).toHaveClass(/ant-radio-wrapper-checked/);
    await expect(holder(page, id)).toHaveClass(/ant-radio-checked/);
  }
  await page.locator("#radio-duplicate-a").evaluate((input) => {
    input.addEventListener("change", () => input.setAttribute("data-test-native-change", "true"), {
      once: true,
    });
  });
  await wrapper(page, "radio-duplicate-a").click();
  await expect(page.locator("#radio-duplicate-a")).toHaveAttribute(
    "data-test-native-change",
    "true",
  );
  await expect(page.locator("#radio-duplicate-a")).toBeChecked();
  await expect(page.locator("#radio-duplicate-b")).not.toBeChecked();
  expect(calls).toEqual([]);
  for (const id of ["radio-duplicate-a", "radio-duplicate-b"])
    await expect(wrapper(page, id)).toHaveClass(/ant-radio-wrapper-checked/);
  await page.locator("#radio-cancel").evaluate((input) => {
    const proof: { click: Event | null; native: string[] } = { click: null, native: [] };
    (globalThis as unknown as { radioCancelProof: typeof proof }).radioCancelProof = proof;
    input.addEventListener("click", (event) => {
      proof.click = event;
    });
    for (const name of ["input", "change"])
      input.addEventListener(name, () => proof.native.push(name));
  });
  const canceled = page.waitForResponse("**/actions/radio-single");
  await page.locator("#radio-cancel").click();
  expect((await canceled).status()).toBe(200);
  await expect(page.locator("#radio-cancel-reply")).toHaveValue("已取消默认行为");
  await expect(page.locator("#radio-cancel")).not.toBeChecked();
  await expect(holder(page, "radio-cancel")).toHaveClass(/ant-radio-checked/);
  await expect(wrapper(page, "radio-cancel")).not.toHaveClass(/ant-radio-wrapper-checked/);
  expect(
    await page.evaluate(() => {
      const proof = (
        globalThis as unknown as { radioCancelProof: { click: Event | null; native: string[] } }
      ).radioCancelProof;
      return { prevented: proof.click?.defaultPrevented, native: proof.native };
    }),
  ).toEqual({ prevented: true, native: [] });
  expect(calls).toEqual(["/actions/radio-single"]);
  healthy(log);
});

test("same-key Region changing Group codec discards the incompatible selection but preserves independent drafts", async ({
  page,
}) => {
  const log = await open(page);
  await wrapper(page, "radio-region-b").click();
  await page.locator("#radio-region-draft").fill("类型变化保留草稿");
  const stringKey = await page.locator("#radio-region-group").getAttribute("data-antgo-state-key");
  await update(page, "type-number");
  await expect(page.locator("#radio-region-a")).toHaveValue("1");
  await expect(page.locator("#radio-region-b")).toHaveValue("2");
  await expect(page.locator("#radio-region-a")).toBeChecked();
  await expect(page.locator("#radio-region-b")).not.toBeChecked();
  await expect(page.locator("#radio-region-group")).not.toHaveAttribute(
    "data-antgo-state-key",
    stringKey as string,
  );
  await expect(page.locator("#radio-region-draft")).toHaveValue("类型变化保留草稿");
  await wrapper(page, "radio-region-b").click();
  await expect(page.locator("#radio-region-b")).toBeChecked();
  await update(page, "same");
  await expect(page.locator("#radio-region-a")).toHaveValue("a");
  await expect(page.locator("#radio-region-a")).toBeChecked();
  await expect(page.locator("#radio-region-b")).not.toBeChecked();
  await expect(page.locator("#radio-region-group")).toHaveAttribute(
    "data-antgo-state-key",
    stringKey as string,
  );
  await expect(page.locator("#radio-region-draft")).toHaveValue("类型变化保留草稿");
  healthy(log);
});

test("Form owns nullable string/bool and single bool fields with one reset and validation store", async ({
  page,
}) => {
  const log = await open(page);
  await expect(page.locator("#radio-form input[type=radio]:checked")).toHaveCount(0);
  await page.locator("#radio-form-submit").click();
  await expect(page.getByText("请选择一项", { exact: true })).toBeVisible();
  await wrapper(page, "radio-form-choice-b").click();
  await wrapper(page, "radio-form-false").click();
  await wrapper(page, "radio-form-agree").click();
  await expect(page.locator("#radio-form-choice-b")).toBeChecked();
  await expect(page.locator("#radio-form-false")).toBeChecked();
  await expect(page.locator("#radio-form-agree")).toBeChecked();
  await expect(page.getByText("请选择一项", { exact: true })).not.toBeVisible();
  await page.locator("#radio-form-reset").click();
  await expect(page.locator("#radio-form input[type=radio]:checked")).toHaveCount(0);
  healthy(log);
});

test("Region same/reorder retains selected identity and draft, reset remounts focused defaults", async ({
  page,
}) => {
  const log = await open(page);
  await wrapper(page, "radio-region-b").click();
  await wrapper(page, "radio-region-single").click();
  await page.locator("#radio-region-draft").fill("保留草稿");
  await update(page, "same");
  await expect(page.locator("#radio-region-b")).toBeChecked();
  await expect(page.locator("#radio-region-single")).toBeChecked();
  await expect(page.locator("#radio-region-draft")).toHaveValue("保留草稿");
  await update(page, "reorder");
  await expect(page.locator("#radio-region-group input").first()).toHaveAttribute(
    "id",
    "radio-region-b",
  );
  await expect(page.locator("#radio-region-b")).toBeChecked();
  await update(page, "reset");
  await expect(page.locator("#radio-region-a")).toBeChecked();
  await expect(page.locator("#radio-region-single")).not.toBeChecked();
  await expect(page.locator("#radio-region-draft")).toHaveValue("区域草稿");
  await expect(page.locator("#radio-region-a")).toBeFocused();
  await update(page, "empty");
  await expect(page.locator("#radio-region-group")).toHaveCount(0);
  await update(page, "same");
  await wrapper(page, "radio-region-b").click();
  await expect(page.locator("#radio-region-b")).toBeChecked();
  healthy(log);
});

for (const mode of ["bad", "late"])
  test(`server ${mode} Region failure keeps old radios, model, draft, focus and style order`, async ({
    page,
  }) => {
    const log = await open(page);
    const target = wrapper(page, "radio-region-b");
    const wave = await target.evaluateHandle((node) => {
      let started = false;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          for (const added of record.addedNodes) {
            if (
              added instanceof Element &&
              (added.matches("[data-antgo-wave]") || added.querySelector("[data-antgo-wave]"))
            ) {
              started = true;
            }
          }
        }
      });
      observer.observe(node, { childList: true, subtree: true });
      return { started: () => started, disconnect: () => observer.disconnect() };
    });
    try {
      await target.click();
      await expect.poll(() => wave.evaluate((state) => state.started())).toBe(true);
      await expect(target.locator("[data-antgo-wave]")).toHaveCount(0);
    } finally {
      await wave.evaluate((state) => state.disconnect());
      await wave.dispose();
    }
    await page.locator("#radio-region-draft").fill("失败保留");
    const old = await page.locator("#radio-region-group").elementHandle();
    const before = await revision(page);
    const css = await styles(page);
    expect((await replace(page, mode)).status()).toBe(500);
    await expect.poll(() => log.errors.length).toBeGreaterThan(0);
    expect(
      await old?.evaluate((node) => node === document.getElementById("radio-region-group")),
    ).toBe(true);
    expect(await revision(page)).toBe(before);
    await expect(page.locator("#radio-region-b")).toBeChecked();
    await expect(page.locator("#radio-region-draft")).toHaveValue("失败保留");
    await expect(page.locator("#radio-region-editor")).toBeFocused();
    expect(await styles(page)).toEqual(css);
    expect(log.pageErrors).toEqual([]);
  });

test("real theme actions retain selection and nodes while updating compact and unitless Radio tokens", async ({
  page,
}) => {
  const log = await open(page);
  const root = await page.locator("#radio-theme-group").elementHandle();
  await wrapper(page, "radio-theme-b").click();
  await page.locator("#radio-theme-dark").click();
  await expect(page.locator("#radio-theme-panel")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await page.locator("#radio-theme-compact").click();
  await expect(wrapper(page, "radio-theme-button-a")).toHaveCSS("height", "28px");
  await page.locator("#radio-theme-token").click();
  await expect(holder(page, "radio-theme-a")).toHaveCSS("width", "20px");
  await expect(holder(page, "radio-theme-a")).toHaveCSS("--ant-radio-radio-size", "20");
  await expect
    .poll(() =>
      holder(page, "radio-theme-b").evaluate((node) => getComputedStyle(node, "::after").width),
    )
    .toBe("10px");
  await expect(page.locator("#radio-theme-b")).toBeChecked();
  expect(
    await root?.evaluate((node) => node === document.getElementById("radio-theme-group")),
  ).toBe(true);
  await page.locator("#radio-theme-default").click();
  await expect(holder(page, "radio-theme-a")).toHaveCSS("width", "16px");
  healthy(log);
});

test("theme after-original style failure rolls back metadata/CSS and the same action can retry", async ({
  page,
}) => {
  const log = await open(page);
  const css = await styles(page);
  await page.evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
    if (!descriptor?.set) throw Error("missing native stylesheet setter");
    const setter = descriptor.set;
    Object.defineProperty(Node.prototype, "textContent", {
      ...descriptor,
      set(value: string | null) {
        setter.call(this, value);
        if (this instanceof HTMLStyleElement && this.id === "antgo-theme-style-radio-theme-scope") {
          Object.defineProperty(Node.prototype, "textContent", descriptor);
          throw Error("radio theme after-original fault");
        }
      },
    });
  });
  const wave = page.locator("#radio-theme-token [data-antgo-wave]");
  const waveStarted = wave.waitFor({ state: "attached" });
  await page.locator("#radio-theme-token").click();
  await waveStarted;
  await expect
    .poll(() => log.errors.some((s) => s.includes("radio theme after-original fault")))
    .toBe(true);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  expect(await styles(page)).toEqual(css);
  await expect(holder(page, "radio-theme-a")).toHaveCSS("width", "16px");
  await page.locator("#radio-theme-token").click();
  await expect(holder(page, "radio-theme-a")).toHaveCSS("width", "20px");
  expect(log.errors.every((s) => s.includes("radio theme after-original fault"))).toBe(true);
  expect(log.pageErrors).toEqual([]);
});

test("invalid owned input admission changes no style and valid remount restores one callback", async ({
  page,
}) => {
  const log = await open(page);
  const result = await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const root = document.getElementById("radio-uncontrolled-root");
    if (!entry || !root) throw Error("missing Radio admission root");
    const module = await import(entry.src);
    await module.destroy(root);
    const before = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    root.dataset.antgoSemanticOwner = "wrong";
    let message = "";
    try {
      await module.mount(root);
    } catch (error) {
      message = String(error);
    }
    const after = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    root.dataset.antgoSemanticOwner = root.id;
    await module.mount(root);
    await module.mount(root);
    return { message, before, after };
  });
  expect(result.message).toContain("radio: invalid native radio structure");
  expect(result.after).toEqual(result.before);
  let calls = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/radio-single") calls++;
  });
  const pending = page.waitForResponse("**/actions/radio-single");
  await wrapper(page, "radio-uncontrolled").click();
  expect((await pending).status()).toBe(200);
  expect(calls).toBe(1);
  healthy(log);
});

for (const [prefix, ant] of [
  ["r$&", "a$&"],
  ["__ICON__", "__PREFIX__"],
  ["r$`", "a$'"],
])
  test(`literal Radio prefix ${prefix} and root prefix ${ant} boot and release their shared style`, async ({
    page,
  }) => {
    const log = watch(page);
    await navigate(
      page,
      `&prefix=${encodeURIComponent(prefix as string)}&ant-prefix=${encodeURIComponent(ant as string)}`,
    );
    await expect(wrapper(page, "radio-prefix")).toHaveAttribute(
      "data-antgo-prefix",
      prefix as string,
    );
    expect(
      await wrapper(page, "radio-prefix").evaluate(
        (node, prefix) => node.classList.contains(`${prefix}-wrapper`),
        prefix as string,
      ),
    ).toBe(true);
    await wrapper(page, "radio-prefix").click();
    await expect(page.locator("#radio-prefix")).toBeChecked();
    await runtime(page, "radio-prefix-demo", "destroy");
    await runtime(page, "radio-prefix-demo", "mount");
    await runtime(page, "radio-prefix-demo", "mount");
    await expect(holder(page, "radio-prefix")).toHaveCSS("width", "16px");
    await expect(page.locator("[style]")).toHaveCount(0);
    healthy(log);
  });

test("real 390px touch selects, focuses and switches compact without inline style or page overflow", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const log = await open(page);
  await wrapper(page, "radio-group-b").tap();
  await expect(page.locator("#radio-group-b")).toBeChecked();
  await expect(page.locator("#radio-group-reply")).toHaveValue("选择：b");
  await page.locator("#radio-theme-compact").tap();
  await expect(wrapper(page, "radio-theme-button-a")).toHaveCSS("height", "28px");
  expect(
    await page.evaluate(() => ({
      viewport: innerWidth,
      page: document.documentElement.scrollWidth,
    })),
  ).toEqual({ viewport: 390, page: 390 });
  await expect(page.locator("[style]")).toHaveCount(0);
  healthy(log);
  await context.close();
});

for (const theme of ["default", "dark", "compact"])
  test(`all71 pinned native ${theme} Radio inputs compare every selected computed/DOM field`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const log = watch(page);
    const cases = (await fixture()).cases.filter((row) => row.theme === theme);
    expect(cases).toHaveLength(71);
    await page.setViewportSize({ width: 1000, height: 800 });
    for (const row of cases) {
      await navigate(page, `&audit=${encodeURIComponent(row.id)}`);
      await page.mouse.move(0, 0);
      const actual = await page.locator("#radio-audit-root").evaluate((audit, row) => {
        const root = audit.firstElementChild;
        if (!root) throw Error("missing Radio audit native root");
        const group = root.matches('[data-antgo-radio-kind="group"]')
          ? root
          : root.querySelector('[data-antgo-radio-kind="group"]');
        const labels =
          root instanceof HTMLLabelElement
            ? [root]
            : [...root.querySelectorAll("label[data-antgo-radio-kind=item]")];
        function target(name: string): Element {
          if (name === "group") {
            if (!group) throw Error("missing native Group");
            return group;
          }
          const match = /^item-(\d+)-(.+)$/.exec(name);
          const label = labels[match ? Number(match[1]) : 0];
          if (!label) throw Error(`missing native Radio ${name}`);
          const part = match ? match[2] : name;
          if (part === "root") return label;
          const input = label.querySelector("input");
          if (!input) throw Error(`missing native input ${name}`);
          if (part === "input") return input;
          if (part === "icon") {
            if (!input.parentElement) throw Error("missing holder");
            return input.parentElement;
          }
          const caption = label.querySelector(':scope>[data-antgo-part="radio-label"]');
          if (!caption) throw Error(`missing native caption ${name}`);
          return caption;
        }
        function classes(node: Element) {
          return [...node.classList]
            .filter((c) => !c.startsWith("css-") && c !== "ant-radio-css-var")
            .sort();
        }
        return {
          parts: row.parts.map((expected) => {
            const node = target(expected.target),
              css = getComputedStyle(node);
            return {
              target: expected.target,
              tag: node.tagName.toLowerCase(),
              classTokens: classes(node),
              attributes: Object.fromEntries(
                Object.keys(expected.attributes).map((key) => {
                  const value = node.getAttribute(key);
                  return [
                    key,
                    key === "name" && row.input.generatedName && value ? "__GENERATED__" : value,
                  ];
                }),
              ),
              computed: Object.fromEntries(
                Object.keys(expected.computed).map((key) => [key, css.getPropertyValue(key)]),
              ),
              after: Object.fromEntries(
                Object.keys(expected.after).map((key) => [
                  key,
                  getComputedStyle(node, "::after").getPropertyValue(key),
                ]),
              ),
            };
          }),
          inputState: labels.map((node) => {
            const input = node.querySelector("input");
            if (!input) throw Error("missing input state");
            return {
              checked: input.checked,
              defaultChecked: input.defaultChecked,
              disabled: input.disabled,
              value: input.value,
              name: row.input.generatedName && input.name ? "__GENERATED__" : input.name,
            };
          }),
          text: root.textContent,
          groupClassTokens: group ? classes(group) : null,
        };
      }, row);
      expect(actual, row.id).toEqual({
        parts: row.parts.map((p) => ({ ...p, classTokens: nativeClasses(p.classTokens) })),
        inputState: row.inputState,
        text: row.text,
        groupClassTokens: row.groupClassTokens ? nativeClasses(row.groupClassTokens) : null,
      });
    }
    healthy(log);
  });

for (const theme of ["default", "dark", "compact"])
  test(`all15 pinned native ${theme} hover/active/focus Radio states compare after real transitions`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const log = watch(page);
    const cases = (await fixture()).stateEvidence.cases.filter((row) => row.theme === theme);
    expect(cases).toHaveLength(15);
    for (const row of cases) {
      await navigate(page, `&audit=${encodeURIComponent(row.auditID)}`);
      const audit = page.locator("#radio-audit-root");
      const labels = audit.locator("label[data-antgo-radio-kind=item]");
      const label = labels.nth(row.index);
      const input = label.locator("input");
      await page.mouse.move(0, 0);
      if (row.state === "focus") {
        await page.keyboard.press("Tab");
        await input.focus();
        expect(
          await input.evaluate(
            (node) => node === document.activeElement && node.matches(":focus-visible"),
          ),
        ).toBe(true);
      } else {
        await label.hover();
        if (row.state === "active") await page.mouse.down();
      }
      await label.evaluate(async (node) => {
        const icon = node.querySelector("input")?.parentElement;
        if (!icon) throw Error("missing state holder");
        getComputedStyle(node).color;
        getComputedStyle(icon).backgroundColor;
        const transitions = [...node.getAnimations(), ...icon.getAnimations()].filter(
          (animation) => animation.constructor.name === "CSSTransition",
        );
        await Promise.all(transitions.map((animation) => animation.finished));
      });
      const actual = await label.evaluate((label, row) => {
        const input = label.querySelector("input"),
          icon = input?.parentElement;
        if (!input || !icon) throw Error("missing state parts");
        const targets: Record<string, Element> = { root: label, icon, input };
        return {
          parts: row.parts.map((expected) => {
            const node = targets[expected.target];
            if (!node) throw Error(`invalid state target ${expected.target}`);
            return {
              target: expected.target,
              computed: Object.fromEntries(
                Object.keys(expected.computed).map((key) => [
                  key,
                  getComputedStyle(node).getPropertyValue(key),
                ]),
              ),
              after: Object.fromEntries(
                Object.keys(expected.after).map((key) => [
                  key,
                  getComputedStyle(node, "::after").getPropertyValue(key),
                ]),
              ),
            };
          }),
          checked: input.checked,
          focusVisible: input.matches(":focus-visible"),
        };
      }, row);
      expect(actual, row.id).toEqual({
        parts: row.parts,
        checked: row.checked,
        focusVisible: row.focusVisible,
      });
      if (row.state === "active") await page.mouse.up();
    }
    healthy(log);
  });
