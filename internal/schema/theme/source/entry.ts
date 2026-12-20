// One entry for Go instructions and the browser implementation.
export { seed, compute, derive, builtin } from './core';
export { emptyColors } from './empty-colors';
export { merge, resolve, resolveComponent, componentDefaults } from './scope';
export { tokenWarningCatalog, applyDeprecatedTokens } from './deprecated-tokens';

export { tagColorStyle } from './components/tag';

export { tooltipContrast } from './components/tooltip';

export { progressLayout, progressBright } from './components/progress';

export { avatarSizeStyle } from './components/avatar';
export { generateColorPalettes } from './themes/default/colors';
export { darkPrimaryBackground } from './themes/dark';
export { generateColorPalettes as darkPalettes } from './themes/dark/colors';
export { primaryMap } from './themes/shared/genColorMapToken';
export { primaryAliases } from './util/alias';
export { default as genRadius } from './themes/shared/genRadius';
