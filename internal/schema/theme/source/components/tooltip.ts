// Ant Design 6.7.4 Tooltip/roundedArrow token preparation, fixed pin. MIT.
import { FastColor } from '@ant-design/fast-color';
// Shared raw roundedArrow authority. Consumers choose their native radius clamp.
export function prepareArrowToken(token) {
 const radius = token.borderRadiusOuter;
 const unit = token.sizePopupArrow / 2;
 const sqrt2 = Math.sqrt(2);
 const inv = 1 / sqrt2;
 const bx = radius / sqrt2;
 const by = unit - radius * (1 - inv);
 const cx = unit - token.borderRadiusXS * inv;
 const cy = radius * (sqrt2 - 1) + token.borderRadiusXS * inv;
 const dx = 2 * unit - cx;
 const ex = 2 * unit - bx;
 const polygonOffset = radius * (sqrt2 - 1);
 return {
  arrowShadowWidth: unit * sqrt2 + radius * (sqrt2 - 2),
  arrowPath: `path('M 0 ${unit} A ${radius} ${radius} 0 0 0 ${bx} ${by} L ${cx} ${cy} A ${token.borderRadiusXS} ${token.borderRadiusXS} 0 0 1 ${dx} ${cy} L ${ex} ${by} A ${radius} ${radius} 0 0 0 ${2 * unit} ${unit} Z')`,
  arrowPolygon: `polygon(${polygonOffset}px 100%, 50% ${polygonOffset}px, ${2 * unit - polygonOffset}px 100%, ${polygonOffset}px 100%)`
 };
}
export function prepareComponentToken(token) {
 return {
  zIndexPopup: token.zIndexPopupBase + 70,
  maxWidth: 250,
  arrowOffsetHorizontal: token.borderRadius > 12 ? token.borderRadius + 2 : 12,
  arrowOffsetVertical: 8,
  ...prepareArrowToken({ ...token, borderRadiusOuter: Math.min(token.borderRadiusOuter, 4) }),
 };
}
export function tooltipContrast(color) {
 const rgb = new FastColor(color).toRgb();
 return {color:(0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255 < 0.5 ? '#FFF' : '#000'};
}
