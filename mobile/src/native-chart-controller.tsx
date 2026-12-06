import React from "react";
import {VetoChartController} from "@/components/charts/veto-charts-experience";
import type {NativeChartControllerOptions} from "@/components/charts/mobile-chart-controller-contract";
/** The application owns the native presentation and host parameters.
 * The staged, source-pinned controller is the only financial state owner. */
export function NativeChartController(props:NativeChartControllerOptions){
 return <VetoChartController {...props} mobileEmbedded/>;
}
