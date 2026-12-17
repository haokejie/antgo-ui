// Ant Design 6.7.4 components/switch/style/index.ts prepareComponentToken.
import { FastColor } from '@ant-design/fast-color';
export const prepareComponentToken = (token) => {
  const height = token.fontSize * token.lineHeight;
  const heightSM = token.controlHeight / 2;
  const padding = 2;
  const handleSize = height - padding * 2;
  const handleSizeSM = heightSM - padding * 2;
  return {
    trackHeight: height, trackHeightSM: heightSM,
    trackMinWidth: handleSize * 2 + padding * 4,
    trackMinWidthSM: handleSizeSM * 2 + padding * 2,
    trackPadding: padding, handleBg: token.colorWhite,
    handleSize, handleSizeSM,
    handleShadow: `0 2px 4px 0 ${new FastColor('#00230b').setA(0.2).toRgbString()}`,
    innerMinMargin: handleSize / 2, innerMaxMargin: handleSize + padding + padding * 2,
    innerMinMarginSM: handleSizeSM / 2, innerMaxMarginSM: handleSizeSM + padding + padding * 2,
  };
};
