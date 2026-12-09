import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";
import { SkeletonUtils } from "three-stdlib";
import playerAsset from "@/assets/models/player-animated.usdz.asset.json";
import clarkAsset from "@/assets/models/clark-restored.usdz.asset.json";
import { playerAnimation } from "./animation";
import type { Player } from "./rules";
import { isMesh } from "./viewmodel-rig";

export function AnimatedCharacter({ player }: { player?: Player }) {
  const source = useLoader(USDLoader, player ? playerAsset.url : clarkAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(source);
    // The player upload is an animation gallery: retain one complete rig, not eight characters.
    const remove: THREE.Object3D[] = [];
    clone.traverse(o => { if (/^skin[1-7]$/.test(o.name)) remove.push(o); });
    for (const object of remove) object.removeFromParent();
    clone.traverse(o => { if (isMesh(o)) {
      o.castShadow = true; o.frustumCulled = false;
      const copy = (material: THREE.Material) => {
        const m = material.clone();
        if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) { const surface = m as THREE.MeshStandardMaterial; surface.metalness = 0; surface.metalnessMap = null; surface.roughness = .8; }
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    } });
    const mixer = new THREE.AnimationMixer(clone);
    const sourceClip = source.animations[0];
    const action = sourceClip ? mixer.clipAction(sourceClip) : undefined;
    action?.play(); mixer.update(.01); clone.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(clone);
    const height = Math.max(bounds.max.y - bounds.min.y, .1);
    const wrapper = new THREE.Group(); wrapper.add(clone); wrapper.scale.setScalar((player ? 1.95 : 2.4) / height);
    const center = bounds.getCenter(new THREE.Vector3());
    // Move the wrapper's child parent, not the animated root: clips can overwrite root translations.
    const offset = new THREE.Group(); wrapper.remove(clone); wrapper.add(offset); offset.add(clone);
    offset.position.set(-center.x, -bounds.min.y, -center.z);
    const bones: THREE.Bone[] = [];
    clone.traverse(o => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });
    const normalized = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());
    const joints: { bone: THREE.Bone; axis: THREE.Vector3; side: number; arm: boolean; previous: THREE.Quaternion }[] = [];
    if (player) for (const side of [-1, 1]) for (const arm of [false, true]) {
      const target = new THREE.Vector3(side * (arm ? .2 : .12), arm ? 1.5 : .98, 0);
      const candidates = bones.filter(bone => normalized(bone).x * side > .03 && bone.children.some(child => (child as THREE.Bone).isBone && normalized(child).distanceTo(normalized(bone)) > .18));
      candidates.sort((a, b) => normalized(a).distanceToSquared(target) - normalized(b).distanceToSquared(target));
      const bone = candidates[0];
      if (bone) {
        const parentRotation = bone.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
        joints.push({ bone, side, arm, axis: new THREE.Vector3(1, 0, 0).applyQuaternion(parentRotation.invert()), previous: new THREE.Quaternion() });
      }
    }
    return { wrapper, mixer, action, joints };
  }, [source, !!player]);
  const blend = useRef(0);
  const phase = useRef(0);
  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, .05);
    if (player) {
      const state = playerAnimation(player.moving, player.sprint, player.crouch);
      blend.current = THREE.MathUtils.damp(blend.current, state.moving ? state.speed : 0, 9, dt);
      if (model.action) model.action.timeScale = blend.current;
      gl.domElement.parentElement?.setAttribute("data-player-animation", state.mode);
      gl.domElement.parentElement?.setAttribute("data-hazmat-ready", "1");
    }
    for (const joint of model.joints) joint.bone.quaternion.premultiply(joint.previous.clone().invert());
    model.mixer.update(dt);
    if (player) {
      phase.current += dt * (player.sprint ? 12 : 8);
      const swing = Math.sin(phase.current) * Math.min(blend.current, 1) * (player.sprint ? .6 : .38);
      for (const joint of model.joints) {
        joint.previous.setFromAxisAngle(joint.axis, swing * joint.side * (joint.arm ? -.7 : 1));
        joint.bone.quaternion.premultiply(joint.previous);
      }
    }
  });
  useEffect(() => () => { model.mixer.stopAllAction(); }, [model]);
  return <group name={player ? "uploaded-animated-player" : "uploaded-clark"} scale={player?.crouch ? [1, .72, 1] : [1, 1, 1]}><primitive object={model.wrapper} /></group>;
}