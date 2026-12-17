// Ant Design 6.7.4 f7d669e0 components/calendar/style/index.ts, MIT.
import { initPanelComponentToken } from "./picker-panel";

export const prepareComponentToken = (token) => ({
  fullBg: token.colorBgContainer,
  fullPanelBg: token.colorBgContainer,
  itemActiveBg: token.controlItemBgActive,
  yearControlWidth: 80,
  monthControlWidth: 70,
  miniContentHeight: 256,
  ...initPanelComponentToken(token),
});
