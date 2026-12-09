import * as THREE from "three";

export const ARM_LENGTH_SCALE = .8, ARM_THICKNESS_SCALE = 1.15;

// Loader objects can cross Three entry points; feature flags work across that boundary.
export function isMesh(object: THREE.Object3D): object is THREE.Mesh {
  return (object as THREE.Mesh).isMesh === true;
}
export function isSkinnedMesh(object: THREE.Object3D): object is THREE.SkinnedMesh {
  return (object as THREE.SkinnedMesh).isSkinnedMesh === true;
}
export function visibleBounds(root: THREE.Object3D) {
  const bounds = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverseVisible(o => { if (isMesh(o)) bounds.union(new THREE.Box3().setFromObject(o)); });
  return bounds;
}

// The uploaded X4 arm skin has corrupt vertices and bind matrices. Smooth gloves
// attached to its original bones retain the authored grip without stretching skin.
export function boneSegment(from: THREE.Object3D, to: THREE.Object3D, radius: number, material: THREE.Material) {
  const end = from.worldToLocal(to.getWorldPosition(new THREE.Vector3()));
  const length = end.length();
  if (length < .002 || length > .4) return null;
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(.001, length - radius * 2), 4, 10), material);
  mesh.position.copy(end).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.normalize());
  mesh.layers.set(1); mesh.frustumCulled = false;
  from.add(mesh);
  return mesh;
}
export function addGunHands(root: THREE.Object3D, sleeve: THREE.Material, glove: THREE.Material) {
  root.updateMatrixWorld(true);
  const bones: THREE.Object3D[] = [];
  root.traverse(o => { if ((o as THREE.Bone).isBone) bones.push(o); });
  const find = (prefix: string) => bones.find(b => b.name.startsWith(prefix));
  for (const side of ["l", "r"]) {
    const upper = find(`upperarm_${side}_`), lower = find(`lowerarm_${side}_`), hand = find(`hand_${side}_`);
    if (upper && lower) boneSegment(upper, lower, .043 * ARM_THICKNESS_SCALE, sleeve);
    if (lower && hand) {
      const segment = boneSegment(lower, hand, .036 * ARM_THICKNESS_SCALE, sleeve);
      if (segment) {
        segment.scale.y = ARM_LENGTH_SCALE;
        segment.position.multiplyScalar(2 - ARM_LENGTH_SCALE);
      }
    }
    if (!hand) continue;
    const middle = find(`middle_01_${side}_`);
    if (middle) {
      const end = hand.worldToLocal(middle.getWorldPosition(new THREE.Vector3()));
      const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), glove);
      palm.position.copy(end).multiplyScalar(.46);
      palm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().normalize());
      palm.scale.set(.035, Math.max(.035, end.length() * .63), .017);
      palm.layers.set(1); palm.frustumCulled = false; hand.add(palm);
    }
    for (const finger of ["thumb", "index", "middle", "ring", "pinky"]) {
      for (let joint = 1; joint <= 3; joint++) {
        const start = find(`${finger}_0${joint}_${side}_`);
        const next = find(`${finger}_0${joint + 1}_${side}_`);
        if (start && next) boneSegment(start, next, finger === "thumb" ? .009 : .0075, glove);
        else if (start && joint === 3) {
          const tip = new THREE.Mesh(new THREE.SphereGeometry(.008, 10, 8), glove);
          tip.layers.set(1); tip.frustumCulled = false; start.add(tip);
        }
      }
    }
  }
}
