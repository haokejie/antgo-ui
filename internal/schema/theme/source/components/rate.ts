// Ant Design 6.7.4 components/rate/style/index.ts, MIT.
export const prepareComponentToken = token => ({
 lineWidthFocus: token.lineWidthFocus === 0 ? 0 : token.lineWidth,
 starColor: token.yellow6,
 starSize: token.controlHeight * 0.625,
 starSizeSM: token.controlHeightSM * 0.625,
 starSizeLG: token.controlHeightLG * 0.625,
 starHoverScale: 'scale(1.1)',
 starBg: token.colorFillContent,
});
