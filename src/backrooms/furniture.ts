import { PLAYER_H, PLAYER_R, type Voxels } from "@/game/sim";

export const DESK_TOP = 1.175;
export const DRAWER_Y = .76;
export const DRAWER_X = -.75;
export const DRAWER_TRAVEL = .55;
export interface FurnitureBox { at: [number, number, number]; size: [number, number, number]; material: "wood" | "metal" }
export const TABLE_PARTS: FurnitureBox[] = [
  { at: [0, DESK_TOP - .075, 0], size: [2.4, .15, 1.3], material: "wood" },
  ...[-1, 1].flatMap(x => [-.5, .5].map(z => ({ at: [x, .5, z] as [number, number, number], size: [.12, 1, .12] as [number, number, number], material: "metal" as const }))),
  { at: [DRAWER_X, .5, -.05], size: [.65, 1, .95], material: "wood" },
];
export const LOCKER_PARTS: FurnitureBox[] = [
  { at: [0, 1.25, 0], size: [.9, 2.5, .65], material: "metal" },
  { at: [0, 1.25, .34], size: [.78, 2.35, .03], material: "wood" },
];
export function drawerParts(open: boolean): FurnitureBox[] {
  const z = .45 + (open ? DRAWER_TRAVEL : 0);
  return [
    { at: [DRAWER_X, .61, z - .35], size: [.6, .06, .7], material: "wood" },
    { at: [DRAWER_X, .77, z], size: [.65, .32, .06], material: "wood" },
    ...[-1, 1].map(side => ({ at: [DRAWER_X + side * .29, .75, z - .35] as [number, number, number], size: [.04, .26, .7] as [number, number, number], material: "wood" as const })),
  ];
}
export function overlapsFurniture(x: number, y: number, z: number, ox: number, oz: number, part: FurnitureBox, height = PLAYER_H) {
  const [px, py, pz] = part.at, [sx, sy, sz] = part.size;
  return x + PLAYER_R > ox + px - sx / 2 && x - PLAYER_R < ox + px + sx / 2 &&
    z + PLAYER_R > oz + pz - sz / 2 && z - PLAYER_R < oz + pz + sz / 2 &&
    y + height > py - sy / 2 && y < py + sy / 2;
}
export function voxelCollision(v: Voxels, x: number, y: number, z: number) {
  for (let bx = Math.floor(x - PLAYER_R); bx <= Math.floor(x + PLAYER_R - 1e-4); bx++)
    for (let by = Math.floor(y); by <= Math.floor(y + PLAYER_H - 1e-4); by++)
      for (let bz = Math.floor(z - PLAYER_R); bz <= Math.floor(z + PLAYER_R - 1e-4); bz++)
        if (v.get(bx, by, bz)) return true;
  return false;
}