/**
 * Hit testing is based on canvas-local CSS coordinates, not bitmap pixel density.
 * Every visible decorative light is a doorway to an editorial mind, not a real user.
 */
export type OrbTapNode = { x: number; y: number; z: number; id: string };
export type OrbTapOptions = {
  x: number; y: number; cx: number; cy: number; radius: number;
  personal: OrbTapNode | null;
  featured: readonly OrbTapNode[];
  decorative: readonly OrbTapNode[];
  coarsePointer: boolean;
};

export function resolveOrbTap({
  x, y, cx, cy, radius, personal, featured, decorative, coarsePointer,
}: OrbTapOptions): string | null {
  const minVisibleDepth = -0.12;
  const distance = (node: OrbTapNode) => Math.hypot(x-node.x,y-node.y);
  const personalRadius = coarsePointer ? 47 : 32;
  if(personal && personal.z > minVisibleDepth && distance(personal) <= personalRadius) return personal.id;

  const closest = (nodes: readonly OrbTapNode[], maxDistance: number) => {
    let chosen: OrbTapNode | null = null;
    let nearestDistance = maxDistance;
    for(const node of nodes){
      if(node.z <= minVisibleDepth) continue;
      const d=distance(node);
      if(d <= nearestDistance){nearestDistance=d;chosen=node;}
    }
    return chosen;
  };

  // Named nodes take precedence where particles overlap.
  const hero = closest(featured,coarsePointer?52:35);
  if(hero)return hero.id;

  // IMPORTANT: the starfield is visually continuous. Don't leave 280 apparent
  // lights inert just because they aren't one of the 12 highlighted editorial nodes.
  const light=closest(decorative,coarsePointer?40:27);
  if(light)return light.id;

  // A tap on the illuminated surface should still be meaningful on mobile,
  // even if a moving point shifted between pointerdown and pointerup.
  const inside=Math.hypot(x-cx,y-cy) < radius*.91;
  if(inside){
    const nearest=closest(featured,radius*3);
    if(nearest)return nearest.id;
  }
  return null;
}
