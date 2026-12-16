// Ant Design 6.6.7 ColorPresets.isBright and cssinjs unit; portable FastColor adapter.
import { FastColor } from '@ant-design/fast-color';
export const isBright = (value: AggregationColor, bgColorToken: string) => {
  const { r, g, b, a } = value.toRgb();
  const hsv = new FastColor(value.toRgbString()).onBackground(bgColorToken).toHsv();
  if (a <= 0.5) {
    // Adapted to dark mode
    return hsv.v > 0.5;
  }
  return r * 0.299 + g * 0.587 + b * 0.114 > 192;
};
export function unit(num) {
  if (typeof num === 'number') return `${num}px`;
  return num;
}
