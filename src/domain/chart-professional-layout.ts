export const professionalDockMin = 280;
export const professionalDockMax = 460;
export const professionalDockDefault = 340;
export const professionalDockDivider = 8;
export const professionalPlotMin = 540;

/** The dock cannot consume the chart's minimum useful desktop width.
 * Mobile uses the existing sheet rather than a squeezed desktop rail. */
export function professionalDockLimit(workAreaWidth: number) {
  if (!Number.isFinite(workAreaWidth)) return professionalDockMin;
  return Math.max(professionalDockMin, Math.min(professionalDockMax,
    Math.floor(workAreaWidth - professionalPlotMin - professionalDockDivider)));
}

export function clampProfessionalDockWidth(requested: number, workAreaWidth: number) {
  const width = Number.isFinite(requested) ? Math.round(requested) : professionalDockDefault;
  return Math.min(professionalDockLimit(workAreaWidth), Math.max(professionalDockMin,width));
}

/** The dedicated owner review always opens Professional V2. Other standalone
 * reviews and local fixtures remain opt-in; the real production app stays off.
 * The comparison renderer is a QA disclosure, never a primary renderer switch. */
export function professionalReviewOptions(standalone:boolean,hostname:string,search:string){
  const ownerHost=/^(?:[a-f0-9]{8}\.)?veto-chart-professional-review\.pages\.dev$/i.test(hostname);
  const query=new URLSearchParams(search);
  const professional=standalone&&(query.get("professional")==="1"||(ownerHost&&query.get("professional")!=="0"));
  const native=professional&&(query.get("nativeCanvas")==="1"||(ownerHost&&query.get("nativeCanvas")!=="0"));
  const compareOpen=native&&(query.get("nativeCompare")==="open"||
    (query.get("nativeCompare")!=="closed"&&(!ownerHost||query.get("nativeCanvas")==="1")));
  return {professional,native,compareOpen,nativeInteractive:native&&query.get("nativeInteraction")==="1"};
}
