// Ant Design 6.7.4 f7d669e0 date-picker/style/token.ts, MIT.
import { initComponentToken } from "./input";
import { initPanelComponentToken } from "./picker-panel";
import { prepareArrowToken } from "./tooltip";

export const prepareComponentToken = (token) => ({
  ...initComponentToken(token),
  ...initPanelComponentToken(token),
  ...prepareArrowToken(token),
  presetsWidth: 120,
  presetsMaxWidth: 200,
  zIndexPopup: token.zIndexPopupBase + 50,
});
