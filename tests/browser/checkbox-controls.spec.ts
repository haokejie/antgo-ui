import { expect, test } from "../../tools/web/testing";
import { openComponent } from "./component-interaction";

test("Checkbox Ref uses the real input and focus, blur and keydown callbacks survive a state change", async ({
  page,
}) => {
  const health = await openComponent(
    page,
    "/components/checkbox?fixtures=1&example=checkbox-controls",
  );
  const input = page.locator("#notify-check"),
    wrapper = page.locator("#notify-check-root"),
    log = page.locator("#notify-status");
  const label = wrapper.locator(".notify-text"),
    icon = page.locator("#notify-check-holder");
  await expect(wrapper).toHaveClass(/notify-base notify-personal/);
  await expect(icon).toHaveClass(/notify-icon notify-local/);
  await expect(icon).toHaveCSS("border-radius", "4px");
  await page.locator("#notify-focus").click();
  await expect(input).toBeFocused();
  await expect(log).toHaveValue("获得焦点");
  await input.press("Space");
  await expect(input).toBeChecked();
  await expect(log).toHaveValue("按下键盘");
  await expect(wrapper).toHaveClass(/notify-active/);
  await expect(label).toHaveCSS("color", "rgb(18, 99, 66)");
  await page.locator("#notify-blur").click();
  await expect(input).not.toBeFocused();
  await expect(log).toHaveValue("失去焦点");
  await page.locator("#notify-disable").click();
  await expect(input).toBeDisabled();
  await expect(wrapper).toHaveClass(/notify-locked/);
  await expect(label).toHaveCSS("color", "rgb(119, 119, 119)");
  await page.locator("#notify-disable").click();
  await expect(input).toBeChecked();
  await expect(label).toHaveCSS("color", "rgb(18, 99, 66)");
  await label.click();
  await expect(input).not.toBeChecked();
  await expect(label).not.toHaveClass(/notify-highlight/);
  await health();
});

test("Checkbox.Group members inherit provider styles, remain keyboard accessible and share selection @smoke", async ({
  page,
}) => {
  const health = await openComponent(
    page,
    "/components/checkbox?fixtures=1&example=checkbox-controls",
  );
  const weekly = page.locator("#notify-weekly"),
    monthly = page.locator("#notify-monthly"),
    log = page.locator("#notify-status");
  await expect(page.locator("#notify-weekly-holder")).toHaveCSS("border-radius", "6px");
  await page.locator("#notify-focus-group").click();
  await expect(weekly).toBeFocused();
  await expect(log).toHaveValue("已聚焦每周摘要");
  await weekly.press("Space");
  await expect(log).toHaveValue("摘要按键");
  await expect(weekly).toBeChecked();
  await expect(page.locator("#notify-weekly-root .notify-text")).toHaveCSS("font-weight", "600");
  await monthly.check();
  await expect(weekly).toBeChecked();
  await expect(monthly).toBeChecked();
  await weekly.uncheck();
  await expect(monthly).toBeChecked();
  await health();
});
