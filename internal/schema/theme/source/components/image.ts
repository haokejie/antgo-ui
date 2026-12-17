// Ant Design 6.7.4 f7d669e0 components/image/style/index.ts, MIT.
import { FastColor } from "@ant-design/fast-color";

export const prepareComponentToken = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 80,
  previewOperationColor: new FastColor(token.colorTextLightSolid).setA(0.65).toRgbString(),
  previewOperationHoverColor: new FastColor(token.colorTextLightSolid).setA(0.85).toRgbString(),
  previewOperationColorDisabled: new FastColor(token.colorTextLightSolid).setA(0.25).toRgbString(),
  previewOperationSize: token.fontSizeIcon * 1.5,
  progressAnimationDuration: "3s",
});
