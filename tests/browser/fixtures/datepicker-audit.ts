import { expect, type Page } from "../../../tools/web/testing";
import { createComponentAudit } from "./component-audit";
import { waitForTransitions } from "./settled-transitions";

export type DatePickerAuditOptions = {
  nativeFactory: string;
  query?: string;
  httpName?: string;
  artifactName?: string;
};

export function createDatePickerAudit(options: DatePickerAuditOptions) {
  return createComponentAudit({
    nativeFactory: options.nativeFactory,
    query: options.query ?? "datepicker",
    httpName: options.httpName ?? "datepicker",
    artifactName: options.artifactName ?? "datepicker",
    route: "/components/date-picker",
    host: "#datepicker-audit-host",
    root: ".ant-picker.__ID__-root",
    roots: "#datepicker-audit-host .ant-picker",
    popups: ".ant-picker-dropdown",
    auditWindow: "datepickerAudit",
    oracleWindow: "datepickerOracle",
    title: "DatePicker",
  });
}

// Playwright scrolls the document when a cell is still moving into view.
// Wait for both portals to finish positioning before clicking their cells.
export async function waitForPickerPopup(page: Page, oracle: Page, id: string) {
  await Promise.all(
    [page, oracle].map(async (side) => {
      const popup = side.locator(`.ant-picker-dropdown.${id}-owner:visible`);
      await expect(popup).toBeInViewport();
      await expect(popup).not.toHaveClass(/-slide-up-(appear|enter|leave)/);
      await expect(popup).toHaveCSS("transform", "none");
    }),
  );
}

// A retained confirmation panel can keep the Button wave until its motion
// deadline. Capture the complete tree only after it has left both panels.
export async function settlePickerPresentation(page: Page, oracle: Page) {
  await Promise.all(
    [page, oracle].map(async (side) => {
      await side.mouse.move(10, 10);
      await expect(side.locator(".ant-picker-dropdown .ant-wave")).toHaveCount(0);
      await waitForTransitions(side, [
        "#datepicker-audit-host",
        "#timepicker-audit-host",
        ".ant-picker-dropdown",
      ]);
    }),
  );
}
