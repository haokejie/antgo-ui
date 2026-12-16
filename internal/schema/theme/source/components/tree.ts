// Ant Design 6.6.7 dc3a92dc components/tree/style/index.ts, MIT.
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
