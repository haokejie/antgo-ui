// Pinned Ant Design 6.6.7 component deprecatedTokens and cssinjs-utils mapping.
export const deprecatedTokens: Record<string, [string, string][]> = {
  Carousel: [['dotWidthActive', 'dotActiveWidth']],
  Menu: [
    ['colorGroupTitle', 'groupTitleColor'],
    ['radiusItem', 'itemBorderRadius'],
    ['radiusSubMenuItem', 'subMenuItemBorderRadius'],
    ['colorItemText', 'itemColor'],
    ['colorItemTextHover', 'itemHoverColor'],
    ['colorItemTextHoverHorizontal', 'horizontalItemHoverColor'],
    ['colorItemTextSelected', 'itemSelectedColor'],
    ['colorItemTextSelectedHorizontal', 'horizontalItemSelectedColor'],
    ['colorItemTextDisabled', 'itemDisabledColor'],
    ['colorDangerItemText', 'dangerItemColor'],
    ['colorDangerItemTextHover', 'dangerItemHoverColor'],
    ['colorDangerItemTextSelected', 'dangerItemSelectedColor'],
    ['colorDangerItemBgActive', 'dangerItemActiveBg'],
    ['colorDangerItemBgSelected', 'dangerItemSelectedBg'],
    ['colorItemBg', 'itemBg'],
    ['colorItemBgHover', 'itemHoverBg'],
    ['colorSubItemBg', 'subMenuItemBg'],
    ['colorItemBgActive', 'itemActiveBg'],
    ['colorItemBgSelectedHorizontal', 'horizontalItemSelectedBg'],
    ['colorActiveBarWidth', 'activeBarWidth'],
    ['colorActiveBarHeight', 'activeBarHeight'],
    ['colorActiveBarBorderSize', 'activeBarBorderWidth'],
    ['colorItemBgSelected', 'itemSelectedBg'],
  ],
  Popover: [['width', 'titleMinWidth'], ['minWidth', 'titleMinWidth']],
  Layout: [['colorBgBody', 'bodyBg'], ['colorBgHeader', 'headerBg'], ['colorBgTrigger', 'triggerBg']],
  Skeleton: [['color', 'gradientFromColor'], ['colorGradientEnd', 'gradientToColor']],
};
export function tokenWarning(component: string, old: string, next: string): string {
  return `Component Token \`${old}\` of ${component} is deprecated. Please use \`${next}\` instead.`;
}
export function tokenWarningCatalog() {
  const result: Record<string, string[]> = {};
  Object.keys(deprecatedTokens).forEach((name) => {
    result[name] = [];
    deprecatedTokens[name]!.forEach((pair) => result[name]!.push(tokenWarning(name, pair[0], pair[1])));
  });
  return result;
}

// Same truthiness gate/nullish precedence as pinned getComponentToken.
export function applyDeprecatedTokens(component: string, values: Record<string, unknown>) {
  const token = { ...values };
  const warnings: string[] = [];
  (deprecatedTokens[component] ?? []).forEach((pair) => {
    const old = pair[0];
    const next = pair[1];
    if (token[old]) warnings.push(tokenWarning(component, old, next));
    if (token[old] || token[next]) token[next] = token[next] ?? token[old];
  });
  return { token, warnings };
}
