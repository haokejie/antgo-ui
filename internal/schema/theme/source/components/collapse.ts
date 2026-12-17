// Ant Design 6.7.4 components/collapse/style/index.ts, MIT.
const unit=value=>typeof value==="number"?`${value}px`:value;
export const prepareComponentToken=token=>({
 headerPadding:`${unit(token.paddingSM)} ${unit(token.padding)}`,
 headerPaddingSM:`${unit(token.paddingXS)} ${unit(token.paddingSM)} ${unit(token.paddingXS)} ${unit(token.paddingXS)}`,
 headerPaddingLG:`${unit(token.padding)} ${unit(token.paddingLG)} ${unit(token.padding)} ${unit(token.padding)}`,
 headerBg:token.colorFillAlter,
 contentPadding:`${unit(token.padding)} ${unit(16)}`,
 contentPaddingSM:token.paddingSM,
 contentPaddingLG:token.paddingLG,
 contentBg:token.colorBgContainer,
 borderlessContentPadding:`${unit(token.paddingXXS)} ${unit(16)} ${unit(token.padding)}`,
 borderlessContentBg:'transparent'
});
