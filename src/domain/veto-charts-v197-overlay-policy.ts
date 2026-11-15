/** V197 / chart overlay arbitration. Presentation-only, no market logic. */
export type V197OverlayOccupancy = {
  lensOpen:boolean;
  inspectorOpen:boolean;
  paperOpen:boolean;
  moreOpen:boolean;
  paletteOpen:boolean;
  chartFocused:boolean;
};
export function v197DismissDecisionHud(surfaces:V197OverlayOccupancy):boolean {
  return surfaces.lensOpen || surfaces.inspectorOpen || surfaces.paperOpen ||
    surfaces.moreOpen || surfaces.paletteOpen || surfaces.chartFocused;
}
