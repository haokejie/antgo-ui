// Ant Design 6.6.7 components/timeline/style/index.ts, MIT.
export const prepareComponentToken = token => ({
  tailColor: token.colorSplit,
  tailWidth: token.lineWidthBold,
  dotBorderWidth: token.lineWidthBold,
  // dotBg and dotSize have no native defaults; metadata declares override kinds.
  itemPaddingBottom: token.padding * 1.25,
});
