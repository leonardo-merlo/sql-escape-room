import { bin, bookcase, boxPile, chair, papers, plant, roundTable, scatter } from "../furniture";
import type { RoomKit, RoomPlan } from "../room-plan";

const ROWS = [-4.05, -0.75];
const COLUMNS = [-5.3, -2.95, -0.6, 1.75, 4.1];
const CUBICLE = 2.35;

function cubicle(kit: RoomKit, x: number, z: number, seed: number): void {
  const { matte, glow, block } = kit;
  const cloth = seed % 2 ? 0x8f7fae : 0x7f6f9e;
  matte.box([CUBICLE, 1.22, 0.08], [x, 0.61, z - 0.55], cloth);
  matte.box([CUBICLE, 0.05, 0.12], [x, 1.24, z - 0.55], 0xe6d3b5);
  for (const side of [-1, 1]) matte.box([0.07, 1.1, 1.15], [x + (side * CUBICLE) / 2, 0.55, z], cloth);
  matte.box([CUBICLE - 0.1, 0.07, 0.86], [x, 0.74, z - 0.06], 0xd8c3a0, 0.02);
  matte.box([0.07, 0.72, 0.8], [x - 1, 0.36, z - 0.06], 0x4b4260);
  matte.box([0.07, 0.72, 0.8], [x + 1, 0.36, z - 0.06], 0x4b4260);
  // Old computer on the left half; the right half belongs to the box of the case.
  matte.box([0.62, 0.42, 0.07], [x - 0.62, 1.08, z - 0.25], 0x262c3a, 0.02);
  matte.box([0.1, 0.16, 0.1], [x - 0.62, 0.84, z - 0.27], 0x262c3a);
  if (scatter(seed + 5) > 0.45) glow.box([0.54, 0.33, 0.01], [x - 0.62, 1.08, z - 0.21], scatter(seed) > 0.5 ? 0x2f6f8f : 0x355a4c);
  matte.box([0.5, 0.03, 0.17], [x - 0.62, 0.79, z + 0.08], 0xefe6d2, 0.01);
  for (let note = 0; note < 3; note++) {
    matte.box([0.16, 0.16, 0.01], [x + 0.2 + note * 0.26, 1.05 + scatter(seed + note) * 0.06, z - 0.5], [0xffe45c, 0xa9d8c4, 0xf3b7a0][note] ?? 0xffe45c);
  }
  block(x, z - 0.05, CUBICLE + 0.05, 1.1);
}

/** Open office with two rows of cubicles, a case box on each desk. */
export const auditPlan: RoomPlan = {
  areas: [{ minX: -7.8, maxX: 7.8, minZ: -5.2, maxZ: 5.2 }],
  wall: 0x7d6f93,
  panel: 0x443a58,
  trim: 0xe6d3b5,
  floor: "carpet",
  floorTint: 0xcfc2e6,
  entry: { side: "left", at: 3.7 },
  exit: { side: "front", at: 6.2, kind: "elevator" },
  start: [-5.9, 3.7],
  items: ROWS.flatMap((z) => COLUMNS.map((x) => ({ at: [x + 0.55, z] as [number, number], y: 0.78 }))),
  desk: [2, 2.7],
  table: { at: [-3.1, 2.9], height: 0.52, radius: 1.5 },
  board: { side: "left", at: -2.3 },
  windows: [
    { side: "back", at: -3.6, width: 3.6 },
    { side: "back", at: 1.8, width: 3.6 },
  ],
  rug: { color: "#3d2f55", line: "#cfae6d", at: [-3.1, 2.9], size: [4.2, 3] },
  furnish: (kit) => {
    ROWS.forEach((z, row) => {
      COLUMNS.forEach((x, column) => {
        cubicle(kit, x, z, row * 10 + column);
        if ((row + column) % 2 === 0) chair(kit, x - 0.65, z + 0.95, scatter(row + column) - 0.5, 0x4b4260);
      });
    });
    roundTable(kit, -3.1, 2.9);
    chair(kit, 3.8, 3.7, -0.6);
    bin(kit, 0.2, 2.6);
    bookcase(kit, 6.5, -4.9, 2, 3, 71);
    boxPile(kit, 7.2, -1.6, 11);
    boxPile(kit, 7.2, -0.6, 14);
    boxPile(kit, 6.9, 0.4, 19);
    plant(kit, -7.2, 4.8, 0.9);
    plant(kit, -7.3, 1.6, 0.9);
    for (let pile = 0; pile < 3; pile++) papers(kit.matte, 3.05 - pile * 0.02, 0.92 + pile * 0.1, 2.5, 30 + pile, 4);
  },
};
