import { describe, expect, it } from "vitest";
import { AMMO_PACK, DESK_TOP, createSession, interact, visibleProp, dropPose, reload, stepReload, shoot, applySnapshot, snapshot, applyClaim, claim } from "@/backrooms/rules";

describe("Backrooms physical inventory", () => {
  it("rests all keys on desks without parkour", () => {
    const s = createSession();
    for (const p of s.props.filter(p => p.kind === "objective")) {
      expect(p.y).toBe(DESK_TOP + .045);
      expect(s.desks.some(d => d.x === p.x && d.z === p.z)).toBe(true);
    }
  });
  it("shows tabletop loot immediately and drawer loot only after opening", () => {
    const s = createSession(1, 1), d = s.desks[0];
    const top = s.props.find(p => p.id === "loot-0"), inside = s.props.find(p => p.id === "drawer-loot-0");
    if (!top || !inside) throw new Error("Missing loot");
    expect(visibleProp(s, top)).toBe(true); expect(visibleProp(s, inside)).toBe(false);
    s.body.x = d.x - .75; s.body.z = d.z + 1.7; interact(s);
    expect(s.opened).toContain("drawer-0");
    expect(visibleProp(s, inside)).toBe(true);
    expect(dropPose(s, top).y).toBe(DESK_TOP + .12);
    expect(dropPose(s, inside)).toEqual({ x: d.x - .75, y: .76, z: d.z + .65 });
  });
  it("rests later-level objectives on desk tops without intersecting the surface", () => {
    const s = createSession(1);
    for (const p of s.props.filter(p => p.kind === "objective")) {
      expect(p.y - .325).toBe(DESK_TOP);
      expect(s.desks.some(d => d.x === p.x && d.z === p.z)).toBe(true);
    }
  });
  it("each ammo pickup supplies exactly ten rounds and cannot be collected twice", () => {
    expect(AMMO_PACK).toBe(10);
    const s = createSession(1, 0), p = s.props.find(p => p.id === "loot-0");
    if (!p) throw new Error("Missing loot");
    s.props = [p]; s.body.x = p.x; s.body.z = p.z + .8;
    interact(s); expect(s.inv.ammo).toBe(10);
    interact(s); expect(s.inv.ammo).toBe(10);
  });
  it("reloading transfers reserve ammo into the magazine only when it finishes", () => {
    const s = createSession(); s.inv.gun = true; s.inv.ammo = 20;
    expect(reload(s)).toBe(true);
    expect(shoot(s, 0, 0).fired).toBe(false);
    stepReload(s, 1); expect(s.inv.loaded).toBe(0);
    stepReload(s, 2); expect(s.inv.loaded).toBe(10); expect(s.inv.ammo).toBe(10);
    expect(reload(s)).toBe(false);
    shoot(s, 0, 0); expect(s.inv.loaded).toBe(9);
    reload(s); stepReload(s, 3); expect(s.inv.loaded).toBe(10); expect(s.inv.ammo).toBe(9);
  });
  it("shares drawer openings and collected loot across snapshots and claims", () => {
    const host = createSession(1, 1), guest = createSession(1, 1);
    host.opened.push("drawer-0"); applySnapshot(guest, snapshot(host));
    const p = guest.props.find(p => p.id === "drawer-loot-0"); if (!p) throw new Error("Missing loot");
    expect(visibleProp(guest, p)).toBe(true);
    guest.props = [p]; guest.body.x = p.x; guest.body.z = p.z + .6; interact(guest); applyClaim(host, claim(guest));
    expect(host.collected).toContain(p.id);
  });
});
