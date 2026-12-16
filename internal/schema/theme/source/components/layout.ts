// Ant Design 6.6.7 components/layout/style/index.ts prepareComponentToken.
export const prepareComponentToken = (token) => ({
 colorBgHeader:'#001529',colorBgBody:token.colorBgLayout,colorBgTrigger:'#002140',
 bodyBg:token.colorBgLayout,headerBg:'#001529',headerHeight:token.controlHeight*2,
 headerPadding:`0 ${token.controlHeightLG*1.25}px`,headerColor:token.colorText,
 footerPadding:`${token.controlHeightSM}px ${token.controlHeightLG*1.25}px`,footerBg:token.colorBgLayout,
 siderBg:'#001529',triggerHeight:token.controlHeightLG+token.marginXXS*2,
 triggerBg:'#002140',triggerColor:token.colorTextLightSolid,
 zeroTriggerWidth:token.controlHeightLG,zeroTriggerHeight:token.controlHeightLG,
 lightSiderBg:token.colorBgContainer,lightTriggerBg:token.colorBgContainer,lightTriggerColor:token.colorText,
});
