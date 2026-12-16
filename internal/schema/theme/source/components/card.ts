// Ant Design 6.6.7 components/card/style/index.ts, MIT.
export const prepareComponentToken = token => ({
 headerBg: 'transparent', headerFontSize: token.fontSizeLG, headerFontSizeSM: token.fontSize,
 headerHeight: token.fontSizeLG * token.lineHeightLG + token.padding * 2,
 headerHeightSM: token.fontSize * token.lineHeight + token.paddingXS * 2,
 actionsBg: token.colorBgContainer, actionsLiMargin: `${token.paddingSM}px 0`,
 tabsMarginBottom: -token.padding - token.lineWidth, extraColor: token.colorText,
 bodyPaddingSM: 12, headerPaddingSM: 12,
 bodyPadding: token.bodyPadding ?? token.paddingLG,
 headerPadding: token.headerPadding ?? token.paddingLG,
});
