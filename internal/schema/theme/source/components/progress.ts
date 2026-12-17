// Ant Design 6.7.4 Progress and @rc-component/progress 1.1.0. MIT.
// These trusted layout rules run through the existing Go interpreter and JS
// generator. Renderers only publish their result; geometry has one authority.
import { FastColor } from '@ant-design/fast-color';

export function prepareComponentToken(token) {
  return {
    circleTextColor: token.colorText,
    defaultColor: token.colorInfo,
    remainingColor: token.colorFillSecondary,
    lineBorderRadius: 100,
    circleTextFontSize: '1em',
    circleIconFontSize: `${token.fontSize / token.fontSizeSM}em`,
  };
}
export function progressBright(color) {
  const rgb = new FastColor(color).toRgb();
  return { bright: (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000 >= 128 };
}
function valid(percent) {
  if (!percent || percent < 0) return 0;
  return Math.min(percent, 100);
}
function dimension(value) { return typeof value === 'string' ? value : `${value}px`; }
function numericWidth(value) { return typeof value === 'string' ? Number(value) : value; }
function size(p, shape) {
  let width = -1;
  let height = -1;
  if (shape === 'circle') {
    if (p.sizeKind === 'undefined') return [p.legacyWidth, p.legacyWidth];
    if (p.sizeKind === 'preset') return p.sizePreset === 'small' ? [60, 60] : [120, 120];
    if (p.sizeKind === 'number') return [p.sizeWidth, p.sizeWidth];
    if (p.sizeKind === 'pair') {
      width = p.hasSizeHeight ? p.sizeHeight : 120;
      if (p.hasSizeWidth) width = p.sizeWidthIsString ? p.sizeWidthText : p.sizeWidth;
      return [width, width];
    }
    return [width, height];
  }
  if (p.sizeKind === 'undefined' || p.sizeKind === 'preset') {
    if (shape === 'step') {
      width = p.sizePreset === 'small' ? 2 : 14;
      height = p.hasStrokeWidth ? p.strokeWidth : 8;
    } else height = p.strokeWidth || (p.sizePreset === 'small' ? 6 : 8);
  } else if (p.sizeKind === 'number') { width = p.sizeWidth; height = p.sizeWidth; }
  else {
    width = shape === 'step' ? 14 : -1;
    if (p.hasSizeWidth) width = p.sizeWidthIsString ? p.sizeWidthText : p.sizeWidth;
    height = p.hasSizeHeight ? p.sizeHeight : 8;
  }
  if (shape === 'step') width = numericWidth(width) * p.stepsCount;
  return [width, height];
}
function gradient(p, circle, scale) {
  const rows = [];
  for (let i = 0; i < p.stops.length; i += 1) {
    const stop = p.stops[i];
    if (circle || stop.valid) rows.push(stop);
  }
  if (!circle) {
    for (let i = 1; i < rows.length; i += 1) {
      for (let j = i; j > 0 && rows[j].position < rows[j - 1].position; j -= 1) {
        const previous = rows[j - 1]; rows[j - 1] = rows[j]; rows[j] = previous;
      }
    }
  }
  let stops = '';
  for (let i = 0; i < rows.length; i += 1) {
    const stop = rows[i];
    let position = stop.position;
    if (circle) position = Math.floor(position * scale);
    if (i) stops += ', ';
    stops += `${stop.color} ${stop.valid ? position : 'NaN'}%`;
  }
  return stops;
}
function circleStyle(perimeter, drawable, offset, percent, rotate, gap, position, color, cap, width, space) {
  const positions = { bottom: 0, top: 180, left: 90, right: -90 };
  const degrees = offset / 100 * 360 * ((360 - gap) / 360);
  let dashoffset = (100 - percent) / 100 * drawable;
  if (cap === 'round' && percent !== 100) {
    dashoffset += width / 2;
    if (dashoffset >= drawable) dashoffset = drawable - 0.01;
  }
  const style = {
    'stroke-dasharray': `${drawable}px ${perimeter}`,
    'stroke-dashoffset': `${dashoffset + space}px`,
    transform: `rotate(${rotate + degrees + (gap === 0 ? 0 : positions[position])}deg)`,
    'transform-origin': '50px 50px',
    transition: 'stroke-dashoffset .3s ease 0s, stroke-dasharray .3s ease 0s, stroke .3s, stroke-width .06s ease .3s, opacity .3s ease 0s',
    'fill-opacity': '0',
  };
  if (color) style.stroke = color;
  return style;
}
export function progressLayout(p) {
  const percent = valid(p.percent);
  const success = valid(p.successPercent);
  const remainder = valid(percent - success);
  const statusPercent = parseInt((p.hasSuccess ? p.successPercent : p.percent) + '', 10);
  const status = p.status || (statusPercent >= 100 ? 'success' : 'normal');
  const steps = p.stepsKind === 'object' || (p.stepsKind === 'number' && !!p.stepsCount);
  const line = p.type === 'line';
  const pureLine = line && !steps;
  const styles = {};
  const paths = [];
  const suffixes = [`status-${status}`];
  if (p.type !== 'line') suffixes.push('circle');
  if (p.type === 'circle') {
    const topSize = p.sizeKind === 'undefined' ? 120 : size(p, 'circle')[0];
    if (numericWidth(topSize) <= 20) suffixes.push('inline-circle');
  }
  if (pureLine) { suffixes.push('line'); suffixes.push(`line-align-${p.infoAlign}`); suffixes.push(`line-position-${p.infoPosition}`); }
  if (steps) suffixes.push('steps');
  if (p.showInfo) suffixes.push('show-info');
  if (p.sizePreset === 'small') suffixes.push('small');
  if (p.rtl) suffixes.push('rtl');
  const infoClasses = [];
  if (line && p.bright && p.infoPosition === 'inner') infoClasses.push('indicator-bright');
  if (pureLine) { infoClasses.push(`indicator-${p.infoAlign}`); infoClasses.push(`indicator-${p.infoPosition}`); }
  let icon = '';
  if (p.infoPosition !== 'inner' && !p.customFormat) {
    if (status === 'success') icon = line ? 'check-circle' : 'check';
    if (status === 'exception') icon = line ? 'close-circle' : 'close';
  }
  let tooltip = false;
  let bodyClass = '';
  let circleGradient = false;
  let conic = '';
  let linear = '';
  let radius = 0;
  let strokeWidth = 0;
  let cap = p.linecap;
  if (line && !steps) {
    const dimensions = size(p, 'line');
    styles.body = { width: typeof dimensions[0] === 'string' || dimensions[0] > 0 ? dimension(dimensions[0]) : '100%' };
    if (p.infoAlign === 'center' && p.infoPosition === 'outer') bodyClass = 'body-layout-bottom';
    styles.rail = { height: dimension(dimensions[1]) };
    styles.track0 = { width: `${percent}%`, height: dimension(dimensions[1]) };
    if (p.railColor) styles.rail['background-color'] = p.railColor;
    if (p.linecap === 'square' || p.linecap === 'butt') { styles.rail['border-radius'] = '0'; styles.track0['border-radius'] = '0'; }
    let color = p.color;
    if (p.colorKind === 'gradient') {
      const direction = p.hasGradientDirection ? p.gradientDirection : (p.rtl ? 'to left' : 'to right');
      let content = `${p.gradientFrom}, ${p.gradientTo}`;
      if (p.stops.length) content = gradient(p, false, 1);
      color = `linear-gradient(${direction}, ${content})`;
    }
    if (color) { styles.track0.background = color; styles.track0['--progress-line-stroke-color'] = color; }
    if (p.hasSuccess) {
      styles.track1 = { width: `${success}%`, height: dimension(dimensions[1]) };
      if (p.linecap === 'square' || p.linecap === 'butt') styles.track1['border-radius'] = '0';
      if (p.successColor) styles.track1['background-color'] = p.successColor;
    }
  } else if (line) {
    const dimensions = size(p, 'step');
    let current = Math.round(p.stepsCount * p.percent / 100);
    if (p.rounding === 'floor') current = Math.floor(p.stepsCount * p.percent / 100);
    if (p.rounding === 'ceil') current = Math.ceil(p.stepsCount * p.percent / 100);
    if (p.rounding === 'custom') current = p.customRounded;
    for (let i = 0; i < Math.floor(p.stepsCount); i += 1) {
      const color = p.colorKind === 'list' ? p.colors[i] : p.color;
      const style = { width: dimension(dimensions[0] / p.stepsCount), height: dimension(dimensions[1]) };
      const active = i <= current - 1;
      const background = active ? color : p.railColor;
      if (background) style['background-color'] = background;
      paths.push({ kind: 'step', active, style });
    }
  } else {
    const dimensions = size(p, 'circle');
    const width = dimensions[0];
    const numeric = numericWidth(width);
    tooltip = numeric <= 20;
    styles.body = { width: dimension(width), height: dimension(dimensions[1]), 'font-size': dimension(numeric * 0.15 + 6) };
    strokeWidth = p.hasStrokeWidth ? p.strokeWidth : Math.max(3 / numeric * 100, 6);
    radius = 50 - strokeWidth / 2;
    const perimeter = Math.PI * 2 * radius;
    const gap = p.hasGap ? p.gapDegree : (p.type === 'dashboard' ? 75 : 0);
    let position = p.gapPlacement || 'bottom';
    if (position === 'start') position = p.rtl ? 'right' : 'left';
    if (position === 'end') position = p.rtl ? 'left' : 'right';
    const rotate = gap > 0 ? 90 + gap / 2 : -90;
    const drawable = perimeter * ((360 - gap) / 360);
    circleGradient = p.colorKind === 'gradient';
    if (circleGradient) {
      cap = 'butt';
      const from = gap ? `${180 + gap / 2}deg` : '0deg';
      conic = `conic-gradient(from ${from}, ${gradient(p, true, (360 - gap) / 360)})`;
      linear = `linear-gradient(to ${gap ? 'bottom' : 'top'}, ${gradient(p, true, 1)})`;
    }
    if (!p.stepsCount) styles.rail = circleStyle(perimeter, drawable, 0, 100, rotate, gap, position, p.railColor, cap, strokeWidth, 0);
    if (steps && p.stepsCount) {
      const current = Math.round(p.stepsCount * remainder / 100);
      const part = 100 / p.stepsCount;
      let offset = 0;
      for (let i = 0; i < p.stepsCount; i += 1) {
        const active = i <= current - 1;
        const color = active ? p.color : p.railColor;
        const style = circleStyle(perimeter, drawable, offset, part, rotate, gap, position, color, 'butt', strokeWidth, p.stepsGap);
        // Keep the rc arithmetic order, including the subtracted stepSpace.
        const dash = (100 - part) / 100 * drawable + p.stepsGap;
        offset += (drawable - dash + p.stepsGap) * 100 / drawable;
        paths.push({ kind: 'circle-step', active, gradient: active && circleGradient, opacity: 1, style });
      }
    } else {
      const main = circleStyle(perimeter, drawable, steps ? 0 : success, remainder, rotate, gap, position, p.color, cap, strokeWidth, 0);
      paths.push({ kind: 'circle-main', gradient: circleGradient, opacity: remainder === 0 ? 0 : 1, style: main });
      if (!steps) {
        const successful = circleStyle(perimeter, drawable, 0, success, rotate, gap, position, p.successColor || '#52c41a', cap, strokeWidth, 0);
        paths.push({ kind: 'circle-success', opacity: success === 0 ? 0 : 1, style: successful });
      }
    }
  }
  return { percent, success, aria: percent, status, suffixes, infoClasses, icon, tooltip, bodyClass, circleGradient, conic, linear, radius: radius + '', strokeWidth: strokeWidth + '', cap, styles, paths };
}
