// Ant Design 6.7.4 Empty simple.tsx / empty.tsx: SVGs read global tokens.
// $color is the existing versioned FastColor primitive in both target runtimes.
import { FastColor } from '@ant-design/fast-color';
function solid(color, background) {
  if (color.startsWith('var(') || background.startsWith('var(')) return color;
  return new FastColor(color).onBackground(background).toHexString();
}
export function emptyColors(token) {
  return {
    panel: solid(token.colorFillTertiary, token.colorBgContainer),
    border: solid(token.colorTextQuaternary, token.colorBgContainer),
    detail: solid(token.colorFill, token.colorBgContainer),
    shadow: solid(token.colorFillSecondary, token.colorBgContainer),
    icon: token.colorBgContainer,
    simpleBorder: solid(token.colorFill, token.colorBgContainer),
    simpleShadow: solid(token.colorFillTertiary, token.colorBgContainer),
    simpleContent: solid(token.colorFillQuaternary, token.colorBgContainer),
  };
}
