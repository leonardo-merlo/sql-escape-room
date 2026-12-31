import type * as THREE from "three";

export interface CharacterLook {
  /** File name in public/models, without the extension. */
  model: "player" | "marta";
  // The colors below belong to the simple figure; the 3D model brings its own.
  skin: number;
  shirt: number;
  trousers: number;
  hair: number;
  longHair: boolean;
  backpack: boolean;
}

/** What is inside a Character: the 3D model or the simple figure. */
export interface CharacterBody {
  readonly group: THREE.Object3D;
  /** `speed` in meters per second; 0 means standing still. */
  update(delta: number, speed: number): void;
}
