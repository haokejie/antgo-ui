// Ant Design 6.6.7 dc3a92dc components/notification/style/index.ts, MIT.
export const prepareComponentToken = (token) => ({
  zIndexPopup: token.zIndexPopupBase + 1050,
  width: 384,
  progressBg: `linear-gradient(90deg, ${token.colorPrimaryBorderHover}, ${token.colorPrimary})`,
  // The four undefined native defaults are declared by optionalDefaults metadata.
});
