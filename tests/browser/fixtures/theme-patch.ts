import type { Page } from "../../../tools/web/testing";

export async function styles(page: Page) {
  return page.locator("head style").evaluateAll((nodes) =>
    nodes.map((node) => ({
      id: node.id,
      text: node.textContent,
      rules: Array.from((node as HTMLStyleElement).sheet?.cssRules ?? [], (rule) => rule.cssText),
    })),
  );
}

// Fault the actual CSSOM write after it has mutated the live rule. Restoring
// the setter before throwing leaves rollback and the next user action intact.
export async function failThemePatch(page: Page, scope: string, message: string) {
  await page.evaluate(
    ({ scope, message }) => {
      const original = CSSStyleDeclaration.prototype.setProperty;
      CSSStyleDeclaration.prototype.setProperty = function (name, value, priority) {
        original.call(this, name, value, priority);
        const owner = this.parentRule?.parentStyleSheet?.ownerNode;
        if (owner instanceof HTMLStyleElement && owner.dataset.antgoThemeStyle === scope) {
          CSSStyleDeclaration.prototype.setProperty = original;
          throw Error(message);
        }
      };
    },
    { scope, message },
  );
}
