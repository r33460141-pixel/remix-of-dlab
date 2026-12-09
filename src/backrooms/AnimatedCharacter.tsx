import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";
import { SkeletonUtils } from "three-stdlib";
import playerAsset from "@/assets/models/player-animated.usdz.asset.json";
import clarkAsset from "@/assets/models/clark-restored.usdz.asset.json";
import { playerAnimation } from "./animation";
import type { Player } from "./rules";

export function AnimatedCharacter({ player }: { player?: Player }) {
  const source = useLoader(USDLoader, player ? playerAsset.url : clarkAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(source);
    // The player upload is an animation gallery: retain one complete rig, not eight characters.
    const remove: THREE.Object3D[] = [];
    clone.traverse(o => { if (/^skin[1-7]$/.test(o.name)) remove.push(o); });
    for (const object of remove) object.removeFromParent();
    clone.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.frustumCulled = false; } });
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
    return { wrapper, mixer, action };
  }, [source, !!player]);
  const blend = useRef(0);
  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, .05);
    if (player) {
      const state = playerAnimation(player.moving, player.sprint, player.crouch);
      blend.current = THREE.MathUtils.damp(blend.current, state.moving ? state.speed : 0, 9, dt);
      if (model.action) model.action.timeScale = blend.current;
      gl.domElement.parentElement?.setAttribute("data-player-animation", state.mode);
      gl.domElement.parentElement?.setAttribute("data-hazmat-ready", "1");
    }
    model.mixer.update(dt);
  });
  useEffect(() => () => { model.mixer.stopAllAction(); }, [model]);
  return <group name={player ? "uploaded-animated-player" : "uploaded-clark"} scale={player?.crouch ? [1, .72, 1] : [1, 1, 1]}><primitive object={model.wrapper} /></group>;
}