import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

test("Form applies responsive labels, per-item HTMLFor, tooltip and dynamic validation styles", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/form?formComponent=update");
  const label = page.locator("#contact-name-item-label");
  await expect(label).toHaveAttribute("for", "contact-name");
  await expect(label).toHaveClass(/settings-label contact-label/);
  await expect(label).toHaveCSS("color", "rgb(48, 78, 112)");
  await expect(page.locator("#contact-name-item .ant-form-item-label")).toHaveClass(/ant-col-sm-6/);
  await expect(page.locator("#contact-name-item .ant-form-item-control")).toHaveClass(
    /ant-col-sm-18/,
  );
  await expect(page.locator("#contact-name-item .ant-form-item-label")).toHaveClass(
    /ant-form-item-label-left/,
  );
  await expect(page.locator("#contact-name-item .ant-form-item-label")).toHaveClass(
    /ant-form-item-label-wrap/,
  );
  await label.click({ position: { x: 6, y: 8 } });
  await expect(page.locator("#contact-name")).toBeFocused();
  const check = page.locator("#contact-enabled");
  const checkLabel = page.locator("#contact-check-item-label");
  expect(await checkLabel.getAttribute("for")).toBeNull();
  await expect(checkLabel).toHaveClass(/ant-form-item-no-colon/);
  await expect(checkLabel.locator(".ant-form-item-optional")).toBeVisible();
  const tooltip = checkLabel.locator(".ant-form-item-tooltip");
  await expect(tooltip.locator('svg[data-icon="question-circle"] path')).toHaveCount(2);
  await tooltip.hover();
  await expect(page.getByText("启用后填写邮箱", { exact: true })).toBeVisible();
  await tooltip.click();
  await expect(check).not.toBeChecked();
  await page.locator("#contact-name").fill("");
  await page.locator("#contact-submit").click();
  await expect(page.locator("#contact-name-item .contact-error")).toHaveText("请输入姓名");
  await page.setViewportSize({ width: 390, height: 844 });
  const box = await page.locator("#contact-name-item .ant-form-item-label").boundingBox();
  const field = await page.locator("#contact-name").boundingBox();
  expect(field?.y).toBeGreaterThan(box?.y ?? Infinity);
  await health();
});

test("Form only refreshes matching subtrees and preserves conditional fields across remounts", async ({
  page,
}) => {
  const details: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/queries/contact/details")) details.push(r.url());
  });
  const health = await openComponent(page, "/components/form?formComponent=update");
  const name = page.locator("#contact-name"),
    preview = page.locator("#contact-preview");
  await expect(preview).toHaveText("联系人姓名为周宁");
  await name.fill("新联系人");
  await expect(preview).toHaveText("联系人姓名为新联系人");
  await expect(preview).toHaveAttribute("data-previous", "周宁");
  await expect(name).toBeFocused();
  expect(details).toHaveLength(0);
  const check = page.locator("#contact-enabled");
  const email = page.locator("#contact-email");
  const wrapper = page.locator("#contact-enabled-root");
  await expect(wrapper).toHaveClass(/ant-checkbox-wrapper-in-form-item/);
  await check.check();
  await expect(wrapper).toHaveClass(/ant-checkbox-wrapper-in-form-item/);
  await expect(email).toBeVisible();
  await expect(page.locator("#contact-details .ant-form-item-extra")).toHaveCSS(
    "color",
    "rgb(82, 102, 122)",
  );
  await email.fill("user@example.test");
  await check.uncheck();
  await expect(email).toHaveCount(0);
  await check.check();
  await expect(email).toHaveValue("user@example.test");
  await expect(page.locator("#contact-summary")).toHaveAttribute("data-antgo-revision", "2");
  await page.locator("#contact-reset").click();
  await expect(email).toHaveCount(0);
  await expect(preview).toHaveText("联系人姓名为周宁");
  await expect(name).toHaveValue("周宁");
  await health();
});

test("Form ignores obsolete ShouldUpdate responses during rapid edits", async ({ page }) => {
  const health = await openComponent(page, "/components/form?formComponent=update");
  const name = page.locator("#contact-name");
  let release: () => void = () => {};
  const pending = new Promise<void>((done) => {
    release = done;
  });
  let first = true;
  await page.route("**/queries/contact/summary", async (route) => {
    if (first) {
      first = false;
      const response = await route.fetch();
      await pending;
      await route.fulfill({ response });
    } else await route.continue();
  });
  const sent = page.waitForRequest("**/queries/contact/summary");
  await name.fill("甲");
  await sent;
  await name.fill("乙");
  const preview = page.locator("#contact-preview");
  await expect(preview).toHaveText("联系人姓名为乙");
  release();
  await expect(name).toHaveValue("乙");
  await expect(preview).toHaveText("联系人姓名为乙");
  await health();
});

test("The complete Form page keeps nested section and transparent fields in their own forms", async ({
  page,
}) => {
  const health = await openComponent(page, "/components/form?fixtures=1");
  await expect(page.locator("#form-component-inner-name")).toBeVisible();
  await expect(page.locator("#form-component-section-name")).toBeVisible();
  await expect(page.locator("#contact-settings")).toBeVisible();
  await health();
});
