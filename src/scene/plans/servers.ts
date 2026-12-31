import * as THREE from "three";
import type { GeometryBatch } from "../geometry-batch";
import { boxPile, chair, scatter, waterCooler } from "../furniture";
import type { RoomPlan } from "../room-plan";

const BACK_Z = -4.95;
const FRONT_Z = -1.75;
const BACK_RACKS = [-5.6, -3.3, -1, 1.3, 3.6];
const FRONT_RACKS = [-3.4, -1.1, 1.2];

/** Tower without a label, which only fills the aisle. */
function plainRack(matte: GeometryBatch, glow: GeometryBatch, x: number, z: number, seed: number): void {
  matte.box([1.02, 2.1, 0.86], [x, 1.05, z], 0x1a2232, 0.03);
  for (let row = 0; row < 9; row++) {
    matte.box([0.86, 0.15, 0.03], [x, 0.3 + row * 0.2, z + 0.43], 0x2b364c);
    for (let light = 0; light < 3; light++) {
      if (scatter(seed + row * 5 + light) > 0.5) glow.box([0.04, 0.04, 0.02], [x - 0.34 + light * 0.09, 0.3 + row * 0.2, z + 0.455], light ? 0x58e0a5 : 0x5fb8ff);
    }
  }
}

function cable(batch: GeometryBatch, points: [number, number, number][], color: number): void {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  batch.add(new THREE.TubeGeometry(curve, 40, 0.035, 7), [0, 0, 0], color);
}

/** Aisles of machines on a raised floor, with a camp bed hidden between the cables. */
export const serversPlan: RoomPlan = {
  areas: [{ minX: -7.5, maxX: 7.5, minZ: -5.5, maxZ: 5.5 }],
  wall: 0x4a5a78,
  panel: 0x232c40,
  trim: 0x8fa6c9,
  floor: "plates",
  floorTint: 0xd5e4ff,
  entry: { side: "left", at: 0.4 },
  exit: { side: "front", at: 4.9, kind: "garage" },
  start: [-6, 0.4],
  items: [...BACK_RACKS.map((x) => ({ at: [x, BACK_Z] as [number, number] })), ...FRONT_RACKS.map((x) => ({ at: [x, FRONT_Z] as [number, number] }))],
  desk: [1.6, 1.7],
  table: { at: [-5.4, 4.4], height: 0.55, radius: 1.2 },
  board: { side: "left", at: 3 },
  windows: [],
  rug: null,
  marta: [-2, 2.3],
  furnish: (kit) => {
    const { matte, metal, glow, block } = kit;
    BACK_RACKS.forEach((x, index) => {
      plainRack(matte, glow, x + 1.15, BACK_Z, index * 50);
      block(x + 1.15, BACK_Z, 1.05, 0.86);
    });
    FRONT_RACKS.slice(0, 2).forEach((x, index) => {
      plainRack(matte, glow, x + 1.15, FRONT_Z, 400 + index * 50);
      block(x + 1.15, FRONT_Z, 1.05, 0.86);
    });
    // Strips of light on the floor of each aisle and trays of cables overhead.
    for (const z of [-3.95, -0.75]) glow.box([z < -3 ? 11.4 : 5.8, 0.02, 0.06], [z < -3 ? -0.45 : -1.1, 0.015, z], 0x4fa8ff);
    metal.box([12.6, 0.06, 0.4], [-0.45, 2.75, BACK_Z], 0x6d7a92);
    metal.box([0.4, 0.06, 3.4], [4.75, 2.75, -3.3], 0x6d7a92);
    metal.box([6, 0.06, 0.4], [-1.1, 2.75, FRONT_Z], 0x6d7a92);
    for (let post = 0; post < 5; post++) matte.box([0.05, 0.62, 0.05], [-5.6 + post * 2.5, 2.42, BACK_Z], 0x4b5570);
    const colors = [0x3f78cf, 0xe6b04d, 0xcb4a41, 0x3f9f67];
    colors.forEach((color, index) => {
      const shift = index * 0.1;
      cable(matte, [[-6.4, 2.82, BACK_Z - 0.12 + shift], [-2, 2.82, BACK_Z - 0.14 + shift], [2, 2.82, BACK_Z - 0.1 + shift], [5.4, 2.82, BACK_Z - 0.12 + shift]], color);
      cable(matte, [[2.05, 0.05, FRONT_Z + shift], [2.7, 0.04, -0.7 + shift], [2.3, 0.04, 0.4], [2.2 + shift, 0.04, 1.2]], color);
    });
    // Cooling unit.
    matte.box([1.3, 1.9, 0.9], [6.6, 0.95, -4.9], 0xb9c4d4, 0.05);
    for (let fan = 0; fan < 2; fan++) metal.cylinder(0.34, 0.34, 0.05, [6.6, 0.55 + fan * 0.82, -4.44], 0x4a566c, [Math.PI / 2, 0, 0], 28);
    block(6.6, -4.9, 1.3, 0.9);
    // Where someone has been sleeping for days.
    matte.box([2.1, 0.12, 0.95], [-3.3, 0.36, 4.55], 0x4f6b52, 0.05);
    matte.box([1.25, 0.1, 1], [-2.95, 0.45, 4.55], 0xb65f55, 0.04);
    matte.box([0.42, 0.14, 0.62], [-4.05, 0.48, 4.55], 0xf0e6d0, 0.06);
    for (const x of [-0.95, 0.95]) metal.box([0.05, 0.34, 0.9], [-3.3 + x, 0.17, 4.55], 0x8c97aa);
    block(-3.3, 4.55, 2.1, 0.95);
    matte.box([0.95, 0.5, 0.8], [-5.4, 0.25, 4.4], 0xa97b4a, 0.02);
    metal.cylinder(0.08, 0.08, 0.32, [-5.7, 0.66, 4.2], 0x3f9f67, [0, 0, 0], 14);
    matte.cylinder(0.07, 0.06, 0.12, [-5.12, 0.56, 4.15], 0xf4ead2, [0, 0, 0], 14);
    block(-5.4, 4.4, 0.95, 0.8);
    waterCooler(kit, 7, 1);
    chair(kit, 3.35, 2.6, -0.5);
    boxPile(kit, 7, 2.3, 52);
    boxPile(kit, -6.9, -2.9, 57);
  },
};
