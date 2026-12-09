import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GUN_CLIPS, locomotionClip, playerAnimation } from "@/backrooms/animation";
import { repairGunArms, visibleBounds } from "@/backrooms/viewmodel-rig";

describe("Backrooms supplied animations", () => {
  it("uses walking and running motion for moving players, not stationary players", () => {
    expect(playerAnimation(false, false, false).mode).toBe("idle");
    expect(playerAnimation(true, false, false).mode).toBe("walk");
    expect(playerAnimation(true, true, false).mode).toBe("run");
    expect(playerAnimation(true, true, true).speed).toBeLessThan(playerAnimation(true, false, false).speed);
  });
  it("keeps the gun steady while aiming instead of playing the sprint animation", () => {
    expect(locomotionClip(true, true, true)).toBe(GUN_CLIPS.walk);
    expect(locomotionClip(true, true, false)).toBe(GUN_CLIPS.run);
    expect(locomotionClip(false, false, false)).toBe(GUN_CLIPS.idle);
  });
  it("does not size the fists from the hidden skybox", () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(.5, .2, .4)));
    const skybox = new THREE.Mesh(new THREE.BoxGeometry(50, 50, 50)); skybox.visible = false; root.add(skybox);
    expect(visibleBounds(root).getSize(new THREE.Vector3()).x).toBeCloseTo(.5);
  });
  it("repairs malformed arm units without changing the source geometry or gun skeleton", () => {
    const geometry = new THREE.BoxGeometry(4000, 5000, 2000), count = geometry.attributes.position.count;
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
    const weights = new Float32Array(count * 4); for (let i = 0; i < count; i++) weights[i * 4] = 1;
    geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
    const bone = new THREE.Bone(), skeleton = new THREE.Skeleton([bone]);
    const mesh = new THREE.SkinnedMesh(geometry); mesh.add(bone); mesh.bind(skeleton); mesh.updateMatrixWorld(true);
    repairGunArms(mesh);
    expect(mesh.geometry).not.toBe(geometry);
    expect(mesh.skeleton).not.toBe(skeleton);
    expect(visibleBounds(mesh).getSize(new THREE.Vector3()).x).toBeCloseTo(.4);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.getSize(new THREE.Vector3()).x).toBe(4000);
  });
});