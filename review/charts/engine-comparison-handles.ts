import type { DrawingPoint } from "../../src/domain/chart-drawings.ts";
import { nativeDrawingAppearance, type ComparisonDrawing } from "./engine-comparison-drawings";
import type { PlotPoint } from "./engine-comparison-interaction";

type HandleAdapter = {
  project: (point: ComparisonDrawing["points"][number]) => PlotPoint | null;
  unproject: (point: PlotPoint) => DrawingPoint | null;
  commit: (id: string, index: number, point: DrawingPoint) => void;
};

/** Explicit selected-user handles only. Dragging changes a preview handle;
 * the original drawing is committed exactly once on pointer release.
 * No synthetic candle, chart pan interception outside a handle, or replay edits. */
export function mountComparisonHandles(host: HTMLElement, adapter: HandleAdapter) {
  const layer = document.createElement("div");
  layer.className = "veto-engine-handles";
  host.append(layer);
  let drawings: readonly ComparisonDrawing[] = [];
  let selected: string | null = null;
  let active: { pointer: number; id: string; index: number; button: HTMLButtonElement; start: PlotPoint } | null = null;
  let frame = 0;
  const nodes = new Map<number, HTMLButtonElement>();
  const position = (button: HTMLButtonElement, point: PlotPoint) => {
    button.style.left = point.x + "px";
    button.style.top = point.y + "px";
  };
  const local = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect();
    return {x:event.clientX - rect.left,y:event.clientY - rect.top};
  };
  const release = () => {
    const drag = active;
    active = null;
    if (drag?.button.hasPointerCapture(drag.pointer)) drag.button.releasePointerCapture(drag.pointer);
    host.dataset["engineDragActive"] = "false";
  };
  function refresh() {
    frame = 0;
    if (active) return;
    const drawing = drawings.find(item => item.id === selected);
    const points = drawing && nativeDrawingAppearance(drawing,selected).editable ? drawing.points : [];
    for (const [index, button] of nodes) {
      if (!points[index]) {button.remove(); nodes.delete(index);}
    }
    points.forEach((point,index) => {
      let button = nodes.get(index);
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "veto-engine-anchor-handle";
        button.dataset["reviewAnchorHandle"] = String(index);
        button.setAttribute("aria-label","Drag drawing anchor " + (index + 1));
        button.tabIndex = -1; // The shared form remains the keyboard editing surface.
        button.addEventListener("pointerdown",event => {
          if (!event.isPrimary || event.button !== 0 || !selected || button!.hidden) return;
          event.preventDefault(); event.stopPropagation();
          const current = drawings.find(item => item.id === selected);
          if (!current?.points[index] || !nativeDrawingAppearance(current,selected).editable || current.points[index]!.anchorObserved === false) return;
          release();
          active = {pointer:event.pointerId,id:current.id,index,button:button!,start:local(event)};
          try{button!.setPointerCapture(event.pointerId);}catch{release();schedule();return;}
          host.dataset["engineDragActive"] = "true";
        });
        button.addEventListener("pointermove",event => {
          if (active?.pointer !== event.pointerId) return;
          event.preventDefault(); event.stopPropagation();
          const next = adapter.unproject(local(event));
          if (next) position(button!, local(event));
        });
        button.addEventListener("pointerup",event => {
          if (active?.pointer !== event.pointerId) return;
          event.preventDefault(); event.stopPropagation();
          const drag = active;
          const end = local(event);
          const next = adapter.unproject(end);
          release();
          if (next && drag && Math.hypot(end.x-drag.start.x,end.y-drag.start.y) >= 4) adapter.commit(drag.id,drag.index,next);
          schedule();
        });
        const cancel = () => { if (active?.button === button) {release(); schedule();} };
        button.addEventListener("click",event => {event.preventDefault();event.stopPropagation();});
        button.addEventListener("pointercancel",cancel);
        button.addEventListener("lostpointercapture",cancel);
        layer.append(button);
        nodes.set(index,button);
      }
      const pixel = point.anchorObserved === false ? null : adapter.project(point);
      button.hidden = !pixel || pixel.x < 12 || pixel.y < 12 || pixel.x > host.clientWidth - 12 || pixel.y > host.clientHeight - 12;
      if (pixel && !button.hidden) position(button,pixel);
    });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(refresh); }
  const observer = new ResizeObserver(schedule);
  observer.observe(host);
  const cancelEscape = (event: KeyboardEvent) => { if (active && event.key === "Escape") { release(); schedule(); } };
  window.addEventListener("keydown",cancelEscape);
  const cancelMultiple = (event: PointerEvent) => { if (active && !event.isPrimary) { release(); schedule(); } };
  host.addEventListener("pointerdown",cancelMultiple,true);
  host.addEventListener("pointerup",schedule,true);
  host.addEventListener("wheel",schedule,{passive:true});
  return {
    update(next: readonly ComparisonDrawing[], id: string | null) {
      const drag=active;
      if(drag){
        const previous=drawings.find(d=>d.id===drag.id),current=next.find(d=>d.id===drag.id);
        // Identical projection refreshes must not cancel a gesture; any
        // actual anchor/lock/selection change invalidates its captured state.
        if(id!==drag.id||!previous||!current||!nativeDrawingAppearance(current,id).editable||
          JSON.stringify(previous)!==JSON.stringify(current))release();
      }
      drawings = next; selected = id; schedule();
    },
    schedule,
    dispose() {
      release(); observer.disconnect();
      window.removeEventListener("keydown",cancelEscape);
      host.removeEventListener("pointerdown",cancelMultiple,true);
      host.removeEventListener("pointerup",schedule,true);
      host.removeEventListener("wheel",schedule);
      if (frame) cancelAnimationFrame(frame);
      layer.remove(); nodes.clear();
    },
  };
}
