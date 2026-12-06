import React from "react";
import type {ReactNode} from "react";
type Props={instrument:ReactNode;quote:ReactNode;source:ReactNode;timeframes:ReactNode;actions:ReactNode};
/** Mobile owns layout; slots contain the original source-verified components.
 * Never derive prices, alter candle state or replicate the chart controller. */
export function MobileChartInstrumentHeader({instrument,quote,source,timeframes,actions}:Props){
 return <section className="v18-market mobile-chart-instrument-header" data-v18-market data-vcd-market="true" data-native-instrument-header="true">
  <div className="v18-market-hero">{instrument}{quote}{source}</div>
  <div className="v18-market-meta">{timeframes}{actions}</div>
 </section>;
}
