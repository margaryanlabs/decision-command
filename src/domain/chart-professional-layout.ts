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
