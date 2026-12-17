export type Paint = {
  kind: string;
  value?: string;
  geometry?: number[];
  stops?: { offset: number; color: string }[];
  sourceURL?: string;
  sourceElement?: string;
  repetition?: string;
  transform?: number[];
};
export type Color = string | CanvasGradient | CanvasPattern | Paint;
export type Font = {
  color: Color;
  fontSize: number | string;
  fontWeight: number | string;
  fontStyle: string;
  fontFamily: string;
  textAlign: CanvasTextAlign;
};
export type FontInput = Partial<Font>;
export type Text = { text: string; font?: FontInput };
export type Content = string | Text | (string | Text)[] | undefined;
export type ContentLine = { text: string; font: Font };

export const fontGap = 3;
export function canvasFont(font: Font, ratio = 1, lineHeight?: number): string {
  const height = lineHeight === undefined ? "" : `/${lineHeight}px`;
  return `${font.fontStyle === "none" ? "normal" : font.fontStyle} normal ${font.fontWeight} ${Number(font.fontSize) * ratio}px${height} ${font.fontFamily}`;
}
export function contentLines(content: Content, font: Font): ContentLine[] {
  let values: (string | Text)[];
  if (content === undefined || content === null) values = [];
  else if (Array.isArray(content)) values = content;
  else values = [content];
  return values.map((item) => {
    if (typeof item === "object" && item !== null && !Array.isArray(item)) {
      const merged = { ...font };
      for (const [key, value] of Object.entries(item.font ?? {}))
        if (value !== undefined) Object.assign(merged, { [key]: value });
      return { text: item.text ?? "", font: merged };
    }
    if (typeof item !== "string") throw Error("watermark: invalid content line");
    return { text: item, font };
  });
}
export function cacheKey(content: ContentLine[] | HTMLImageElement, ...values: number[]): string {
  const value =
    content instanceof HTMLImageElement
      ? ""
      : content.map((line) => {
          let color: unknown = line.font.color;
          if (typeof line.font.color === "object") {
            if ("kind" in line.font.color && line.font.color.kind === "string")
              color = line.font.color.value;
            else color = {};
          }
          return { text: line.text, font: { ...line.font, color } };
        });
  return JSON.stringify([value, ...values.map((n) => (Number.isNaN(n) ? "" : n))]);
}
