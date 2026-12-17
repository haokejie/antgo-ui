// Ant Design 6.7.4 Popover. Shared rounded-arrow authority stays in Tooltip.
import { prepareComponentToken as tooltip } from './tooltip';
export function prepareComponentToken(token) {
 const arrow = tooltip(token);
 const paddingBlock = (token.controlHeight - token.fontHeight) / 2;
 return {
  titleMinWidth:177,
  zIndexPopup:token.zIndexPopupBase + 30,
  arrowShadowWidth:arrow.arrowShadowWidth,
  arrowPath:arrow.arrowPath,
  arrowPolygon:arrow.arrowPolygon,
  arrowOffsetHorizontal:token.borderRadiusLG > 12 ? token.borderRadiusLG + 2 : 12,
  arrowOffsetVertical:8,
  innerPadding:token.wireframe ? 0 : 12,
  titleMarginBottom:token.wireframe ? 0 : token.marginXS,
  titlePadding:token.wireframe ? `${paddingBlock}px ${token.padding}px ${paddingBlock - token.lineWidth}px` : 0,
  titleBorderBottom:token.wireframe ? `${token.lineWidth}px ${token.lineType} ${token.colorSplit}` : 'none',
  innerContentPadding:token.wireframe ? `${token.paddingSM}px ${token.padding}px` : 0,
 };
}
