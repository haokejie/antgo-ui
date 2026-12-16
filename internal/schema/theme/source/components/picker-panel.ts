// Ant Design 6.6.7 dc3a92dc date-picker/style/token.ts, MIT.
// Calendar and DatePicker share this panel token preparation.
import { FastColor } from "@ant-design/fast-color";

export function initPanelComponentToken(token) {
  const {
    colorBgContainerDisabled,
    controlHeight,
    controlHeightSM,
    controlHeightLG,
    paddingXXS,
    lineWidth,
  } = token;
  const dblPaddingXXS = paddingXXS * 2;
  const dblLineWidth = lineWidth * 2;
  return {
    INTERNAL_FIXED_ITEM_MARGIN: Math.floor(paddingXXS / 2),
    cellHoverBg: token.controlItemBgHover,
    cellActiveWithRangeBg: token.controlItemBgActive,
    cellHoverWithRangeBg: new FastColor(token.colorPrimary).lighten(35).toHexString(),
    cellRangeBorderColor: new FastColor(token.colorPrimary).lighten(20).toHexString(),
    cellBgDisabled: colorBgContainerDisabled,
    timeColumnWidth: controlHeightLG * 1.4,
    timeColumnHeight: 28 * 8,
    timeCellHeight: 28,
    cellWidth: controlHeightSM * 1.5,
    cellHeight: controlHeightSM,
    textHeight: controlHeightLG,
    withoutTimeCellHeight: controlHeightLG * 1.65,
    multipleItemBg: token.colorFillSecondary,
    multipleItemBorderColor: "transparent",
    multipleItemHeight: Math.min(controlHeight - dblPaddingXXS, controlHeight - dblLineWidth),
    multipleItemHeightSM: Math.min(controlHeightSM - dblPaddingXXS, controlHeightSM - dblLineWidth),
    multipleItemHeightLG: Math.min(controlHeightLG - dblPaddingXXS, controlHeightLG - dblLineWidth),
    multipleSelectorBgDisabled: colorBgContainerDisabled,
    multipleItemColorDisabled: token.colorTextDisabled,
    multipleItemBorderColorDisabled: "transparent",
  };
}
