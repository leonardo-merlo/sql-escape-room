import { bookcase, papers, pendant, plant, sofa } from "../furniture";
import type { RoomPlan } from "../room-plan";

const TABLE_X = -2.3;
const TABLE_Z = 0.9;

/** Long meeting table in front of a wall of security screens. */
export const boardPlan: RoomPlan = {
  areas: [{ minX: -8.4, maxX: 8.4, minZ: -4.8, maxZ: 4.8 }],
  wall: 0x7a4f3f,
  panel: 0x45291f,
  trim: 0xe0b872,
  floor: "parquet",
  floorTint: 0xffffff,
  entry: { side: "back", at: 6.4 },
  exit: { side: "right", at: 2.6, kind: "elevator" },
  start: [6.4, -3.4],
  items: [0, 1, 2, 3, 4, 5].map((index) => ({ at: [-7 + index * 1.78, -4.62], y: 1.22 })),
  desk: [4.4, 1.2],
  table: { at: [TABLE_X, TABLE_Z], height: 0.8, radius: 2.1 },
  board: { side: "left", at: 3.4 },
  windows: [{ side: "left", at: -0.7, width: 5.4 }],
  rug: { color: "#6b2230", line: "#e6bf73", at: [TABLE_X, TABLE_Z], size: [8, 4.6] },
  furnish: (kit) => {
    const { matte, metal, glow, block } = kit;
    // Console under the screens.
    matte.box([10.6, 0.72, 0.62], [-2.55, 0.36, -4.42], 0x5a3a2a, 0.03);
    matte.box([10.7, 0.06, 0.7], [-2.55, 0.75, -4.42], 0x2b1a13, 0.02);
    block(-2.55, -4.42, 10.6, 0.62);
    for (let key = 0; key < 24; key++) {
      glow.box([0.09, 0.02, 0.09], [-7.3 + key * 0.41, 0.79, -4.28 + (key % 2) * 0.14], [0x6fd8ff, 0xffb53d, 0x58e0a5, 0xff6a5a][key % 4] ?? 0x6fd8ff);
    }
    matte.box([10.7, 0.1, 0.1], [-2.55, 2.5, -4.74], 0x1b212e);
    matte.box([10.7, 0.1, 0.1], [-2.55, 1.14, -4.74], 0x1b212e);
    // Meeting table with leather chairs.
    matte.box([6, 0.12, 1.7], [TABLE_X, 0.74, TABLE_Z], 0x5b2f1f, 0.05);
    matte.box([5.4, 0.02, 1.2], [TABLE_X, 0.81, TABLE_Z], 0x74402b);
    for (const side of [-1, 1]) matte.box([0.5, 0.68, 1], [TABLE_X + side * 2, 0.34, TABLE_Z], 0x45291f, 0.03);
    block(TABLE_X, TABLE_Z, 6, 1.7);
    for (let seat = 0; seat < 4; seat++) {
      for (const side of [-1, 1]) {
        const x = TABLE_X - 2.2 + seat * 1.46;
        const z = TABLE_Z + side * 1.2;
        const part = matte.at(x, 0, z, side > 0 ? 0 : Math.PI);
        part.box([0.66, 0.14, 0.6], [0, 0.46, 0], 0x2f2430, 0.05);
        part.box([0.62, side > 0 ? 0.42 : 0.72, 0.12], [0, side > 0 ? 0.72 : 0.88, 0.27], 0x2f2430, 0.05);
        part.cylinder(0.05, 0.05, 0.4, [0, 0.2, 0], 0xb9a06a, [0, 0, 0], 8);
        block(x, z, 0.62, 0.6);
      }
      papers(matte, TABLE_X - 2.2 + seat * 1.46, 0.82, TABLE_Z + 0.5, seat * 9, 2);
    }
    metal.cylinder(0.1, 0.07, 0.3, [TABLE_X + 1.1, 0.97, TABLE_Z - 0.1], 0xc9d4e2, [0, 0, 0], 16);
    for (const x of [-1.8, 1.8]) pendant(kit, TABLE_X + x, TABLE_Z, 2.65, 0xe0b872);
    sofa(kit, 7.6, -0.7, -Math.PI / 2, 0x7e3540, 2);
    bookcase(kit, 4.1, -4.5, 2, 4, 23);
    plant(kit, -7.8, -3.3);
    plant(kit, 7.8, 4.2);
    plant(kit, 1.9, 4.2, 0.9);
    // Golden trophies over a low cabinet.
    matte.box([2.2, 0.7, 0.5], [-5.7, 0.35, 4.3], 0x5a3a2a, 0.03);
    block(-5.7, 4.3, 2.2, 0.5);
    for (let trophy = 0; trophy < 3; trophy++) {
      const x = -6.4 + trophy * 0.7;
      metal.cylinder(0.12, 0.05, 0.24, [x, 0.98, 4.3], 0xf0c969, [0, 0, 0], 16);
      metal.cylinder(0.09, 0.12, 0.12, [x, 0.77, 4.3], 0x3a2a22, [0, 0, 0], 16);
    }
  },
};
