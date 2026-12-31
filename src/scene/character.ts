import * as THREE from "three";
import { FallbackBody } from "./character-fallback";
import { loadModelBody } from "./character-model";
import type { CharacterBody, CharacterLook } from "./character-types";

export type { CharacterLook } from "./character-types";

const TURN_SPEED = 12;
/** Longer jumps between two frames are a change of floor, not a step. */
const LONGEST_STEP = 0.5;

export const PLAYER_LOOK: CharacterLook = {
  model: "player",
  skin: 0xe3a985,
  shirt: 0xf0a23c,
  trousers: 0x2c3550,
  hair: 0x2e1f1a,
  longHair: false,
  backpack: true,
};

export const MARTA_LOOK: CharacterLook = {
  model: "marta",
  skin: 0xb97f5d,
  shirt: 0x2f8f63,
  trousers: 0x3a3444,
  hair: 0x1f1714,
  longHair: true,
  backpack: false,
};

export class Character {
  readonly group = new THREE.Group();
  private body: CharacterBody | null = null;
  private readonly previous = new THREE.Vector3();

  constructor(look: CharacterLook) {
    const lantern = new THREE.PointLight(0xffd9a0, 6, 4.8, 1.8);
    lantern.position.set(0, 2.15, 0.75);
    this.group.add(lantern);
    void this.loadBody(look);
  }

  update(delta: number, direction: THREE.Vector3): void {
    const moving = direction.lengthSq() > 0;
    if (moving) {
      const target = Math.atan2(direction.x, direction.z);
      const turn = Math.atan2(Math.sin(target - this.group.rotation.y), Math.cos(target - this.group.rotation.y));
      this.group.rotation.y += turn * Math.min(1, delta * TURN_SPEED);
    }
    this.body?.update(delta, moving ? this.measureSpeed(delta) : 0);
    this.previous.copy(this.group.position);
  }

  /** The room moves the group before calling update, so the real speed comes from the distance covered. */
  private measureSpeed(delta: number): number {
    const step = this.group.position.distanceTo(this.previous);
    // Pushing against a wall still counts as walking, only slower.
    return Math.max(0.1, delta > 0 && step < LONGEST_STEP ? step / delta : 0);
  }

  /** The room works without the body; it shows up as soon as the file arrives. */
  private async loadBody(look: CharacterLook): Promise<void> {
    try {
      this.body = await loadModelBody(look);
    } catch (error) {
      console.warn(`The 3D model of "${look.model}" did not load; showing the simple figure.`, error);
      this.body = new FallbackBody(look);
    }
    this.group.add(this.body.group);
  }
}
