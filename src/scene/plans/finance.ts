import * as THREE from "three";
import { bin, chair, copier, papers, plant, roundTable, scatter } from "../furniture";
import type { RoomPlan } from "../room-plan";

const VAULT_FRONT = -1.7;
const RING_X = -1.6;

/** Bank counter in front, and a vault at the back with its round door wide open. */
export const financePlan: RoomPlan = {
  areas: [
    { minX: -7.5, maxX: 7.5, minZ: VAULT_FRONT, maxZ: 5.5 },
    { minX: -7.5, maxX: 7.5, minZ: -5.5, maxZ: VAULT_FRONT },
  ],
  wall: 0x5f8577,
  panel: 0x2f4a44,
  trim: 0xe3cf9b,
  floor: "tile",
  floorTint: 0xe9efe2,
  entry: { side: "back", at: 5.5 },
  exit: { side: "right", at: 2.9, kind: "elevator" },
  start: [5.5, -4.4],
  items: [
    ...[0, 1, 2, 3, 4, 5].map((index) => ({ at: [-5.15 + index * 1.34, -5] as [number, number] })),
    { at: [-7, -4.1], faces: "right" },
    { at: [-7, -2.75], faces: "right" },
  ],
  desk: [2.6, 2],
  table: { at: [-3.2, 2.5], height: 0.52, radius: 1.5 },
  board: { side: "left", at: 3.4 },
  windows: [],
  rug: { color: "#2c3f63", line: "#d9b665", at: [-3.2, 2.5], size: [4.4, 3.2] },
  furnish: (kit) => {
    const { matte, metal, glow, block } = kit;
    // Steel lining of the vault, with rows of small deposit boxes over the safes.
    metal.box([10.1, 3.2, 0.06], [-2.45, 1.6, -5.46], 0x66717f);
    metal.box([0.06, 3.2, 3.8], [-7.46, 1.6, -3.6], 0x66717f);
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 18; column++) {
        const shade = scatter(row * 40 + column) > 0.5 ? 0x8b97a6 : 0x7a8694;
        metal.box([0.46, 0.36, 0.06], [-6.95 + column * 0.53, 1.62 + row * 0.42, -5.41], shade);
        metal.box([0.08, 0.05, 0.04], [-6.8 + column * 0.53, 1.62 + row * 0.42, -5.37], 0xe0c47f);
      }
      for (let column = 0; column < 6; column++) {
        metal.box([0.06, 0.36, 0.46], [-7.41, 1.62 + row * 0.42, -5 + column * 0.53], column % 2 ? 0x8b97a6 : 0x7a8694);
      }
    }
    metal.box([10.1, 0.02, 3.8], [-2.45, 0.012, -3.6], 0x55606e);
    glow.box([9.6, 0.03, 0.05], [-2.45, 0.03, VAULT_FRONT - 0.12], 0xffc860);
    // Low steel wall around the vault. The way in is the round frame, with its door swung open.
    const rail = (x: number, z: number, width: number, depth: number): void => {
      metal.box([width, 0.95, depth], [x, 0.48, z], 0x7c8896, 0.02);
      metal.box([width + 0.06, 0.07, depth + 0.06], [x, 0.98, z], 0xe3c67d);
      block(x, z, width, depth);
    };
    rail((-7.5 + RING_X - 1.5) / 2, VAULT_FRONT, RING_X - 1.5 + 7.5, 0.18);
    rail((RING_X + 1.5 + 2.6) / 2, VAULT_FRONT, 2.6 - RING_X - 1.5, 0.18);
    rail(2.6, (VAULT_FRONT - 5.5) / 2, 0.18, 3.8);
    metal.add(new THREE.TorusGeometry(1.45, 0.17, 14, 44), [RING_X, 1.4, VAULT_FRONT], 0xb9c3cf);
    const door = metal.at(RING_X + 1.62, 1.55, VAULT_FRONT + 1.4, Math.PI / 2);
    door.cylinder(1.34, 1.34, 0.3, [0, 0, 0], 0x7c8896, [Math.PI / 2, 0, 0], 44);
    door.cylinder(1, 1, 0.38, [0, 0, 0], 0x95a1ae, [Math.PI / 2, 0, 0], 44);
    door.add(new THREE.TorusGeometry(0.46, 0.05, 10, 32), [0, 0, 0.32], 0xe3c67d);
    for (let spoke = 0; spoke < 3; spoke++) door.box([1.05, 0.07, 0.07], [0, 0, 0.32], 0xe3c67d, 0, [0, 0, (spoke * Math.PI) / 3]);
    for (let bolt = 0; bolt < 10; bolt++) {
      const angle = (bolt * Math.PI) / 5;
      door.cylinder(0.08, 0.08, 0.12, [Math.cos(angle) * 1.18, Math.sin(angle) * 1.18, 0.18], 0xe3c67d, [Math.PI / 2, 0, 0], 12);
    }
    block(RING_X + 1.62, VAULT_FRONT + 1.4, 0.5, 2.7);
    // Teller counter with glass and a rope queue.
    for (let bar = 0; bar < 2; bar++) {
      const x = -6.2 + bar * 1.9;
      matte.box([1.8, 1, 0.5], [x, 0.5, 0.35], 0x2f4a44, 0.03);
      matte.box([1.86, 0.07, 0.62], [x, 1.03, 0.35], 0xe3cf9b, 0.02);
      metal.box([0.05, 0.75, 0.05], [x - 0.86, 1.43, 0.35], 0xd9b665);
      metal.box([0.05, 0.75, 0.05], [x + 0.86, 1.43, 0.35], 0xd9b665);
      metal.box([1.8, 0.05, 0.05], [x, 1.8, 0.35], 0xd9b665);
      block(x, 0.35, 1.9, 0.6);
    }
    papers(matte, -6.5, 1.07, 0.35, 12, 5);
    for (let coin = 0; coin < 5; coin++) metal.cylinder(0.07, 0.07, 0.06 + (coin % 3) * 0.07, [-4.7 + coin * 0.17, 1.1 + (coin % 3) * 0.035, 0.35], 0xf0c969, [0, 0, 0], 14);
    // Trolley with bundles of money, inside the vault.
    metal.box([1.1, 0.07, 0.6], [0.4, 0.5, -2.65], 0x9aa6ba);
    for (const x of [-0.48, 0.48]) for (const z of [-0.24, 0.24]) metal.box([0.05, 0.5, 0.05], [0.4 + x, 0.25, -2.65 + z], 0x9aa6ba);
    for (let bundle = 0; bundle < 11; bundle++) {
      matte.box([0.26, 0.09, 0.15], [0 + (bundle % 4) * 0.28, 0.58 + Math.floor(bundle / 8) * 0.1, -2.78 + (Math.floor(bundle / 4) % 2) * 0.22], 0x6fae7c, 0.01);
    }
    block(0.4, -2.65, 1.1, 0.6);
    roundTable(kit, -3.2, 2.5);
    copier(kit, 3.6, -5);
    chair(kit, 4.4, 3.4, -0.5);
    chair(kit, -4.8, 3.3, 2.1, 0x7c4a35);
    bin(kit, 0.8, 1.9);
    plant(kit, 7, 4.9);
    plant(kit, -6.9, 4.9);
  },
};
