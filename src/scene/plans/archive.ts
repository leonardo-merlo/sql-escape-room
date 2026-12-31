import { bin, binders, boxPile, chair, papers, plant, roundTable, scatter } from "../furniture";
import type { RoomKit, RoomPlan } from "../room-plan";

const STEP = 1.32;
const WALL_ROW = Array.from({ length: 6 }, (_, index): [number, number] => [-6.2 + index * STEP, -5]);
const ISLAND_ROW = Array.from({ length: 6 }, (_, index): [number, number] => [-4.9 + index * STEP, -1.7]);

/** Tall shelves over a row of drawers. The posts leave the drawers free. */
function shelvesOver(kit: RoomKit, places: [number, number][], levels: number, seed: number): void {
  const first = places[0];
  const last = places[places.length - 1];
  if (!first || !last) return;
  const width = last[0] - first[0] + STEP;
  const x = (first[0] + last[0]) / 2;
  const z = first[1];
  const top = 1.32 + levels * 0.58;
  for (const side of [-1, 1]) kit.matte.box([0.08, top, 0.86], [x + (side * width) / 2, top / 2, z], 0x5a3822);
  for (let level = 0; level <= levels; level++) {
    const y = 1.3 + level * 0.58;
    kit.matte.box([width, 0.06, 0.86], [x, y, z], 0x7b4a2f);
    if (level === levels) continue;
    for (let bay = 0; bay < places.length; bay++) {
      const center = first[0] + bay * STEP;
      const kind = scatter(seed + level * 11 + bay);
      if (kind < 0.62) binders(kit.matte, center, y + 0.03, z + 0.12, STEP - 0.16, seed + level * 101 + bay * 17);
      else if (kind < 0.86) {
        kit.matte.box([0.92, 0.4, 0.6], [center, y + 0.23, z], 0xb98a57);
        kit.matte.box([0.4, 0.16, 0.02], [center, y + 0.24, z + 0.31], 0xf4ead2);
      } else for (let pile = -1; pile <= 1; pile++) papers(kit.matte, center + pile * 0.36, y + 0.03, z + 0.1, seed + bay * 3 + pile, 9);
    }
  }
}

/** Long aisles of shelves, with the desk in a clearing. */
export const archivePlan: RoomPlan = {
  areas: [{ minX: -7.5, maxX: 7.5, minZ: -5.5, maxZ: 5.5 }],
  wall: 0x6f86a8,
  panel: 0x3b4a66,
  trim: 0xd9c9a3,
  floor: "wood",
  floorTint: 0xffffff,
  entry: null,
  exit: { side: "right", at: -3.4, kind: "stairs" },
  start: [-0.6, 4.2],
  items: [...WALL_ROW, ...ISLAND_ROW].map((at) => ({ at })),
  desk: [4.4, 1.6],
  table: { at: [-2.6, 2.3], height: 0.52, radius: 1.5 },
  board: { side: "left", at: 1.9 },
  windows: [{ side: "back", at: 3.9, width: 2.6 }],
  rug: { color: "#23535a", line: "#e0b872", at: [-2.6, 2.3], size: [4.4, 3.2] },
  furnish: (kit) => {
    shelvesOver(kit, WALL_ROW, 3, 5);
    shelvesOver(kit, ISLAND_ROW, 1, 47);
    // Rolling ladder that reaches the top of the wall shelves.
    const ladder = kit.metal.at(-2.9, 0, -4.12);
    for (const side of [-0.24, 0.24]) ladder.box([0.05, 3.1, 0.07], [side, 1.5, 0], 0xd9b56a, 0, [-0.16, 0, 0]);
    for (let step = 0; step < 8; step++) ladder.box([0.46, 0.05, 0.09], [0, 0.3 + step * 0.35, 0.2 - step * 0.056], 0xd9b56a);
    roundTable(kit, -2.6, 2.3);
    chair(kit, 6.35, 2.9, -0.7);
    chair(kit, -4.1, 3.1, 2.1, 0x5b3b2c);
    bin(kit, 2.6, 1.5);
    boxPile(kit, 6.8, -1.1, 3);
    boxPile(kit, 6.8, -0.1, 8);
    boxPile(kit, -6.9, 4.7, 21);
    boxPile(kit, -5.8, 4.9, 34);
    plant(kit, 6.8, 4.8);
    // Paper left behind on the floor.
    for (let index = 0; index < 9; index++) {
      kit.matte.box(
        [0.3, 0.012, 0.4],
        [-5.5 + scatter(index + 60) * 9, 0.02 + index * 0.001, -3.4 + scatter(index + 90) * 0.8 + (index % 3) * 2.9],
        0xf1e8d2,
        0,
        [0, scatter(index) * 3, 0],
      );
    }
  },
};
