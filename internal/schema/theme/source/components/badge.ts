// Ant Design 6.6.7 components/badge/style/index.ts, MIT.
export const prepareComponentToken = (token) => ({
 indicatorZIndex: 'auto',
 indicatorHeight: Math.round(token.fontSize * token.lineHeight) - 2 * token.lineWidth,
 indicatorHeightSM: token.fontSize,
 dotSize: token.fontSizeSM / 2,
 textFontSize: token.fontSizeSM,
 textFontSizeSM: token.fontSizeSM,
 textFontWeight: 'normal',
 statusSize: token.fontSizeSM / 2,
 paddingInline: token.paddingXS,
});
