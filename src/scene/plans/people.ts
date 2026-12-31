import { chair, papers, plant, roundTable, sofa, waterCooler } from "../furniture";
import type { RoomPlan } from "../room-plan";

/** Reception on the left; changing room with the lockers at the back, on the right. */
export const peoplePlan: RoomPlan = {
  areas: [
    { minX: -7.5, maxX: 7.5, minZ: -0.4, maxZ: 5.5 },
    { minX: -1, maxX: 7.5, minZ: -5.5, maxZ: -0.4 },
  ],
  wall: 0xb09a80,
  panel: 0x6b4a48,
  trim: 0xf0dfbd,
  floor: "stone",
  floorTint: 0xf2dccb,
  entry: { side: "left", at: 4 },
  exit: { side: "front", at: 5.7, kind: "elevator" },
  start: [-5.4, 4],
  items: [
    ...[0, 1, 2, 3, 4, 5].map((index) => ({ at: [0.75 + index * 1.18, -5.03] as [number, number] })),
    ...[0, 1, 2].map((index) => ({ at: [-0.53, -3.75 + index * 1.18] as [number, number], faces: "right" as const })),
    ...[0, 1, 2].map((index) => ({ at: [3.3 + index * 1.18, -2.05] as [number, number] })),
  ],
  desk: [1.2, 2.2],
  table: { at: [-4.1, 1.9], height: 0.52, radius: 1.4 },
  board: { side: "back", at: -5.9 },
  windows: [],
  rug: { color: "#7a3f4c", line: "#f0cf9a", at: [-3.9, 1.9], size: [4, 2.8] },
  furnish: (kit) => {
    const { matte, metal, glow, block } = kit;
    // Reception counter around the computer, with a bell and a lit sign on the wall.
    matte.box([0.32, 1.08, 1.9], [-0.55, 0.54, 2.2], 0x8a5a3c, 0.04);
    matte.box([0.5, 0.07, 2.05], [-0.55, 1.1, 2.2], 0xf0dfbd, 0.02);
    block(-0.55, 2.2, 0.5, 2.05);
    metal.sphere(0.09, [-0.55, 1.16, 2.7], 0xf0c969, [1, 0.7, 1]);
    papers(matte, -0.55, 1.14, 1.7, 4, 6);
    matte.box([3.2, 0.62, 0.08], [-2.8, 2.45, -0.34], 0x6b4a48, 0.03);
    glow.box([2.6, 0.05, 0.02], [-2.8, 2.24, -0.29], 0xffd58a);
    for (let mark = 0; mark < 3; mark++) glow.box([0.5, 0.22, 0.02], [-3.6 + mark * 0.8, 2.52, -0.29], 0xffecc4);
    // Waiting room.
    for (let seat = 0; seat < 4; seat++) chair(kit, -4.2 + seat * 0.78, 0.22, Math.PI, 0x3f7f86);
    roundTable(kit, -4.1, 1.9);
    sofa(kit, -6.75, 2.05, Math.PI / 2, 0xb65f55, 2);
    plant(kit, -7, 0.35, 0.9);
    plant(kit, -1.7, 4.9);
    waterCooler(kit, 7, 1);
    chair(kit, 2.9, 3.1, -0.5);
    // Changing room: a bench, hooks with coats and a mirror.
    matte.box([2.6, 0.1, 0.5], [1.55, 0.48, -2.55], 0xb98a57, 0.03);
    for (const side of [-1, 1]) metal.box([0.08, 0.44, 0.42], [1.55 + side * 1.1, 0.22, -2.55], 0x8c97aa);
    block(1.55, -2.55, 2.6, 0.5);
    matte.box([0.42, 0.28, 0.3], [0.8, 0.67, -2.55], 0x3f78cf, 0.08);
    for (let towel = 0; towel < 2; towel++) matte.box([0.36, 0.1, 0.3], [2.3, 0.58 + towel * 0.1, -2.55], towel ? 0xf4ead2 : 0xe0a75c, 0.03);
    matte.box([3.6, 0.1, 0.8], [4.48, 2.1, -2.05], 0x5b4a45);
    for (let box = 0; box < 3; box++) matte.box([0.6, 0.34, 0.46], [3.4 + box * 1.1, 2.32, -2.05], box === 1 ? 0xa97b4a : 0xc49663);
  },
};
