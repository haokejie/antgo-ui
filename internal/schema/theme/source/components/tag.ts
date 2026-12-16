// Ant Design 6.6.7 Tag style/index.ts and hooks/useColor.ts. MIT.
import { FastColor } from '@ant-design/fast-color';
export const prepareComponentToken = (token) => {
 const color = new FastColor(token.colorBgSolid);
 const rgb = color.toRgb();
 const bright = rgb.a <= 0.5 ? color.onBackground('#fff').toHsv().v > 0.5 : rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114 > 192;
 return { defaultBg: new FastColor(token.colorFillTertiary).onBackground(token.colorBgContainer).toHexString(), defaultColor: token.colorText, solidTextColor: bright ? '#000' : '#fff' };
};
export function tagColorStyle(color, variant) {
 if (!color) return {};
 if (variant === 'solid') return { 'background-color': color };
 const hsl = new FastColor(color).toHsl(); hsl.l = 0.95;
 return { 'background-color': new FastColor(hsl).toHexString(), color, ...(variant === 'outlined' ? { 'border-color': color } : {}) };
}
