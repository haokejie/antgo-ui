// Ant Design 6.6.7 dc3a92dc date-picker/style/token.ts, MIT.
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
