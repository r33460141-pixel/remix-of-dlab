import * as THREE from "three";

// The X4 export mixes 10,000x arm vertices with metre-sized bones and invalid inverses.
// Repair only cloned arm meshes, leaving the correctly bound gun and source cache alone.
export function repairGunArms(mesh: THREE.SkinnedMesh) {
  mesh.geometry = mesh.geometry.clone();
  mesh.geometry.computeBoundingBox();
  const size = mesh.geometry.boundingBox?.getSize(new THREE.Vector3());
  if (!size || Math.max(size.x, size.y, size.z) < 100) return;
  mesh.geometry.scale(.0001, -.0001, .0001);
  mesh.geometry.applyMatrix4(mesh.matrixWorld.clone().invert());
  const index = mesh.geometry.index;
  if (index) for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, a);
  }
  mesh.geometry.computeVertexNormals();
  mesh.skeleton = new THREE.Skeleton(mesh.skeleton.bones, mesh.skeleton.bones.map(bone => bone.matrixWorld.clone().invert()));
  mesh.bind(mesh.skeleton, mesh.matrixWorld.clone());
  mesh.normalizeSkinWeights();
}

export function visibleBounds(root: THREE.Object3D) {
  const bounds = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverseVisible(o => { if (o instanceof THREE.Mesh) bounds.union(new THREE.Box3().setFromObject(o)); });
  return bounds;
}