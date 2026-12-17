// Ant Design 6.7.4 f7d669e0 components/mentions/style/index.ts, MIT.
import { initComponentToken } from './input';

export const prepareComponentToken = (token) => ({
  ...initComponentToken(token),
  dropdownHeight: 250,
  controlItemWidth: 100,
  zIndexPopup: token.zIndexPopupBase + 50,
  itemPaddingVertical: (token.controlHeight - token.fontHeight) / 2,
});
