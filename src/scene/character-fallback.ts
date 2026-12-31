import * as THREE from "three";
import type { CharacterBody, CharacterLook } from "./character-types";

function part(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  mesh.castShadow = true;
  return mesh;
}

function limb(radius: number, length: number, color: number): THREE.Group {
  const pivot = new THREE.Group();
  const mesh = part(new THREE.CapsuleGeometry(radius, length, 6, 12), color);
  mesh.position.y = -(length / 2 + radius * 0.6);
  pivot.add(mesh);
  return pivot;
}

/** Simple figure made of basic shapes. Only shows up when the 3D model cannot be loaded. */
export class FallbackBody implements CharacterBody {
  readonly group = new THREE.Group();
  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly leftLeg: THREE.Group;
  private readonly rightLeg: THREE.Group;
  private stride = 0;
  private clock = 0;

  constructor(look: CharacterLook) {
    this.leftArm = limb(0.075, 0.32, look.shirt);
    this.rightArm = limb(0.075, 0.32, look.shirt);
    this.leftLeg = limb(0.095, 0.32, look.trousers);
    this.rightLeg = limb(0.095, 0.32, look.trousers);
    const torso = part(new THREE.CapsuleGeometry(0.21, 0.3, 8, 18), look.shirt);
    torso.position.y = 0.86;
    const head = part(new THREE.SphereGeometry(0.23, 24, 18), look.skin);
    head.position.y = 1.42;
    const hair = part(new THREE.SphereGeometry(0.245, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), look.hair);
    hair.position.set(0, 1.46, -0.025);
    hair.rotation.x = -0.28;
    for (const side of [-1, 1]) {
      const eye = part(new THREE.SphereGeometry(0.028, 10, 8), 0x1b1b22);
      eye.position.set(side * 0.08, 1.42, 0.212);
      this.group.add(eye);
    }
    if (look.longHair) {
      const back = part(new THREE.CapsuleGeometry(0.17, 0.26, 6, 14), look.hair);
      back.position.set(0, 1.24, -0.13);
      this.group.add(back);
    }
    if (look.backpack) {
      const backpack = part(new THREE.BoxGeometry(0.3, 0.36, 0.16), 0x7a3b3b);
      backpack.position.set(0, 0.92, -0.24);
      this.group.add(backpack);
    }
    this.leftArm.position.set(-0.27, 1.08, 0);
    this.rightArm.position.set(0.27, 1.08, 0);
    this.leftArm.rotation.z = -0.12;
    this.rightArm.rotation.z = 0.12;
    this.leftLeg.position.set(-0.11, 0.56, 0);
    this.rightLeg.position.set(0.11, 0.56, 0);
    this.group.add(torso, head, hair, this.leftArm, this.rightArm, this.leftLeg, this.rightLeg);
  }

  update(delta: number, speed: number): void {
    const moving = speed > 0;
    this.clock += delta;
    if (moving) this.stride += delta * 10;
    const swing = moving ? Math.sin(this.stride) * 0.7 : 0;
    const ease = Math.min(1, delta * 14);
    this.leftLeg.rotation.x += (swing - this.leftLeg.rotation.x) * ease;
    this.rightLeg.rotation.x += (-swing - this.rightLeg.rotation.x) * ease;
    this.leftArm.rotation.x += (-swing - this.leftArm.rotation.x) * ease;
    this.rightArm.rotation.x += (swing - this.rightArm.rotation.x) * ease;
    this.group.position.y = moving ? Math.abs(Math.sin(this.stride)) * 0.04 : Math.sin(this.clock * 2) * 0.01;
  }
}
