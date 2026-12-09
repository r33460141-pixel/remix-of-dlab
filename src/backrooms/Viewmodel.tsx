import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";
import pistolAsset from "@/assets/models/xiri-animated.glb.asset.json";
import fistsAsset from "@/assets/models/fists-restored.glb.asset.json";
import { colorToken } from "./materials";
import { FIST_WIDTH, GUN_CLIPS, locomotionClip } from "./animation";
import { addGunHands, isMesh, visibleBounds } from "./viewmodel-rig";
import type { Live } from "./Scene";
import { RELOAD_SECONDS } from "./rules";

function prepareMesh(o: THREE.Mesh, sleeves: boolean) {
  o.layers.set(1); o.frustumCulled = false;
  const copy = (original: THREE.Material) => {
    const material = original.clone(); material.depthTest = true; material.depthWrite = true;
    if (sleeves && (material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      const surface = material as THREE.MeshStandardMaterial;
      surface.map = null; surface.emissiveMap = null;
      surface.color.copy(colorToken("suit")); surface.metalness = 0; surface.roughness = .85;
    }
    return material;
  };
  o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
}
function transition(actions: Map<string, THREE.AnimationAction>, previous: string, next: string, once: boolean, restart: boolean) {
  if (next === previous && !restart) return;
  if (next !== previous) actions.get(previous)?.fadeOut(.08);
  const action = actions.get(next);
  if (!action) return;
  action.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  action.clampWhenFinished = once;
  action.fadeIn(.08).play();
}

function Pistol({ live }: { live: Live }) {
  const gltf = useGLTF(pistolAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    clone.updateMatrixWorld(true);
    let gun: THREE.Mesh | undefined;
    clone.traverse(o => {
      if (!isMesh(o)) return;
      const originals = Array.isArray(o.material) ? o.material : [o.material];
      const weapon = originals.some(m => m.name === "Level_1.004");
      if (weapon) gun = o;
      else o.visible = false;
      prepareMesh(o, false);
    });
    const mixer = new THREE.AnimationMixer(clone);
    const actions = new Map(gltf.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
    actions.get(GUN_CLIPS.idle)?.play(); mixer.update(.01); clone.updateMatrixWorld(true);
    addGunHands(clone, new THREE.MeshStandardMaterial({ color: colorToken("suit"), roughness: .85 }), new THREE.MeshStandardMaterial({ color: colorToken("metal"), roughness: .72 }));
    const bounds = new THREE.Box3().setFromObject(gun ?? clone);
    const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    const wrapper = new THREE.Group(), offset = new THREE.Group(); wrapper.add(offset); offset.add(clone);
    // Keep anatomical arm scale: the pistol is 23cm long, not a doubled 42cm prop.
    wrapper.scale.setScalar(.25 / Math.max(size.x, size.y, size.z));
    offset.position.copy(center).negate(); wrapper.rotation.y = Math.PI;
    wrapper.position.set(.14, -.19, -.48);
    return { wrapper, mixer, actions };
  }, [gltf]);
  const state = useRef({ clip: String(GUN_CLIPS.idle), shot: live.shot ?? 0, inspect: live.inspect ?? 0, once: "", left: 0 });
  useFrame(({ gl, camera }, delta) => {
    gl.domElement.parentElement?.setAttribute("data-pistol-ready", "1");
    if (live.paused) return;
    const dt = Math.min(delta, .05), nextShot = live.shot ?? 0, nextInspect = live.inspect ?? 0;
    let restart = false;
    state.current.left = Math.max(0, state.current.left - dt);
    if (state.current.shot !== nextShot || state.current.inspect !== nextInspect) {
      state.current.once = state.current.shot !== nextShot ? GUN_CLIPS.fire : GUN_CLIPS.inspect;
      state.current.shot = nextShot; state.current.inspect = nextInspect;
      state.current.left = model.actions.get(state.current.once)?.getClip().duration ?? .55;
      restart = true;
    }
    const reloading = live.session.inv.reloadLeft > 0;
    const clip = reloading ? GUN_CLIPS.reload : state.current.left > 0 ? state.current.once : locomotionClip(!!(live.controls.forward || live.controls.strafe), live.controls.sprint, !!live.aiming);
    transition(model.actions, state.current.clip, clip, reloading || state.current.left > 0, restart);
    if (reloading) {
      state.current.left = 0;
      const action = model.actions.get(GUN_CLIPS.reload);
      if (action) action.timeScale = action.getClip().duration / RELOAD_SECONDS;
    }
    state.current.clip = clip;
    gl.domElement.parentElement?.setAttribute("data-viewmodel-animation", clip);
    const blend = 1 - Math.exp(-dt * 16);
    const narrow = (camera as THREE.PerspectiveCamera).aspect < .8;
    model.wrapper.position.lerp(new THREE.Vector3(live.aiming ? .025 : narrow ? .055 : .14, live.aiming ? -.1 : -.19, live.aiming ? narrow ? -.5 : -.4 : narrow ? -.64 : -.48), blend);
    model.mixer.update(dt);
  });
  useEffect(() => () => { model.mixer.stopAllAction(); }, [model]);
  return <primitive object={model.wrapper} />;
}

function Fists({ live }: { live: Live }) {
  const gltf = useGLTF(fistsAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene), mixer = new THREE.AnimationMixer(clone);
    const actions = new Map(gltf.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
    clone.traverse(o => {
      if (!isMesh(o)) return;
      const originals = Array.isArray(o.material) ? o.material : [o.material];
      if (originals.some(m => m.name === "Skybox" || m.name === "Baked_Skybox")) { o.visible = false; return; }
      prepareMesh(o, originals.some(m => m.name === "Uniform"));
    });
    actions.get("rig|Idle")?.play(); mixer.update(.01); clone.updateMatrixWorld(true);
    const box = visibleBounds(clone), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const wrapper = new THREE.Group(), offset = new THREE.Group(); wrapper.add(offset); offset.add(clone);
    // Visible meshes alone set the scale, never the hidden skybox or distant rig controls.
    wrapper.scale.setScalar(FIST_WIDTH / Math.max(size.x, .1)); offset.position.copy(center).negate();
    wrapper.position.set(0, -.28, -.52); wrapper.rotation.y = Math.PI;
    return { wrapper, mixer, actions };
  }, [gltf]);
  const state = useRef({ clip: "rig|Idle", punch: live.punch ?? 0, inspect: live.inspect ?? 0, once: "", left: 0 });
  useFrame(({ gl, camera }, delta) => {
    gl.domElement.parentElement?.setAttribute("data-hand-ready", "1");
    model.wrapper.position.z = (camera as THREE.PerspectiveCamera).aspect < .8 ? -.7 : -.52;
    if (live.paused) return;
    const dt = Math.min(delta, .05), nextPunch = live.punch ?? 0, nextInspect = live.inspect ?? 0;
    let restart = false;
    state.current.left = Math.max(0, state.current.left - dt);
    if (state.current.punch !== nextPunch || state.current.inspect !== nextInspect) {
      const punch = state.current.punch !== nextPunch;
      state.current.punch = nextPunch; state.current.inspect = nextInspect;
      state.current.once = punch ? nextPunch % 2 ? "rig|Punch" : "rig|Punch_2" : "rig|Inspect";
      state.current.left = model.actions.get(state.current.once)?.getClip().duration ?? .7;
      restart = true;
    }
    const once = state.current.left > 0;
    const clip = once ? state.current.once : live.controls.forward || live.controls.strafe ? live.controls.sprint ? "rig|Run" : "rig|Walk" : "rig|Idle";
    transition(model.actions, state.current.clip, clip, once, restart);
    state.current.clip = clip;
    gl.domElement.parentElement?.setAttribute("data-viewmodel-animation", clip);
    model.mixer.update(dt);
  });
  useEffect(() => () => { model.mixer.stopAllAction(); }, [model]);
  return <primitive object={model.wrapper} />;
}

// Draw hands with real depth relationships, but after the world so walls cannot cut them off.
function ViewmodelPass() {
  useFrame(({ gl, scene, camera }) => {
    const mask = camera.layers.mask, background = scene.background, fog = scene.fog, autoClear = gl.autoClear;
    scene.traverse(o => { const light = o as THREE.Light & { isAmbientLight?: boolean; isHemisphereLight?: boolean; isDirectionalLight?: boolean }; if (light.isAmbientLight || light.isHemisphereLight || light.isDirectionalLight) o.layers.enable(1); });
    camera.layers.set(0); gl.autoClear = true; gl.render(scene, camera);
    gl.autoClear = false; gl.clearDepth(); scene.background = null; scene.fog = null;
    camera.layers.set(1); gl.render(scene, camera);
    camera.layers.mask = mask; scene.background = background; scene.fog = fog; gl.autoClear = autoClear;
  }, 1);
  return null;
}
export function Viewmodel({ live }: { live: Live }) {
  return <><ViewmodelPass />{live.session.inv.gun && !live.unarmed ? <Pistol live={live} /> : <Fists live={live} />}</>;
}

export function DroppedPistol() {
  const gltf = useGLTF(pistolAsset.url);
  const model = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene), mixer = new THREE.AnimationMixer(clone);
    mixer.clipAction(gltf.animations.find(c => c.name === GUN_CLIPS.idle) ?? new THREE.AnimationClip("empty", 0, [])).play();
    mixer.update(.01);
    let gun: THREE.Mesh | undefined;
    clone.traverse(o => {
      if (!isMesh(o)) return;
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      o.visible = materials.some(m => m.name === "Level_1.004");
      if (o.visible) gun = o;
    });
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gun ?? clone), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const wrapper = new THREE.Group(), offset = new THREE.Group(); wrapper.add(offset); offset.add(clone); offset.position.copy(center).negate();
    wrapper.scale.setScalar(.25 / Math.max(size.x, size.y, size.z)); wrapper.rotation.z = Math.PI / 2;
    return wrapper;
  }, [gltf]);
  return <primitive object={model} />;
}
