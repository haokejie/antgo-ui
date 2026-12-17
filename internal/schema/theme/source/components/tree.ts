// Ant Design 6.7.4 f7d669e0 components/tree/style/index.ts, MIT.
export const initComponentToken = (token) => {
  const titleHeight = token.controlHeightSM;
  return {
    titleHeight,
    switcherSize: titleHeight,
    indentSize: titleHeight,
    nodeHoverBg: token.controlItemBgHover,
    nodeHoverColor: token.colorText,
    nodeSelectedBg: token.controlItemBgActive,
    nodeSelectedColor: token.colorText,
  };
};

export const prepareComponentToken = (token) => ({
  ...initComponentToken(token),
  directoryNodeSelectedColor: token.colorTextLightSolid,
  directoryNodeSelectedBg: token.colorPrimary,
});
