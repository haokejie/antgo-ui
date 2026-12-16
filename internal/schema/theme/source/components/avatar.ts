// Ant Design 6.6.7 components/avatar/style and Avatar size-style order, MIT.
export const prepareComponentToken = token => ({
 containerSize:token.controlHeight,containerSizeLG:token.controlHeightLG,containerSizeSM:token.controlHeightSM,
 textFontSize:token.fontSize,textFontSizeLG:token.fontSize,textFontSizeSM:token.fontSize,
 iconFontSize:Math.round((token.fontSizeLG+token.fontSizeXL)/2),iconFontSizeLG:token.fontSizeHeading3,iconFontSizeSM:token.fontSize,
 groupSpace:token.marginXXS,groupOverlapping:-token.marginXS,groupBorderColor:token.colorBorderBg,
});
export function avatarSizeStyle(p) {
 let size = p.size;
 const styles = {};
 if (size && size.kind === 'number') {
  styles.width = `${size.number}px`;
  styles.height = `${size.number}px`;
  styles['font-size'] = `${p.hasIcon ? size.number/2 : 18}px`;
 } else if (size && size.kind === 'responsive') {
  let selected;
  let chosen=false;
  ['xxxl','xxl','xl','lg','md','sm','xs'].forEach(point=>{
   if(!chosen && p.screens[point] && (size.values ?? {})[point] !== undefined){chosen=true;selected=(size.values ?? {})[point];}
  });
  if(selected){styles.width=`${selected}px`;styles.height=`${selected}px`;styles['font-size']=`${p.hasIcon || p.hasChildren ? selected/2 : 18}px`;}
 }
 return {styles};
}
