import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "../../tools/web/testing";

type Health = { errors: string[]; pageErrors: string[] };
type InputState = {
  id: string;
  value: string;
  name: string;
  checked: boolean;
  defaultChecked: boolean;
  disabled: boolean;
  wrapperClass: string[];
  holderClass: string[];
  height: string;
  labelWeight: string;
};
type NativeEvent = { name: string; value: string; checked: boolean; valueOwn: boolean };
type NativeCase = {
  descriptor: { id: string; steps: { click?: number }[] };
  steps: {
    action: string | { click?: number };
    state: { inputs: InputState[]; events: NativeEvent[] };
  }[];
};
type Posted = { path: string; data: { checked: boolean; value: unknown } };
const targets = ["radio-context-target", "radio-context-form-target", "radio-context-free-target"];
const wrapper = (page: Page, id: string) => page.locator(`#${id}-root`);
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
async function fixture() {
  return JSON.parse(
    await readFile(path.resolve(__dirname, "../conformance/radio-context.json"), "utf8"),
  ) as { SSR: { id: string; inputs: { checked: boolean }[] }[]; CSR: NativeCase[] };
}
async function revisions(page: Page) {
  return Promise.all(
    targets.map((id) => page.locator(`#${id}`).getAttribute("data-antgo-revision")),
  );
}
async function replace(page: Page, mode: string) {
  const response = page.waitForResponse("**/actions/radio-context-region");
  await page.locator("#radio-context-editor").fill(mode);
  return response;
}
async function update(page: Page, mode: string) {
  const before = await revisions(page);
  expect((await replace(page, mode)).status()).toBe(200);
  for (const [i, id] of targets.entries())
    await expect(page.locator(`#${id}`)).toHaveAttribute(
      "data-antgo-revision",
      String(Number(before[i]) + 1),
    );
}
async function styles(page: Page) {
  return page
    .locator("head style")
    .evaluateAll((nodes) => nodes.map((n) => ({ id: n.id, text: n.textContent })));
}
async function runtime(page: Page, id: string, action: "mount" | "destroy") {
  await page.evaluate(
    async ({ id, action }) => {
      const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
      const root = document.getElementById(id);
      if (!script || !root) throw Error("missing public Radio context runtime root");
      const module = await import(script.src);
      await module[action](root);
    },
    { id, action },
  );
}
function calls(page: Page, paths: string[]) {
  const posts: Posted[] = [];
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (paths.includes(pathname)) posts.push({ path: pathname, data: request.postDataJSON().data });
  });
  return posts;
}
function valueTag(raw: unknown): string {
  if (!raw || typeof raw !== "object") throw Error("expected lossless Radio value transport");
  const value = raw as { kind: string; scalar?: unknown; number?: string };
  if (value.kind === "undefined" || value.kind === "null") return value.kind;
  if (value.kind === "number") return `number:${value.number}`;
  return `${value.kind}:${String(value.scalar)}`;
}
async function nativeInputs(page: Page) {
  return page.locator("#group input").evaluateAll((nodes) =>
    nodes.map((node) => {
      const input = node as HTMLInputElement,
        root = input.closest("label"),
        holder = input.parentElement;
      if (!root || !holder || !root.lastElementChild)
        throw Error("missing native Radio context parts");
      const classes = (n: Element) =>
        [...n.classList].filter((c) => !c.startsWith("css-") && c !== "ant-radio-css-var").sort();
      return {
        id: input.id,
        value: input.value,
        name: input.name,
        checked: input.checked,
        defaultChecked: input.defaultChecked,
        disabled: input.disabled,
        wrapperClass: classes(root),
        holderClass: classes(holder),
        height: getComputedStyle(root).height,
        labelWeight: getComputedStyle(root.lastElementChild).fontWeight,
      };
    }),
  );
}
function nativeExpected(inputs: InputState[]) {
  return inputs.map((n) => ({
    ...n,
    wrapperClass: n.wrapperClass.filter((c) => c !== "ant-radio-css-var"),
    holderClass: n.holderClass.filter((c) => c !== "ant-radio-css-var"),
  }));
}

test("eight independent native SSR presence inputs retain undefined fallback, null control and native selection", async ({
  browser,
}) => {
  const data = await fixture();
  expect(data.SSR).toHaveLength(8);
  const context = await browser.newContext({ javaScriptEnabled: false }),
    page = await context.newPage();
  for (const row of data.SSR) {
    const response = await page.goto(
      `/components/radio?context=${encodeURIComponent(row.id)}&csp=strict`,
    );
    expect(response?.status()).toBe(200);
    await expect(page.locator("#group")).toHaveAttribute("role", "radiogroup");
    const csr = data.CSR.find((c) => c.descriptor.id === row.id);
    if (!csr) throw Error(`missing native initial context ${row.id}`);
    expect(await nativeInputs(page), row.id).toEqual(nativeExpected(csr.steps[0].state.inputs));
    expect(
      await page
        .locator("#group input")
        .evaluateAll((nodes) => nodes.map((n) => (n as HTMLInputElement).checked)),
    ).toEqual(row.inputs.map((n) => n.checked));
  }
  await context.close();
});

test("all eight native CSR selection contracts compare real undefined/null proposals and member-before-Group ordering", async ({
  page,
}) => {
  const data = await fixture(),
    log = watch(page);
  for (const row of data.CSR.filter((c) => c.descriptor.id.startsWith("selection-"))) {
    await navigate(page, `&context=${encodeURIComponent(row.descriptor.id)}`);
    const posts = calls(page, ["/actions/radio-context-member", "/actions/radio-context-group"]);
    expect(await nativeInputs(page), `${row.descriptor.id} initial`).toEqual(
      nativeExpected(row.steps[0].state.inputs),
    );
    for (const step of row.steps.slice(1)) {
      if (typeof step.action !== "object" || step.action.click === undefined) continue;
      const wanted = step.state.events;
      const count = posts.length;
      let response: ReturnType<Page["waitForResponse"]> | undefined;
      if (wanted.length > count) response = page.waitForResponse("**/actions/radio-context-group");
      await wrapper(page, `input-${step.action.click}`).click();
      if (response) expect((await response).status()).toBe(200);
      expect(await nativeInputs(page), `${row.descriptor.id} click${step.action.click}`).toEqual(
        nativeExpected(step.state.inputs),
      );
      expect(
        posts.map((p) => ({
          name: p.path.endsWith("-group") ? "group.change" : "member.change",
          value: valueTag(p.data.value),
          checked: p.data.checked,
          valueOwn: Object.hasOwn(p.data, "value"),
        })),
      ).toEqual(
        wanted.map((e) => ({ ...e, name: e.name === "group.change" ? e.name : "member.change" })),
      );
    }
  }
  healthy(log);
});

test("partial child updates keep live Group and sibling identities and read the current owner selection", async ({
  page,
}) => {
  const log = await open(page),
    group = await page.locator("#radio-context-group").elementHandle(),
    sibling = await page.locator("#radio-context-live-b").elementHandle();
  await wrapper(page, "radio-context-live-b").click();
  const request = page.waitForRequest("**/actions/radio-context-region");
  await update(page, "only-c");
  const sent = (await request).postDataJSON().context.layouts;
  expect(sent["radio-context-target"].radio.owner).toBe("radio-context-group");
  expect(sent["radio-context-target"].radio.value).toEqual({ kind: "string", scalar: "b" });
  expect(sent["radio-context-target"].radio.name).toBe("radio-context-name");
  expect(sent["radio-context-free-target"].radio).toBeUndefined();
  await expect(page.locator("#radio-context-c")).not.toBeChecked();
  await expect(page.locator("#radio-context-live-b")).toBeChecked();
  expect(await group?.evaluate((n) => n === document.getElementById("radio-context-group"))).toBe(
    true,
  );
  expect(
    await sibling?.evaluate((n) => n === document.getElementById("radio-context-live-b")),
  ).toBe(true);
  await expect(page.locator("#radio-context-c")).toHaveAttribute("name", "radio-context-name");
  await expect(wrapper(page, "radio-context-c")).toHaveClass(/ant-radio-button-wrapper/);
  await expect(wrapper(page, "radio-context-c")).toHaveCSS("height", "24px");
  await expect(page.locator("#radio-context-free")).toBeChecked();
  healthy(log);
});

test("removing selected C retains the Group value and reattaching it selects C without extra callbacks", async ({
  page,
}) => {
  const log = await open(page),
    posts = calls(page, ["/actions/radio-member", "/actions/radio-group"]);
  const changed = page.waitForResponse("**/actions/radio-group");
  await wrapper(page, "radio-context-c").click();
  expect((await changed).status()).toBe(200);
  expect(posts.map((p) => p.path)).toEqual(["/actions/radio-member", "/actions/radio-group"]);
  await page.locator("#radio-context-draft").fill("partial C draft");
  await update(page, "only-a");
  await expect(page.locator("#radio-context-group input:checked")).toHaveCount(0);
  await update(page, "same");
  await expect(page.locator("#radio-context-c")).toBeChecked();
  await expect(page.locator("#radio-context-draft")).toHaveValue("partial C draft");
  expect(posts).toHaveLength(2);
  await update(page, "reverse");
  await expect(page.locator("#radio-context-target input[type=radio]").first()).toHaveAttribute(
    "id",
    "radio-context-c",
  );
  await expect(page.locator("#radio-context-c")).toBeChecked();
  healthy(log);
});

test("empty Provider inside a partial subtree replaces semantics without losing Group context or sibling defaults", async ({
  page,
}) => {
  const log = await open(page);
  await wrapper(page, "radio-context-c").click();
  await update(page, "provider");
  await expect(wrapper(page, "radio-context-c")).not.toHaveClass(/radio-context-provider/);
  await expect(wrapper(page, "radio-context-live-b")).toHaveClass(/radio-context-provider/);
  await expect(page.locator("#radio-context-c")).toBeChecked();
  await expect(wrapper(page, "radio-context-c")).toHaveCSS("height", "24px");
  await expect(page.locator("#radio-context-c")).toHaveAttribute("name", "radio-context-name");
  await update(page, "same");
  await expect(wrapper(page, "radio-context-c")).toHaveClass(/radio-context-provider/);
  await expect(page.locator("#radio-context-c")).toBeChecked();
  healthy(log);
});

test("Form member fragments read the current single store and Form reset restores its initial owner value", async ({
  page,
}) => {
  const log = await open(page),
    sibling = await page.locator("#radio-context-form-live-b").elementHandle();
  await expect(page.locator("#radio-context-form-a")).toBeChecked();
  await wrapper(page, "radio-context-form-c").click();
  await page.locator("#radio-context-form-draft").fill("Form partial draft");
  const request = page.waitForRequest("**/actions/radio-context-region");
  await update(page, "only-a");
  expect(
    (await request).postDataJSON().context.layouts["radio-context-form-target"].radio.value,
  ).toEqual({ kind: "string", scalar: "c" });
  await expect(page.locator("#radio-context-form-group input:checked")).toHaveCount(0);
  await update(page, "same");
  await expect(page.locator("#radio-context-form-c")).toBeChecked();
  await expect(page.locator("#radio-context-form-draft")).toHaveValue("Form partial draft");
  expect(
    await sibling?.evaluate((n) => n === document.getElementById("radio-context-form-live-b")),
  ).toBe(true);
  await page.locator("#radio-context-form-reset").click();
  await expect(page.locator("#radio-context-form-a")).toBeChecked();
  await expect(page.locator("#radio-context-form-c")).not.toBeChecked();
  healthy(log);
});

test("resetting or emptying only member Regions never resets the parent Group selection", async ({
  page,
}) => {
  const log = await open(page),
    group = await page.locator("#radio-context-group").elementHandle();
  await wrapper(page, "radio-context-c").click();
  await page.locator("#radio-context-draft").fill("reset member draft");
  await update(page, "reset");
  await expect(page.locator("#radio-context-c")).toBeChecked();
  await expect(page.locator("#radio-context-draft")).toHaveValue("成员草稿");
  await update(page, "empty");
  await expect(page.locator("#radio-context-target input[type=radio]")).toHaveCount(0);
  await expect(page.locator("#radio-context-live-b")).not.toBeChecked();
  await update(page, "same");
  await expect(page.locator("#radio-context-c")).toBeChecked();
  expect(await group?.evaluate((n) => n === document.getElementById("radio-context-group"))).toBe(
    true,
  );
  healthy(log);
});

for (const mode of ["bad", "late", "wrong-type"])
  test(`partial ${mode} server failure preserves all three Regions, current choices, drafts and exact styles`, async ({
    page,
  }) => {
    const log = await open(page);
    await wrapper(page, "radio-context-c").click();
    await wrapper(page, "radio-context-form-c").click();
    await page.locator("#radio-context-draft").fill("keep standalone draft");
    await page.locator("#radio-context-form-draft").fill("keep form draft");
    const old = await page.locator("#radio-context-c").elementHandle(),
      before = await revisions(page),
      css = await styles(page);
    expect((await replace(page, mode)).status()).toBe(500);
    await expect.poll(() => log.errors.length).toBeGreaterThan(0);
    expect(await revisions(page)).toEqual(before);
    expect(await old?.evaluate((n) => n === document.getElementById("radio-context-c"))).toBe(true);
    await expect(page.locator("#radio-context-c")).toBeChecked();
    await expect(page.locator("#radio-context-form-c")).toBeChecked();
    await expect(page.locator("#radio-context-draft")).toHaveValue("keep standalone draft");
    await expect(page.locator("#radio-context-form-draft")).toHaveValue("keep form draft");
    await expect(page.locator("#radio-context-editor")).toBeFocused();
    expect(await styles(page)).toEqual(css);
    expect(log.pageErrors).toEqual([]);
  });

test("duplicate b insertion failing after native listener registration restores live peer DOM and tracker metadata", async ({
  page,
}) => {
  const log = await open(page),
    posts = calls(page, ["/actions/radio-member", "/actions/radio-group"]);
  const initial = page.waitForResponse("**/actions/radio-group");
  await wrapper(page, "radio-context-live-b").click();
  expect((await initial).status()).toBe(200);
  await expect(page.locator("#radio-group-reply")).toHaveValue("选择：b");
  expect(posts.map((p) => p.path)).toEqual(["/actions/radio-member", "/actions/radio-group"]);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  await expect(page.locator('head style[id*="-wave-"]')).toHaveCount(0);
  const ids = ["radio-context-group", "radio-context-live-b", "radio-context-a", "radio-context-c"];
  const old = await Promise.all(ids.map((id) => page.locator(`#${id}`).elementHandle()));
  const peer = () =>
    page.locator("#radio-context-live-b").evaluate((input) => {
      if (!(input instanceof HTMLInputElement)) throw Error("missing native peer input");
      return {
        checked: input.checked,
        defaultChecked: input.defaultChecked,
        checkedAttribute: input.getAttribute("checked"),
        trackedDescriptor: !!Object.getOwnPropertyDescriptor(input, "checked")?.get,
      };
    });
  const originalPeer = await peer(),
    before = await revisions(page),
    css = await styles(page);
  expect(originalPeer.checked).toBe(true);
  await page.evaluate(() => {
    const proof = { injected: 0 };
    (globalThis as unknown as { radioDuplicateFault: typeof proof }).radioDuplicateFault = proof;
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      add.apply(this, args);
      if (
        this instanceof HTMLInputElement &&
        this.id === "radio-context-b" &&
        args[0] === "click"
      ) {
        EventTarget.prototype.addEventListener = add;
        proof.injected++;
        throw Error("radio duplicate member listener after-original fault");
      }
    };
  });
  expect((await replace(page, "duplicate")).status()).toBe(200);
  await expect
    .poll(() =>
      log.errors.some((message) =>
        message.includes("radio duplicate member listener after-original fault"),
      ),
    )
    .toBe(true);
  expect(
    await page.evaluate(
      () =>
        (globalThis as unknown as { radioDuplicateFault: { injected: number } }).radioDuplicateFault
          .injected,
    ),
  ).toBe(1);
  expect(await revisions(page)).toEqual(before);
  for (const [index, id] of ids.entries())
    expect(await old[index]?.evaluate((node, id) => node === document.getElementById(id), id)).toBe(
      true,
    );
  expect(await peer()).toEqual(originalPeer);
  expect(await styles(page)).toEqual(css);
  await expect(page.locator("#radio-context-b")).toHaveCount(0);
  await wrapper(page, "radio-context-live-b").click();
  expect(posts.map((p) => p.path)).toEqual(["/actions/radio-member", "/actions/radio-group"]);
  for (const id of ["radio-context-a", "radio-context-live-b"]) {
    const changed = page.waitForResponse("**/actions/radio-group");
    await wrapper(page, id).click();
    expect((await changed).status()).toBe(200);
    await expect(page.locator(`#${id}`)).toBeChecked();
  }
  expect(posts.map((p) => p.path)).toEqual(
    Array(3).fill(["/actions/radio-member", "/actions/radio-group"]).flat(),
  );
  expect(
    log.errors.every((message) =>
      message.includes("radio duplicate member listener after-original fault"),
    ),
  ).toBe(true);
  expect(log.pageErrors).toEqual([]);
});

const inheritedDiagnostics = {
  owner: "radio: member Group ownership mismatch",
  name: "radio: member inherited Group context mismatch",
  optionType: "radio: member inherited Group context mismatch",
};
for (const fault of ["owner", "name", "optionType"] as const)
  test(`a forged member Group ${fault} retains valid shape but rejects before DOM or style changes`, async ({
    page,
  }) => {
    const log = await open(page),
      before = await revisions(page),
      css = await styles(page);
    const original = await page.locator("#radio-context-a").elementHandle();
    await page.route("**/actions/radio-context-region", async (route) => {
      const response = await route.fetch(),
        data = await response.json();
      let altered = 0;
      for (const fragment of data.fragments)
        if (fragment.region === "radio-context-target") {
          fragment.html = fragment.html.replace(
            /data-antgo-props="([^"]*)"/g,
            (whole: string, encoded: string) => {
              const json = encoded
                .replace(/&quot;/g, '"')
                .replace(/&#34;/g, '"')
                .replace(/&amp;/g, "&");
              const props = JSON.parse(json);
              if (!props.group) return whole;
              expect(typeof props.group).toBe("object");
              if (fault === "owner") props.group.owner = "radio-context-form-group";
              else if (fault === "name") props.group.name = "alien";
              else props.group.optionType = "default";
              altered++;
              return `data-antgo-props="${JSON.stringify(props).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`;
            },
          );
        }
      expect(altered).toBeGreaterThan(0);
      await route.fulfill({ response, json: data });
    });
    expect((await replace(page, "same")).status()).toBe(200);
    await expect
      .poll(() => log.errors.some((s) => s.includes(inheritedDiagnostics[fault])))
      .toBe(true);
    expect(await revisions(page)).toEqual(before);
    expect(await styles(page)).toEqual(css);
    expect(await original?.evaluate((n) => n === document.getElementById("radio-context-a"))).toBe(
      true,
    );
    await expect(page.locator("#radio-context-a")).toBeChecked();
    await wrapper(page, "radio-context-live-b").click();
    await expect(page.locator("#radio-context-live-b")).toBeChecked();
    await expect(page.locator("#radio-context-a")).not.toBeChecked();
    expect(log.pageErrors).toEqual([]);
  });

for (const fault of ["missing-group", "foreign-free"])
  test(`client ${fault} capsule rejects before HTTP and can retry after restoring the real boundary`, async ({
    page,
  }) => {
    const log = await open(page),
      before = await revisions(page),
      css = await styles(page);
    let posts = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/actions/radio-context-region") posts++;
    });
    const target = fault === "missing-group" ? "radio-context-target" : "radio-context-free-target";
    const raw = await page.locator(`#${target}`).getAttribute("data-antgo-layout");
    if (!raw) throw Error("missing layout capsule");
    await page.evaluate(
      ({ target, fault }) => {
        const node = document.getElementById(target),
          source = document.getElementById("radio-context-target");
        if (!node || !source) throw Error("missing Region capsule owner");
        const layout = JSON.parse(node.dataset.antgoLayout ?? "");
        if (fault === "missing-group") delete layout.radio;
        else layout.radio = JSON.parse(source.dataset.antgoLayout ?? "").radio;
        node.dataset.antgoLayout = JSON.stringify(layout);
      },
      { target, fault },
    );
    await page.locator("#radio-context-editor").fill("same");
    await expect.poll(() => log.errors.length).toBeGreaterThan(0);
    expect(posts).toBe(0);
    expect(await revisions(page)).toEqual(before);
    expect(await styles(page)).toEqual(css);
    await page.locator(`#${target}`).evaluate((node, raw) => {
      node.dataset.antgoLayout = raw;
    }, raw);
    await update(page, "only-c");
    await expect(page.locator("#radio-context-c")).toHaveAttribute("name", "radio-context-name");
    await expect(page.locator("#radio-context-free")).toBeChecked();
    expect(log.pageErrors).toEqual([]);
  });

test("an orphan member rejects public mount even if its declared Group still exists elsewhere", async ({
  page,
}) => {
  const log = await open(page);
  const result = await page.evaluate(async () => {
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]'),
      member = document.getElementById("radio-context-c-root"),
      outside = document.getElementById("radio-context-free-target");
    if (!entry || !member || !outside || !member.parentNode)
      throw Error("missing orphan probe boundaries");
    const module = await import(entry.src),
      parent = member.parentNode,
      next = member.nextSibling;
    await module.destroy(member);
    const before = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    outside.append(member);
    let error = "";
    try {
      await module.mount(member);
    } catch (e) {
      error = String(e);
    }
    const after = [...document.querySelectorAll("head style")].map((n) => n.outerHTML);
    parent.insertBefore(member, next);
    await module.mount(member);
    return { error, before, after };
  });
  expect(result.error).toContain("Group ownership");
  expect(result.before).toEqual(result.after);
  await wrapper(page, "radio-context-c").click();
  await expect(page.locator("#radio-context-c")).toBeChecked();
  healthy(log);
});

test("a destroyed Group cannot serve stale context readers and a valid public remount registers members once", async ({
  page,
}) => {
  const log = await open(page);
  await runtime(page, "radio-context-group", "destroy");
  const before = await revisions(page);
  let posts = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/actions/radio-context-region") posts++;
  });
  await page.locator("#radio-context-editor").fill("same");
  await expect.poll(() => log.errors.some((s) => s.includes("owner is not mounted"))).toBe(true);
  expect(posts).toBe(0);
  expect(await revisions(page)).toEqual(before);
  await runtime(page, "radio-context-group", "mount");
  await runtime(page, "radio-context-group", "mount");
  await update(page, "only-c");
  await wrapper(page, "radio-context-c").click();
  await expect(page.locator("#radio-context-c")).toBeChecked();
  expect(log.pageErrors).toEqual([]);
});

test("an in-flight member fragment cannot overwrite a newer selection in its still-live parent Group", async ({
  page,
}) => {
  const log = await open(page);
  await wrapper(page, "radio-context-c").click();
  let release: (() => void) | undefined;
  let captured: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => {
    captured = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/actions/radio-context-region", async (route) => {
    const response = await route.fetch();
    captured?.();
    await held;
    await route.fulfill({ response });
  });
  const before = await revisions(page);
  await page.locator("#radio-context-editor").fill("only-c");
  await ready;
  await wrapper(page, "radio-context-live-b").click();
  await expect(page.locator("#radio-context-live-b")).toBeChecked();
  release?.();
  for (const [i, id] of targets.entries())
    await expect(page.locator(`#${id}`)).toHaveAttribute(
      "data-antgo-revision",
      String(Number(before[i]) + 1),
    );
  await expect(page.locator("#radio-context-c")).not.toBeChecked();
  await expect(page.locator("#radio-context-live-b")).toBeChecked();
  healthy(log);
});

test("after-original semantic style insertion failure rolls back member registration and all Region state", async ({
  page,
}) => {
  const log = await open(page);
  await update(page, "empty");
  const before = await revisions(page),
    css = await styles(page),
    parent = await page.locator("#radio-context-group").elementHandle();
  await page.locator("#radio-context-draft").fill("before failing mount");
  await page.evaluate(() => {
    const append = Element.prototype.append;
    Element.prototype.append = function (...nodes: (Node | string)[]) {
      append.apply(this, nodes);
      if (
        this === document.head &&
        nodes.some(
          (n) => n instanceof HTMLStyleElement && n.textContent?.includes("radio-context-c-root"),
        )
      ) {
        Element.prototype.append = append;
        throw Error("radio member style append after-original fault");
      }
    };
  });
  expect((await replace(page, "only-c")).status()).toBe(200);
  await expect
    .poll(() =>
      log.errors.some((s) => s.includes("radio member style append after-original fault")),
    )
    .toBe(true);
  expect(await revisions(page)).toEqual(before);
  expect(await styles(page)).toEqual(css);
  await expect(page.locator("#radio-context-c")).toHaveCount(0);
  await expect(page.locator("#radio-context-draft")).toHaveValue("before failing mount");
  expect(await parent?.evaluate((n) => n === document.getElementById("radio-context-group"))).toBe(
    true,
  );
  await update(page, "only-c");
  const changed = page.waitForResponse("**/actions/radio-group");
  await wrapper(page, "radio-context-c").click();
  expect((await changed).status()).toBe(200);
  await expect(page.locator("#radio-context-c")).toBeChecked();
  expect(
    log.errors.every((s) => s.includes("radio member style append after-original fault")),
  ).toBe(true);
  expect(log.pageErrors).toEqual([]);
});

test("controlled b to a then undefined releases selection without reapplying defaults and retains the keyed draft", async ({
  page,
}) => {
  const log = await open(page);
  await page.locator("#radio-region-draft").fill("controlled release draft");
  const stateKey = await page.locator("#radio-region-group").getAttribute("data-antgo-state-key");
  const transition = async (mode: string) => {
    const revision = Number(
      await page.locator("#radio-region-target").getAttribute("data-antgo-revision"),
    );
    const response = page.waitForResponse("**/actions/radio-region");
    await page.locator("#radio-region-editor").fill(mode);
    expect((await response).status()).toBe(200);
    await expect(page.locator("#radio-region-target")).toHaveAttribute(
      "data-antgo-revision",
      String(revision + 1),
    );
    await expect(page.locator("#radio-region-group")).toHaveAttribute(
      "data-antgo-state-key",
      stateKey as string,
    );
    await expect(page.locator("#radio-region-draft")).toHaveValue("controlled release draft");
  };
  const controlled = () =>
    page
      .locator("#radio-region-group")
      .evaluate((node) => JSON.parse(node.dataset.antgoProps ?? "").controlled);
  await transition("controlled-b");
  await expect(page.locator("#radio-region-b")).toBeChecked();
  await expect(page.locator("#radio-region-a")).not.toBeChecked();
  expect(await controlled()).toBe(true);
  await transition("controlled-a");
  await expect(page.locator("#radio-region-a")).toBeChecked();
  await expect(page.locator("#radio-region-b")).not.toBeChecked();
  expect(await controlled()).toBe(true);
  await transition("same");
  await expect(page.locator("#radio-region-group input:checked")).toHaveCount(0);
  expect(await controlled()).toBe(false);
  await wrapper(page, "radio-region-a").click();
  await expect(page.locator("#radio-region-a")).toBeChecked();
  await transition("same");
  await expect(page.locator("#radio-region-a")).toBeChecked();
  healthy(log);
});

test("390px real touch replaces members then selects the new member in the same parent owner", async ({
  browser,
}) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    }),
    page = await context.newPage(),
    log = await open(page);
  await update(page, "only-c");
  await wrapper(page, "radio-context-c").tap();
  await expect(page.locator("#radio-context-c")).toBeChecked();
  await expect(page.locator("#radio-context-live-b")).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator("[style]")).toHaveCount(0);
  healthy(log);
  await context.close();
});

test("Form reset remounts member fields without cloning an active Radio Wave", async ({ page }) => {
  const log = await open(page),
    oldInput = await page.locator("#radio-context-form-c").elementHandle(),
    wave = wrapper(page, "radio-context-form-c").locator("[data-antgo-wave]");
  const appeared = wave.waitFor({ state: "attached" });
  await wrapper(page, "radio-context-form-c").click();
  await appeared;
  await expect(wave).toHaveCount(1);
  await expect(page.locator("#radio-context-form-c")).toBeChecked();
  await page.locator("#radio-context-form-reset").click();
  await expect(page.locator("#radio-context-form-a")).toBeChecked();
  await expect(page.locator("#radio-context-form-c")).not.toBeChecked();
  expect(
    await oldInput?.evaluate((node) => node === document.getElementById("radio-context-form-c")),
  ).toBe(false);
  await expect(page.locator("[data-antgo-wave]")).toHaveCount(0);
  await expect(page.locator('head style[id*="-wave-"]')).toHaveCount(0);
  healthy(log);
});

test("an initially missing Form value displays the Group default and resets after a selection", async ({
  page,
}) => {
  const log = await open(page);
  const first = page.locator("#radio-empty-a"),
    second = page.locator("#radio-empty-b");
  await expect(first).toBeChecked();
  await wrapper(page, "radio-empty-b").click();
  await expect(second).toBeChecked();
  await expect(first).not.toBeChecked();
  await page.locator("#radio-empty-reset").click();
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  healthy(log);
});
