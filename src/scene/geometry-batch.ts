import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Triple = [number, number, number];

/** Joins many small shapes into one mesh, so a room full of furniture costs a single draw. */
export class GeometryBatch {
  constructor(
    private readonly parts: THREE.BufferGeometry[] = [],
    private readonly base = new THREE.Matrix4(),
  ) {}

  /** A view of the same batch whose origin is somewhere else, for furniture made of several parts. */
  at(x: number, y: number, z: number, turn = 0): GeometryBatch {
    const local = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
    return new GeometryBatch(this.parts, this.base.clone().multiply(local));
  }

  add(source: THREE.BufferGeometry, at: Triple, color: number, rotate: Triple = [0, 0, 0], scale: Triple = [1, 1, 1]): this {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.deleteAttribute("uv");
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate)),
      new THREE.Vector3(...scale),
    );
    geometry.applyMatrix4(matrix.premultiply(this.base));
    const { r, g, b } = new THREE.Color(color);
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) colors.set([r, g, b], index * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.parts.push(geometry);
    return this;
  }

  box(size: Triple, at: Triple, color: number, round = 0, rotate: Triple = [0, 0, 0]): this {
    return this.add(round > 0 ? new RoundedBoxGeometry(...size, 2, round) : new THREE.BoxGeometry(...size), at, color, rotate);
  }

  cylinder(top: number, bottom: number, height: number, at: Triple, color: number, rotate: Triple = [0, 0, 0], sides = 20): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, sides), at, color, rotate);
  }

  sphere(radius: number, at: Triple, color: number, scale: Triple = [1, 1, 1], rotate: Triple = [0, 0, 0]): this {
    return this.add(new THREE.SphereGeometry(radius, 14, 10), at, color, rotate, scale);
  }

  build(material: THREE.Material, shadows: "both" | "receive" | "none" = "both"): THREE.Mesh | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = shadows === "both";
    mesh.receiveShadow = shadows !== "none";
    return mesh;
  }
}

export function matte(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
}

export function metal(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.55 });
}

export function glowing(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ vertexColors: true });
}
