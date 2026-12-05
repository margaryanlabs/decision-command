import React,{forwardRef} from "react";
import type {ComponentPropsWithoutRef} from "react";
export const MobileChartWorkspaceFrame=forwardRef<HTMLDivElement,ComponentPropsWithoutRef<"div">&{native:boolean}>(function MobileChartWorkspaceFrame({native,children,...props},ref){
 return <div {...props} ref={ref} data-native-chart-workspace={native?"true":undefined}>{children}</div>;
});
export const MobileChartWorkArea=forwardRef<HTMLElement,ComponentPropsWithoutRef<"section">&{native:boolean}>(function MobileChartWorkArea({native,children,...props},ref){
 return <section {...props} ref={ref} data-native-chart-work-area={native?"true":undefined}>{children}</section>;
});
