// Ant Design6.7.4 components/result/style/index.ts, MIT.
export const prepareComponentToken=(token)=>({
 titleFontSize:token.fontSizeHeading3,
 subtitleFontSize:token.fontSize,
 iconFontSize:typeof token.fontSizeHeading3 === 'number' ? token.fontSizeHeading3*3 : `calc(${token.fontSizeHeading3} * 3)`,
 extraMargin:`${token.paddingLG}px 0 0 0`,
});
