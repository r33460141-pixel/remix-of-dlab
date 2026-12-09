import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";
import mapAsset from "@/assets/models/lobby-restored.glb.asset.json";
import { AnimatedCharacter } from "./AnimatedCharacter";
import { MAP_TRANSFORM } from "./map-data";
import { lightState, type Player, type Session } from "./rules";
import { MAP_LADDER, MAP_EXIT, VENT_FLOOR } from "./uploaded-map";

export function ImportedMap({ session }: { session: Session }) {
  const { scene } = useGLTF(mapAsset.url);
  const clone = useMemo(() => {
    const c = scene.clone(true);
    const materials: { material: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial; color: THREE.Color }[] = [];
    c.traverse((o) => { if (o instanceof THREE.Mesh) {
      o.receiveShadow = true;
      const copy = (m: THREE.Material) => {
        const material = m.clone();
        if (/wall|ceiling/i.test(m.name)) {
          material.onBeforeCompile = (shader) => {
            shader.vertexShader = "varying vec3 brWorldPosition;\n" + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", "brWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
            shader.fragmentShader = "varying vec3 brWorldPosition;\n" + shader.fragmentShader;
            shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\nif (abs(brWorldPosition.x - ${MAP_LADDER.x.toFixed(4)}) < 1.1 && brWorldPosition.z >= ${(MAP_LADDER.z - .5).toFixed(4)} && brWorldPosition.z <= ${(MAP_EXIT.z + 1).toFixed(4)} && brWorldPosition.y > ${VENT_FLOOR.toFixed(4)}) discard;`);
          };
          material.customProgramCacheKey = () => "backrooms-vent-opening";
        }
        if (material instanceof THREE.MeshBasicMaterial || material instanceof THREE.MeshStandardMaterial) materials.push({ material, color: material.color.clone() });
        return material;
      };
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    } });
    return { scene: c, materials };
  }, [scene]);
  useFrame(({ gl }) => {
    gl.domElement.parentElement?.setAttribute("data-scene-ready", "1");
    const state = lightState(session.elapsed), lit = state === "on" || (state === "flicker" && Math.floor(session.elapsed * 14) % 2 === 0);
    for (const { material, color } of clone.materials) material.color.copy(color).multiplyScalar(lit ? 1 : .08);
  });
  return <group name="uploaded-backrooms-map" position={MAP_TRANSFORM.position} scale={MAP_TRANSFORM.scale}><primitive object={clone.scene} /></group>;
}

export function HazmatAvatar({ player }: { player: Player }) {
  return <AnimatedCharacter player={player} />;
}