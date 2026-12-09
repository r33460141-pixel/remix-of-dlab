import { describe, expect, it } from "vitest";
import { createSession, stepSession } from "@/backrooms/rules";
import { collides } from "@/game/sim";
import { INITIAL_HOTBAR } from "@/backrooms/inventory";

describe("solid Backrooms furniture", () => {
  it("blocks standing players at desk tops and lockers in all furnished levels", () => {
    for (const index of [0, 1, 2, 3, 4, 5, 6]) {
      const s = createSession(index), d = s.desks[0], l = s.lockers[0];
      expect(collides(s.vox, d.x, 0, d.z)).toBe(true);
      expect(collides(s.vox, l.x, 0, l.z)).toBe(true);
      expect(collides(s.vox, d.x, 1.175, d.z)).toBe(false);
    }
  });
  it("stops actual walking at a desk without blocking the approach", () => {
    const s = createSession(), d = s.desks[3];
    Object.assign(s.body, { x: d.x, y: 0, z: d.z + 3 });
    for (let i = 0; i < 50; i++) stepSession(s, { forward: 1, strafe: 0, yaw: 0, jump: false, crouch: false, sprint: true }, .05);
    expect(s.body.z).toBeCloseTo(d.z + .95, 2);
  });
  it("permits crouching under open desk space, but not through legs or drawers", () => {
    const s = createSession(), d = s.desks[0]; s.me.crouch = true;
    expect(collides(s.vox, d.x + .2, 0, d.z)).toBe(false);
    expect(collides(s.vox, d.x - .75, 0, d.z)).toBe(true);
    expect(collides(s.vox, d.x + 1, 0, d.z + .5)).toBe(true);
  });
  it("does not offer blocks in any hotbar slot", () => {
    expect(INITIAL_HOTBAR).toHaveLength(9);
    expect(INITIAL_HOTBAR).not.toContain("blocks");
  });
});
