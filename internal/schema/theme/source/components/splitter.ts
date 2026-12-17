// Ant Design 6.7.4 components/splitter/style/index.ts, MIT (f7d669e0).
export const prepareComponentToken = (token) => {
  const splitBarSize = token.splitBarSize || 2;
  const splitTriggerSize = token.splitTriggerSize || 6;
  const resizeSpinnerSize = token.resizeSpinnerSize || 20;
  const splitBarDraggableSize = token.splitBarDraggableSize ?? resizeSpinnerSize;
  return { splitBarSize, splitTriggerSize, splitBarDraggableSize, resizeSpinnerSize };
};
