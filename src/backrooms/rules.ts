import { rng, SIZE, WALL_H } from "@/game/maze";
import { Voxels, stepBody, PLAYER_H, type Body } from "@/game/sim";
import { DESK_TOP, DRAWER_X, DRAWER_Y, TABLE_PARTS, LOCKER_PARTS, drawerParts, overlapsFurniture, voxelCollision } from "./furniture";
import { MAP_TRANSFORM } from "./map-data";
import { configureUploadedMap, MAP_START, MAP_KEY_SPOTS, MAP_LADDER, MAP_EXIT, VENT_FLOOR } from "./uploaded-map";

export const LEVEL_IDS = ["0", "1", "2", "3", "4.2", "37", "94", "!"] as const;
export type LevelId = typeof LEVEL_IDS[number];
export const PHASE_SECONDS = 60;
export const LEVELS = [
  { id: "0", name: "The Lobby", task: "Find 3 keys and 3 ladder rungs. Repair the ladder and walk through the vent to Level 1.", item: "Key", required: 3, theme: "office", entity: "Entity 3" },
  { id: "1", name: "Habitable Zone", task: "Restore power with 3 fuses, then open the service door.", item: "Fuse", required: 3, theme: "garage", entity: "Captain Clark-inspired" },
  { id: "2", name: "Pipe Dreams", task: "Close 3 steam valves, then reach the maintenance door.", item: "Valve", required: 3, theme: "pipes", entity: "Bacteria-inspired" },
  { id: "3", name: "Electrical Station", task: "Reset 4 breakers and find the emergency exit.", item: "Breaker", required: 4, theme: "electrical", entity: "Bacteria-inspired" },
  { id: "4.2", name: "Abandoned Offices", task: "Collect 3 access cards and unlock the stairwell.", item: "Access card", required: 3, theme: "offices", entity: "Captain Clark-inspired" },
  { id: "37", name: "Sublimity", task: "Drain 3 pools using the controls, then leave through the tiled arch.", item: "Pool control", required: 3, theme: "pools", entity: "Bacteria-inspired" },
  { id: "94", name: "Motion", task: "Find 3 house emblems before entering the distant house.", item: "Emblem", required: 3, theme: "hills", entity: "Captain Clark-inspired" },
  { id: "!", name: "Run for Your Life", task: "Keep running. Reach the exit before the entity catches you.", item: "", required: 0, theme: "run", entity: "Bacteria-inspired" },
] as const;
export const PHASES = [
  { name: "Quiet minute", info: "No character yet. Only noises and scares." },
  { name: "It hears you", info: "Lights go out every 30 s. Walk quietly or crouch." },
  { name: "It smells you", info: "It tracks sound and scent. Keep your distance." },
  { name: "Aggression", info: "It is faster and remembers you longer." },
  { name: "Full pursuit", info: "It hears, smells and sees you." },
  { name: "Mimic", info: "It looks like a player. Trust no one." },
] as const;
export const DESK_SURVIVAL = 0.75, PEEK_SECONDS = 3;
export const LURES = ["where are you?", "I found the exit, come to me", "help, it's right behind me", "wait for me", "over here, it's safe", "don't move, I'm coming to you"];
export interface Prop { id: string; kind: "objective" | "rung" | "ladder" | "exit" | Loot; x: number; y: number; z: number }
export interface Spot { x: number; z: number }
export interface Player { id: string; name: string; x: number; y: number; z: number; yaw: number; alive: boolean; hide: string | null; moving: boolean; sprint: boolean; crouch: boolean }
export interface Monster {
  x: number; z: number; yaw: number; active: boolean; state: "wander" | "hunt" | "peek" | "stun"; timer: number; tx: number; tz: number;
  memory: number; victim: string | null; disguise: string | null; passed: string[]; chatAt: number; cycle: number;
}
export type Loot = "gun" | "ammo";
export const AMMO_PACK = 10, MAGAZINE_SIZE = 10, RELOAD_SECONDS = 2.4;
export { DESK_TOP } from "./furniture";
export interface Inventory { gun: boolean; ammo: number; loaded: number; reloadLeft: number }
export type GameEvent = { type: "spawn" } | { type: "kill"; id: string } | { type: "found"; id: string } | { type: "missed"; id: string } | { type: "chat"; name: string; text: string } | { type: "scare" } | { type: "noise" };
export interface Session {
  index: number; seed: number; elapsed: number; collected: string[]; repaired: boolean; climbed: boolean;
  dead: boolean; complete: boolean; failed: boolean; body: Body; monster: Monster; props: Prop[]; vox: BackroomsVoxels;
  // Shared-world state. The host owns the character, the clock and the dead list.
  host: boolean; me: Player; others: Player[]; kills: string[]; hide: string | null;
  lockers: Spot[]; desks: Spot[]; opened: string[]; inv: Inventory;
  noises: { x: number; z: number; r: number }[]; events: GameEvent[]; rand: () => number; goal: { x: number; z: number } | null;
  scareAt: number; dropTimes: Record<string, number>;
}
export class BackroomsVoxels extends Voxels {
  size = SIZE;
  outdoor = false;
  override idx(x: number, y: number, z: number) { return ((y + 1) * this.size + z) * this.size + x; }
  override inside(x: number, y: number, z: number) { return x >= 0 && z >= 0 && x < this.size && z < this.size && y >= -1 && y <= WALL_H; }
  override get(x: number, y: number, z: number) {
    if (x < 0 || z < 0 || x >= this.size || z >= this.size) return 1;
    if (this.outdoor && y >= WALL_H) return 0;
    if (y < -1) return 0;
    return super.get(x, y, z);
  }
}
export function createSession(index = 0, seed = 1): Session {
  const v = new BackroomsVoxels(), r = rng(seed + index * 977), level = LEVELS[index];
  v.outdoor = level.theme === "hills";
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    v.set(x, -1, z, 1);
    if (!v.outdoor) v.set(x, WALL_H, z, 1);
    if (x === 0 || x === SIZE - 1 || z === 0 || z === SIZE - 1) for (let y = 0; y < WALL_H; y++) v.set(x, y, z, 1);
  }
  // Broad, connected liminal chambers; gaps alternate, never wrapping.
  if (level.theme !== "run" && level.theme !== "hills") {
    for (const z of [10, 21, 30]) {
      const gap = z === 21 ? 26 : 5;
      for (let x = 1; x < SIZE - 1; x++) if (x < gap || x > gap + 6)
        for (let y = 0; y < WALL_H; y++) v.set(x, y, z, 1);
    }
    for (const [x, z] of [[17, 5], [21, 15], [13, 26], [23, 34]])
      for (let y = 0; y < WALL_H; y++) { v.set(x, y, z, 1); v.set(x + 1, y, z, 1); }
  }
  const props: Prop[] = [];
  const locations = [[9, 5], [27, 17], [10, 27], [28, 33]];
  for (let i = 0; i < level.required; i++) {
    const [x, z] = locations[i];
    props.push({ id: `item-${i}`, kind: "objective", x: x + r() * 0.6, y: 0.8, z });
  }
  if (index === 0) {
    props.push({ id: "rung-0", kind: "rung", x: 8, y: 0.6, z: 7 }, { id: "rung-1", kind: "rung", x: 29, y: 0.6, z: 17 }, { id: "rung-2", kind: "rung", x: 12, y: 0.6, z: 27 });
    props.push({ id: "ladder", kind: "ladder", x: 34.5, y: 0, z: 35.5 });
  }
  if (level.theme === "run") {
    // A straight escape corridor with alternating obstacles and passable sides.
    for (let z = 1; z < SIZE - 1; z++) for (const x of [13, 23]) for (let y = 0; y < WALL_H; y++) v.set(x, y, z, 1);
    for (const [x, z] of [[15, 10], [19, 17], [15, 24], [19, 31]]) for (let dx = 0; dx < 3; dx++) v.set(x + dx, 0, z, 1);
  }
  props.push({ id: "exit", kind: "exit", x: index === 7 ? 18 : 34.5, y: index === 0 ? 3.1 : 0, z: 36.5 });
  const run = level.theme === "run", spots = (list: number[][]) => run ? [] : list.map(([x, z]) => ({ x, z }));
  const body = { x: index === 7 ? 18 : 7, y: 0, z: index === 7 ? 5 : 4, vy: 0, grounded: true };
  const mx = index === 7 ? 18 : 29, mz = index === 7 ? 1.5 : 28;
  const session: Session = { index, seed, elapsed: 0, collected: [], repaired: false, climbed: false, dead: false, complete: false, failed: false,
    body, props, vox: v,
    monster: { x: mx, z: mz, yaw: 0, active: run, state: run ? "hunt" : "wander", timer: 0, tx: mx, tz: mz, memory: 0, victim: null, disguise: null, passed: [], chatAt: 0, cycle: -1 },
    host: true, me: { id: "local", name: "You", x: body.x, y: 0, z: body.z, yaw: Math.PI, alive: true, hide: null, moving: false, sprint: false, crouch: false },
    others: [], kills: [], hide: null,
    lockers: spots([[4, 8], [31, 19], [5, 28], [20, 3], [30, 34]]), desks: spots([[13, 6], [31, 25], [21, 12], [8, 33]]),
    opened: [],
    inv: { gun: false, ammo: 0, loaded: 0, reloadLeft: 0 }, noises: [], events: [], rand: rng(seed * 31 + index + 7), goal: null,
    dropTimes: {}, scareAt: 10 + r() * 8 };
  if (index === 0) {
    v.size = MAP_TRANSFORM.size; v.data = new Uint8Array(v.size * v.size * (WALL_H + 2));
    configureUploadedMap(v);
    Object.assign(body, MAP_START); Object.assign(session.me, MAP_START);
    const keySpots = MAP_KEY_SPOTS;
    session.props = keySpots.map((p, i) => ({ ...p, id: `item-${i}`, kind: "objective", y: .8 }));
    session.props.push(...[{ x: 28, z: 190 }, { x: 48, z: 140 }, { x: 28, z: 100 }].map((p, i) => ({ ...p, id: `rung-${i}`, kind: "rung" as const, y: .6 })),
      { ...MAP_LADDER, id: "ladder", kind: "ladder", y: 0 }, { ...MAP_EXIT, id: "exit", kind: "exit", y: 3.1 });
    session.lockers = [{ x: 23, z: 170 }, { x: 43, z: 160 }, { x: 33, z: 100 }];
    session.desks = [{ x: 28, z: 200 }, { x: 48, z: 150 }, { x: 68, z: 100 }];
    session.desks.push(... [{ x: 50.5, z: 225 }, { x: 28, z: 180 }, { x: 58, z: 160 }, { x: 48, z: 130 }, { x: 68, z: 110 }, { x: 28, z: 90 }]);
    Object.assign(session.monster, { x: 28, z: 100 });
  }
  // Collectibles rest on table tops; no raised parkour objectives.
  for (const p of session.props) {
    if (p.kind !== "objective" && p.kind !== "rung") continue;
    session.desks.push({ x: p.x, z: p.z }); p.y = DESK_TOP + (p.kind === "rung" || index === 0 ? .045 : .325);
  }
  session.desks = session.desks.filter((d, i, list) => list.findIndex(other => other.x === d.x && other.z === d.z) === i);
  session.desks.forEach((d, i) => {
    session.props.push({ id: `loot-${i}`, kind: deskLoot(session, i), x: d.x + .65, y: DESK_TOP + .12, z: d.z });
    session.props.push({ id: `drawer-loot-${i}`, kind: "ammo", x: d.x + DRAWER_X, y: DRAWER_Y, z: d.z + .65 });
  });
  const baseCollision = v.collisionAt;
  v.collisionAt = (x, y, z) => {
    if (baseCollision ? baseCollision(x, y, z) : voxelCollision(v, x, y, z)) return true;
    const height = session.me.crouch ? .95 : PLAYER_H;
    if (session.lockers.some(d => LOCKER_PARTS.some(part => overlapsFurniture(x, y, z, d.x, d.z, part, height)))) return true;
    if (session.desks.some((d, i) => [...TABLE_PARTS, ...drawerParts(session.opened.includes(`drawer-${i}`))].some(part => overlapsFurniture(x, y, z, d.x, d.z, part, height)))) return true;
    if (level.theme === "hills" && [[5, 12], [25, 15], [8, 29]].some(([ox, oz]) => overlapsFurniture(x, y, z, ox, oz, { at: [0, 1.5, 0], size: [4, 3, 4], material: "wood" }, height))) return true;
    return false;
  };
  return session;
}
export function phaseAt(seconds: number) { return Math.min(5, Math.floor(Math.max(0, seconds) / PHASE_SECONDS)); }
// Lights flicker for a few seconds, then go out. From phase 1 that happens every 30 s.
export function lightState(seconds: number): "on" | "flicker" | "dark" {
  if (seconds < PHASE_SECONDS - 2.5) { const c = seconds % 20; return seconds > 10 && c > 14 && c < 15.2 ? "flicker" : "on"; }
  const c = (seconds - PHASE_SECONDS + 2.5) % 30;
  return c < 2.5 ? "flicker" : c < 5.5 ? "dark" : "on";
}
export function deskLoot(s: Session, i: number): Loot { return (["gun", "ammo"] as const)[(i + s.seed + s.index) % 2]; }
export function objectiveCount(s: Session) { return s.collected.filter((id) => id.startsWith("item-")).length; }
export function rungCount(s: Session) { return s.collected.filter((id) => id.startsWith("rung-")).length; }
export function canLeave(s: Session) {
  return objectiveCount(s) >= LEVELS[s.index].required && (s.index !== 0 || (s.repaired && s.climbed));
}
export function visibleProp(s: Session, p: Prop) {
  return !s.collected.includes(p.id) && (!p.id.startsWith("drawer-loot-") || s.opened.includes(p.id.replace("drawer-loot-", "drawer-")));
}
export function dropPose(s: Session, p: Prop) {
  if (!p.id.startsWith("drawer-loot-")) return { x: p.x, y: p.y, z: p.z };
  const d = s.desks[Number(p.id.slice(12))];
  return { x: d.x + DRAWER_X, y: DRAWER_Y, z: d.z + .65 };
}
export function nearby(s: Session) {
  return s.props.filter((p) => visibleProp(s, p)).find((p) => Math.hypot(p.x - s.body.x, p.z - s.body.z) < 2 && Math.abs(p.y - s.body.y) < 2);
}
const near = (list: Spot[], b: { x: number; z: number }, range: number) => list.findIndex((p) => Math.hypot(p.x - b.x, p.z - b.z) < range);
export function nearThing(s: Session): { kind: "locker" | "drawer"; i: number } | null {
  const l = near(s.lockers, s.body, 1.6); if (l >= 0) return { kind: "locker", i: l };
  const b = s.desks.findIndex(d => Math.hypot(d.x + DRAWER_X - s.body.x, d.z + .5 - s.body.z) < 1.6);
  return b >= 0 ? { kind: "drawer", i: b } : null;
}
export function interact(s: Session): string {
  if (s.dead) return "";
  if (s.hide?.startsWith("locker")) {
    const l = s.lockers[Number(s.hide.split(":")[1])];
    s.hide = null; s.body.x = l.x; s.body.z = l.z + 0.95; s.body.vx = s.body.vz = 0;
    return "You step out of the locker";
  }
  const p = nearby(s);
  if (!p) {
    const t = nearThing(s);
    if (!t) return "";
    if (t.kind === "locker") {
      const l = s.lockers[t.i];
      s.hide = `locker:${t.i}`; s.body.x = l.x; s.body.z = l.z; s.body.y = 0; s.body.vx = s.body.vz = s.body.vy = 0;
      return "Hidden in the locker. It cannot find you here";
    }
    const id = `drawer-${t.i}`;
    if (s.opened.includes(id)) return "This drawer is open";
    s.opened.push(id);
    return "Drawer opened";
  }
  if (p.kind === "gun" || p.kind === "ammo") {
    s.collected.push(p.id);
    if (p.kind === "gun") { s.inv.gun = true; s.inv.ammo += AMMO_PACK; return "Picked up pistol and 10-round pack"; }
    s.inv.ammo += AMMO_PACK; return "Picked up 10 rounds";
  }
  if (p.kind === "objective" || p.kind === "rung") {
    s.collected.push(p.id);
    return p.kind === "rung" ? "Ladder rung found" : `${LEVELS[s.index].item} ${objectiveCount(s)}/${LEVELS[s.index].required}`;
  }
  if (p.kind === "ladder") {
    if (!s.repaired) {
      if (rungCount(s) < 3 || objectiveCount(s) < 3) return "Find all keys and rungs first";
      s.repaired = true; return "Ladder repaired. Use it again to climb";
    }
    s.body.y = VENT_FLOOR; s.body.vy = 0; s.body.vx = s.body.vz = 0; s.body.grounded = true; s.body.x = p.x; s.body.z = p.z + .5; s.climbed = true;
    return "Walk through the vent";
  }
  if (!canLeave(s)) return LEVELS[s.index].task;
  s.complete = true;
  return s.index === 0 ? "Reality slips. Entering Level 1…" : "Level escaped";
}
const forward = (yaw: number, pitch = 0): [number, number, number] => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export function sees(v: Voxels, ax: number, az: number, bx: number, bz: number) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) if (v.get(Math.floor(ax + (bx - ax) * i / n), 1, Math.floor(az + (bz - az) * i / n))) return false;
  return true;
}
export function reload(s: Session) {
  if (s.dead || s.hide || !s.inv.gun || s.inv.reloadLeft > 0 || s.inv.loaded >= MAGAZINE_SIZE || s.inv.ammo <= 0) return false;
  s.inv.reloadLeft = RELOAD_SECONDS; return true;
}
export function stepReload(s: Session, dt: number) {
  if (s.inv.reloadLeft <= 0) return;
  s.inv.reloadLeft = Math.max(0, s.inv.reloadLeft - dt);
  if (s.inv.reloadLeft === 0) {
    const rounds = Math.min(MAGAZINE_SIZE - s.inv.loaded, s.inv.ammo);
    s.inv.loaded += rounds; s.inv.ammo -= rounds;
  }
}
// The pistol stuns, it never kills. Returns whether a round was fired and whether it hit.
export function shoot(s: Session, yaw: number, pitch: number) {
  if (s.dead || s.hide || !s.inv.gun || (s.inv.loaded <= 0 || s.inv.reloadLeft > 0)) return { fired: false, hit: false };
  s.inv.loaded--;
  const m = s.monster, [fx, , fz] = forward(yaw, pitch), dx = m.x - s.body.x, dz = m.z - s.body.z, along = dx * fx + dz * fz;
  const flat = Math.hypot(fx, fz) || 1, side = Math.abs(dx * fz - dz * fx) / flat;
  return { fired: true, hit: m.active && along > 0 && along / flat < 24 && side < 0.75 && sees(s.vox, s.body.x, s.body.z, m.x, m.z) };
}
export function stunMonster(s: Session, seconds: number) {
  const m = s.monster; if (!m.active) return;
  const remaining = m.state === "stun" ? m.timer : 0;
  m.state = "stun"; m.timer = Math.max(remaining, seconds); m.victim = null;
}
export function makeNoise(s: Session, x: number, z: number, r: number) { s.noises.push({ x, z, r }); }

function route(v: Voxels, sx: number, sz: number, tx: number, tz: number, through: boolean) {
  const SIZE = v instanceof BackroomsVoxels ? v.size : 38;
  const clamp = (n: number) => Math.max(1, Math.min(SIZE - 2, Math.floor(n)));
  const start = clamp(sz) * SIZE + clamp(sx), end = clamp(tz) * SIZE + clamp(tx);
  const prev = new Int32Array(SIZE * SIZE).fill(-1), queue = [start]; prev[start] = start;
  for (let n = 0; n < queue.length; n++) {
    const at = queue[n]; if (at === end) break;
    const x = at % SIZE, z = Math.floor(at / SIZE);
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, nz = z + dz, next = nz * SIZE + nx;
      if (nx < 1 || nz < 1 || nx >= SIZE-1 || nz >= SIZE-1 || prev[next] >= 0) continue;
      const b = v.get(nx, 0, nz); if (b && !(through && b === 2)) continue;
      prev[next] = at; queue.push(next);
    }
  }
  if (prev[end] < 0 || end === start) return null;
  let node = end; while (prev[node] !== start) node = prev[node];
  return { x: node % SIZE, z: Math.floor(node / SIZE) };
}
function spawnPoint(s: Session, players: Player[], min: number, max: number) {
  const SIZE = s.vox.size;
  for (let i = 0; i < 80; i++) {
    const x = 1 + Math.floor(s.rand() * (SIZE - 2)), z = 1 + Math.floor(s.rand() * (SIZE - 2));
    if (s.vox.get(x, 0, z) || s.vox.get(x, 1, z) || !s.vox.get(x, -1, z)) continue;
    const d = players.map((p) => Math.hypot(p.x - x - .5, p.z - z - .5));
    if (d.every((n) => n >= min) && (!d.length || d.some((n) => n <= max))) return { x: x + .5, z: z + .5 };
  }
  return null;
}
function kill(s: Session, p: Player, players: Player[]) {
  const m = s.monster;
  p.alive = false; s.kills.push(p.id); s.events.push({ type: "kill", id: p.id });
  // After a kill among several players it takes that player's shape.
  if (players.length > 1) { m.disguise = p.name; m.chatAt = s.elapsed + 8; }
  m.state = "stun"; m.timer = 3; m.victim = null;
}
// The character: only the host runs this. Lockers are always safe; a desk is a 75% roll.
export function stepWorld(s: Session, players: Player[], h: number) {
  const m = s.monster, run = s.index === 7, phase = phaseAt(s.elapsed), light = lightState(s.elapsed);
  for (const p of players) if (s.kills.includes(p.id)) p.alive = false;
  const alive = players.filter((p) => p.alive);
  if (!alive.length) { if (players.length) s.failed = true; return; }
  // The quiet minute still has distant noises and occasional corner scares,
  // but the character itself cannot exist until a dark phase.
  if (s.elapsed >= s.scareAt) {
    const corner = alive.some((p) => {
      const x = Math.floor(p.x), z = Math.floor(p.z);
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => s.vox.get(x + dx, 1, z + dz)).length >= 2;
    });
    s.events.push({ type: corner || s.rand() < .35 ? "scare" : "noise" });
    s.scareAt = s.elapsed + 14 + s.rand() * 18;
  }
  if (!m.active) {
    // It can only arrive while the lights are out.
    if (phase < 1 || light !== "dark") return;
    const at = spawnPoint(s, alive, 12, 99); if (!at) return;
    m.x = m.tx = at.x; m.z = m.tz = at.z; m.active = true; s.events.push({ type: "spawn" });
  }
  m.passed = m.passed.filter((id) => players.find((p) => p.id === id)?.hide?.startsWith("desk"));
  const dist = (p: { x: number; z: number }) => Math.hypot(p.x - m.x, p.z - m.z);
  if (phase >= 5 && !m.disguise) { m.disguise = alive[Math.floor(s.rand() * alive.length)].name; m.chatAt = s.elapsed + 6; }
  // Disguised, it only talks when nobody is close enough to another player to check.
  const apart = alive.every((a) => alive.every((b) => a === b || Math.hypot(a.x - b.x, a.z - b.z) > 10));
  if (m.disguise && apart && s.elapsed >= m.chatAt) {
    s.events.push({ type: "chat", name: m.disguise, text: LURES[Math.floor(s.rand() * LURES.length)] });
    m.chatAt = s.elapsed + 18 + s.rand() * 14;
  }
  if (m.state === "stun") { m.timer -= h; if (m.timer <= 0) { m.state = "wander"; m.timer = 0; } s.noises.length = 0; return; }
  if (m.state === "peek") {
    const v = alive.find((p) => p.id === m.victim);
    if (v && dist(v) < 2.6) {
      // It stops beside the desk, looks down slowly, then grabs.
      m.yaw = Math.atan2(v.x - m.x, v.z - m.z); m.timer -= h;
      if (m.timer <= 0) kill(s, v, players);
      return;
    }
    m.state = "hunt"; m.victim = null; if (v) { m.tx = v.x; m.tz = v.z; m.memory = 6; }
  }
  const boost = phase >= 3 ? 1.4 : 1;
  let best: Player | null = null, bd = Infinity;
  for (const p of alive) {
    if (p.hide?.startsWith("locker") || m.passed.includes(p.id)) continue;
    const d = dist(p), desk = !!p.hide;
    const hear = p.moving && !p.crouch ? (p.sprint ? 16 : 9) * boost : 0, smell = phase >= 2 ? 11 * boost : 0;
    const seen = phase >= 4 && !desk && d < 26 && sees(s.vox, m.x, m.z, p.x, p.z);
    if ((run || phase >= 5 || d < hear || d < smell || seen) && d < bd) { best = p; bd = d; }
  }
  const noise = s.noises.find((n) => dist(n) < n.r); s.noises.length = 0;
  const target = best ?? noise;
  if (target) { m.tx = target.x; m.tz = target.z; m.memory = phase >= 3 ? 10 : 6; m.state = "hunt"; }
  else if (m.state === "hunt") { m.memory -= h; if (m.memory <= 0 || Math.hypot(m.tx - m.x, m.tz - m.z) < .6) { m.state = "wander"; m.timer = 0; } }
  if (m.state === "wander") {
    const cycle = Math.floor((s.elapsed - PHASE_SECONDS + 2.5) / 30);
    if (light === "dark" && m.cycle !== cycle && alive.every((p) => dist(p) > 18)) {
      // Lights out: it may reappear somewhere closer.
      m.cycle = cycle; const at = spawnPoint(s, alive, 9, 16);
      if (at) { m.x = m.tx = at.x; m.z = m.tz = at.z; }
    }
    m.timer -= h;
    if (m.timer <= 0 || Math.hypot(m.tx - m.x, m.tz - m.z) < .6) { const at = spawnPoint(s, [], 0, 99); if (at) { m.tx = at.x; m.tz = at.z; } m.timer = 12; }
  }
  const speed = m.state === "wander" ? 1.5 : run ? 3.3 : phase >= 5 ? 5 : phase >= 3 ? 4.6 : 3.6;
  const next = route(s.vox, m.x, m.z, m.tx, m.tz, false);
  const gx = next ? next.x + .5 : m.tx, gz = next ? next.z + .5 : m.tz;
  const dx = gx - m.x, dz = gz - m.z, length = Math.hypot(dx, dz);
  if (length > .02) {
    const nx = m.x + dx / length * Math.min(length, speed * h), nz = m.z + dz / length * Math.min(length, speed * h);
    if (next || !s.vox.get(Math.floor(nx), 0, Math.floor(nz))) { m.x = nx; m.z = nz; }
    m.yaw = Math.atan2(dx, dz);
  }
  for (const p of alive) {
    const d = dist(p);
    if (p.hide?.startsWith("desk")) {
      if (m.state !== "hunt" || d > 1.8 || m.passed.includes(p.id)) continue;
      if (s.rand() < DESK_SURVIVAL) { m.passed.push(p.id); m.state = "wander"; m.timer = 0; s.events.push({ type: "missed", id: p.id }); }
      else { m.state = "peek"; m.victim = p.id; m.timer = PEEK_SECONDS; s.events.push({ type: "found", id: p.id }); }
      break;
    }
    if (!p.hide && d < .8 && p.y < 2) { kill(s, p, players); break; }
  }
  if (players.every((p) => !p.alive)) s.failed = true;
}
export interface Controls { forward: number; strafe: number; yaw: number; sprint: boolean; jump: boolean; crouch: boolean }
export function movement(c: Controls) {
  return { x: -Math.sin(c.yaw) * c.forward + Math.cos(c.yaw) * c.strafe, z: -Math.cos(c.yaw) * c.forward - Math.sin(c.yaw) * c.strafe };
}
function stepSelf(s: Session, c: Controls, h: number) {
  const m = s.hide?.startsWith("locker") ? { x: 0, z: 0 } : movement(c);
  s.me.crouch = c.crouch;
  // The vent shares ordinary movement, with exact raised-floor collision.
  if (s.hide?.startsWith("locker")) { /* standing still inside */ }
  else stepBody(s.vox, s.body, m.x * (c.crouch ? .45 : 1), m.z * (c.crouch ? .45 : 1), c.jump, h, c.sprint);
  if (s.body.y < -3) { Object.assign(s.body, s.index === 0 ? MAP_START : { x: 7, z: 11 }); s.body.y = 0; s.body.vy = 0; }
  if (s.index === 0 && s.climbed && Math.abs(s.body.x - MAP_EXIT.x) < .9 && s.body.z >= MAP_EXIT.z - .35 && canLeave(s)) s.complete = true;
  if (s.index > 0 && canLeave(s)) {
    const exit = s.props.find((p) => p.kind === "exit");
    if (exit && Math.hypot(exit.x - s.body.x, exit.z - s.body.z) < 1.1) s.complete = true;
  }
  if (s.index === 7 && s.body.z >= 35.5) s.complete = true;
  if (!s.hide?.startsWith("locker")) {
    const d = c.crouch && s.body.y < .5 ? s.desks.findIndex((k) => Math.abs(k.x - s.body.x) < 1.15 && Math.abs(k.z - s.body.z) < .65) : -1;
    s.hide = d >= 0 ? `desk:${d}` : null;
  }
  Object.assign(s.me, { x: s.body.x, y: s.body.y, z: s.body.z, yaw: c.yaw, hide: s.hide, moving: Math.hypot(m.x, m.z) > .1, sprint: c.sprint && !c.crouch, crouch: c.crouch });
}
export function stepSession(s: Session, c: Controls, dt: number) {
  if (s.complete || s.failed) return;
  const h = Math.min(dt, 0.05); s.elapsed += h; if (!s.dead) stepReload(s, h);
  if (!s.dead) stepSelf(s, c, h);
  s.me.alive = !s.dead;
  if (s.host) stepWorld(s, [s.me, ...s.others], h);
  else if (s.goal) { const m = s.monster, k = Math.min(1, h * 12); m.x += (s.goal.x - m.x) * k; m.z += (s.goal.z - m.z) * k; }
  if (s.kills.includes(s.me.id)) { s.dead = true; s.me.alive = false; s.hide = null; }
}
// What the host sends to everyone else, and how the others take it in.
export interface Snapshot { i: number; sd: number; e: number; m: Monster; c: string[]; o: string[]; r: boolean; k: string[]; done: boolean; failed: boolean }
export function snapshot(s: Session): Snapshot {
  return { i: s.index, sd: s.seed, e: s.elapsed, m: s.monster, c: s.collected, o: s.opened, r: s.repaired, k: s.kills, done: s.complete, failed: s.failed };
}
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
export function applySnapshot(s: Session, w: Snapshot) {
  if (w.i !== s.index || w.sd !== s.seed) return false;
  s.elapsed = w.e; s.collected = union(s.collected, w.c); s.opened = union(s.opened, w.o);
  s.repaired ||= w.r; s.kills = w.k; s.failed = w.failed; if (w.done) s.complete = true;
  const jump = !s.monster.active || Math.hypot(w.m.x - s.monster.x, w.m.z - s.monster.z) > 6;
  s.goal = { x: w.m.x, z: w.m.z };
  s.monster = { ...w.m, x: jump ? w.m.x : s.monster.x, z: jump ? w.m.z : s.monster.z };
  if (s.kills.includes(s.me.id)) { s.dead = true; s.me.alive = false; s.hide = null; }
  return true;
}
export interface Claim { c: string[]; o: string[]; r: boolean; done: boolean }
export function claim(s: Session): Claim { return { c: s.collected, o: s.opened, r: s.repaired, done: s.complete }; }
export function applyClaim(s: Session, k: Claim) {
  const known = new Set([...s.props.map((p) => p.id), ...s.desks.map((_, i) => `drawer-${i}`)]);
  s.collected = union(s.collected, k.c.filter((id) => known.has(id))); s.opened = union(s.opened, k.o.filter((id) => known.has(id)));
  s.repaired ||= !!k.r; if (k.done) s.complete = true;
}
