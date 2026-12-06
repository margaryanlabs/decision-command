import React from "react";
// Only presentation: callers retain all navigation, refresh and admission decisions.
export function MobileProductHeading({kicker,title,leading,action}){
 return <header className="mobile-product-heading" data-mobile-product-heading="true">
  {leading&&<div className="mobile-heading-leading">{leading}</div>}
  <div className="mobile-heading-title"><span className="eyebrow">{kicker}</span><h1>{title}</h1></div>
  {action&&<div className="mobile-heading-action">{action}</div>}
 </header>;
}
