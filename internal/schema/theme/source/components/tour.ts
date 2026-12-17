// Ant Design 6.7.4 f7d669e0 components/tour/style/index.ts, MIT.
import { FastColor } from "@ant-design/fast-color";
import { prepareArrowToken } from "./tooltip";

export const prepareComponentToken = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 70,
  closeBtnSize: token.fontSize * token.lineHeight,
  primaryPrevBtnBg: new FastColor(token.colorTextLightSolid).setA(0.15).toRgbString(),
  primaryNextBtnHoverBg: new FastColor(token.colorBgTextHover)
    .onBackground(token.colorWhite)
    .toRgbString(),
  arrowOffsetHorizontal: token.borderRadiusLG > 12 ? token.borderRadiusLG + 2 : 12,
  arrowOffsetVertical: 8,
  ...prepareArrowToken(token),
});
