// Ant Design 6.6.7 components/dropdown/style/index.ts, MIT.
import { prepareArrowToken } from './tooltip';

export const prepareComponentToken = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 50,
  paddingBlock: (token.controlHeight - token.fontSize * token.lineHeight) / 2,
  arrowOffsetHorizontal: token.borderRadiusLG > 12 ? token.borderRadiusLG + 2 : 12,
  arrowOffsetVertical: 8,
  ...prepareArrowToken(token),
});
