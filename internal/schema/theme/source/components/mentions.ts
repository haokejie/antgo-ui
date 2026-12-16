// Ant Design 6.6.7 dc3a92dc components/mentions/style/index.ts, MIT.
import { initComponentToken } from './input';

export const prepareComponentToken = (token) => ({
  ...initComponentToken(token),
  dropdownHeight: 250,
  controlItemWidth: 100,
  zIndexPopup: token.zIndexPopupBase + 50,
  itemPaddingVertical: (token.controlHeight - token.fontHeight) / 2,
});
