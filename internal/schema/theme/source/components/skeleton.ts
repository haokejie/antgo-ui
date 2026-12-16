// Ant Design 6.6.7 components/skeleton/style/index.ts prepareComponentToken.
export const prepareComponentToken = (token) => ({
  color: token.colorFillContent, colorGradientEnd: token.colorFill,
  gradientFromColor: token.colorFillContent, gradientToColor: token.colorFill,
  titleHeight: token.controlHeight / 2, blockRadius: token.borderRadiusSM,
  paragraphMarginTop: token.marginLG + token.marginXXS, paragraphLiHeight: token.controlHeight / 2,
});
