import type { GeometryBatch } from "./geometry-batch";
import type { RoomKit } from "./room-plan";

const WOOD = 0x7b4a2f;
const DARK_WOOD = 0x6a3e26;
const INK = 0x262c3a;
const CARDBOARD = [0xb98a57, 0xa97b4a, 0xc49663];
const SPINES = [0xcb4a41, 0x3f78cf, 0xe6b04d, 0x3f9f67, 0x8059b8, 0xd9d1bd, 0x2f6f78];

/** Stable "random" number from 0 to 1, so the room looks the same every time. */
export function scatter(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function pick(colors: number[], seed: number): number {
  return colors[Math.floor(scatter(seed) * colors.length)] ?? WOOD;
}

export function plant({ matte, block }: RoomKit, x: number, z: number, size = 1): void {
  const pot = matte.at(x, 0, z);
  pot.cylinder(0.3 * size, 0.22 * size, 0.48 * size, [0, 0.24 * size, 0], 0xc9693e);
  for (let index = 0; index < 13; index++) {
    const angle = index * 2.4;
    const spread = (0.14 + (index % 3) * 0.08) * size;
    pot.sphere(
      0.2 * size,
      [Math.cos(angle) * spread, (0.78 + (index % 5) * 0.12) * size, Math.sin(angle) * spread],
      index % 3 === 0 ? 0x4f9f62 : 0x3f8a55,
      [0.5, 1.7, 0.28],
      [Math.sin(angle) * 0.6, -angle, -Math.cos(angle) * 0.6],
    );
  }
  block(x, z, 0.6 * size, 0.6 * size);
}

/** Office chair. With no turn, its back is on the side of the camera. */
export function chair({ matte, block }: RoomKit, x: number, z: number, turn = 0, color = 0x35506b): void {
  const part = matte.at(x, 0, z, turn);
  part.box([0.6, 0.12, 0.6], [0, 0.5, 0], color, 0.05);
  part.box([0.56, 0.62, 0.1], [0, 0.88, 0.28], color, 0.04);
  part.cylinder(0.04, 0.04, 0.42, [0, 0.26, 0], INK, [0, 0, 0], 8);
  for (const angle of [0, Math.PI / 2]) part.box([0.56, 0.05, 0.08], [0, 0.05, 0], INK, 0, [0, angle, 0]);
  block(x, z, 0.62, 0.62);
}

export function sofa({ matte, block }: RoomKit, x: number, z: number, turn: number, color: number, width = 2.3): void {
  const part = matte.at(x, 0, z, turn);
  const shade = color - 0x101010;
  part.box([width, 0.4, 0.95], [0, 0.27, 0], color, 0.09);
  part.box([width, 0.62, 0.28], [0, 0.6, -0.4], shade, 0.09);
  for (const side of [-1, 1]) part.box([0.26, 0.3, 0.95], [side * (width / 2 - 0.12), 0.56, 0], shade, 0.08);
  const isTurned = Math.abs(Math.sin(turn)) > 0.5;
  block(x, z, isTurned ? 1.05 : width + 0.05, isTurned ? width + 0.05 : 1.05);
}

/** Pile of cardboard boxes, a little crooked. */
export function boxPile({ matte, block }: RoomKit, x: number, z: number, seed: number): void {
  const part = matte.at(x, 0, z, (scatter(seed) - 0.5) * 0.4);
  part.box([0.85, 0.6, 0.75], [0, 0.3, 0], pick(CARDBOARD, seed));
  part.box([0.85, 0.02, 0.14], [0, 0.61, 0], 0xe2c791);
  part.box([0.66, 0.46, 0.58], [0.04, 0.85, 0.02], pick(CARDBOARD, seed + 1), 0, [0, 0.3, 0]);
  if (scatter(seed + 2) > 0.4) part.box([0.44, 0.32, 0.4], [-0.02, 1.24, 0], pick(CARDBOARD, seed + 3), 0, [0, -0.35, 0]);
  block(x, z, 0.95, 0.85);
}

/** Stack of loose sheets. */
export function papers(batch: GeometryBatch, x: number, y: number, z: number, seed: number, count = 4): void {
  for (let index = 0; index < count; index++) {
    batch.box(
      [0.32, 0.025, 0.42],
      [x + (scatter(seed + index) - 0.5) * 0.06, y + 0.013 + index * 0.026, z],
      index % 2 === 0 ? 0xf6efdc : 0xe7dcc2,
      0,
      [0, (scatter(seed + index * 3) - 0.5) * 0.7, 0],
    );
  }
}

/** Row of binders and books that fills the width of a shelf. */
export function binders(batch: GeometryBatch, x: number, y: number, z: number, width: number, seed: number): void {
  let left = x - width / 2;
  for (let index = 0; left < x + width / 2 - 0.12; index++) {
    const thickness = 0.1 + scatter(seed + index) * 0.09;
    const height = 0.3 + scatter(seed + index * 7) * 0.12;
    if (scatter(seed + index * 13) > 0.14) {
      batch.box([thickness - 0.012, height, 0.3], [left + thickness / 2, y + height / 2, z], pick(SPINES, seed + index * 5));
    }
    left += thickness;
  }
}

/** Open bookcase against the back wall, or turned to the right side. */
export function bookcase({ matte, block }: RoomKit, x: number, z: number, width: number, shelves: number, seed: number, turn = 0): void {
  const part = matte.at(x, 0, z, turn);
  const height = shelves * 0.52 + 0.1;
  part.box([width, height, 0.05], [0, height / 2, -0.2], DARK_WOOD);
  for (const side of [-1, 1]) part.box([0.07, height, 0.44], [side * (width / 2), height / 2, 0], DARK_WOOD);
  for (let shelf = 0; shelf <= shelves; shelf++) {
    part.box([width, 0.05, 0.44], [0, 0.06 + shelf * 0.52, 0], WOOD);
    if (shelf < shelves) binders(part, 0, 0.085 + shelf * 0.52, 0.02, width - 0.16, seed + shelf * 31);
  }
  const isTurned = Math.abs(Math.sin(turn)) > 0.5;
  block(x, z, isTurned ? 0.5 : width, isTurned ? width : 0.5);
}

export function roundTable({ matte, block }: RoomKit, x: number, z: number): void {
  const part = matte.at(x, 0, z);
  part.cylinder(0.72, 0.72, 0.09, [0, 0.48, 0], WOOD, [0, 0, 0], 40);
  part.cylinder(0.1, 0.32, 0.45, [0, 0.22, 0], INK);
  part.cylinder(0.09, 0.08, 0.17, [-0.42, 0.61, -0.25], 0xc4473f);
  block(x, z, 1.1, 1.1);
}

export function bin({ metal, block }: RoomKit, x: number, z: number): void {
  metal.cylinder(0.24, 0.18, 0.5, [x, 0.25, z], 0x55617c);
  block(x, z, 0.4, 0.4);
}

export function waterCooler({ matte, block }: RoomKit, x: number, z: number): void {
  const part = matte.at(x, 0, z);
  part.box([0.42, 0.9, 0.42], [0, 0.45, 0], 0xe6ebf2, 0.04);
  part.cylinder(0.17, 0.19, 0.42, [0, 1.1, 0], 0x7fc4ec);
  part.box([0.06, 0.06, 0.08], [0.1, 0.68, 0.23], 0xd0493f);
  block(x, z, 0.5, 0.5);
}

export function copier({ matte, glow, block }: RoomKit, x: number, z: number): void {
  const part = matte.at(x, 0, z);
  part.box([1, 0.95, 0.72], [0, 0.48, 0], 0xd9dce4, 0.05);
  part.box([0.94, 0.1, 0.66], [0, 1.01, 0], 0x5b6478, 0.03);
  part.box([0.5, 0.04, 0.3], [-0.55, 0.68, 0], 0xfffaf0);
  glow.box([0.3, 0.05, 0.18], [x + 0.28, 1.09, z + 0.18], 0x69e0b4);
  block(x, z, 1.15, 0.8);
}

/** Pendant lamp over a table. The cable goes up to where the ceiling would be. */
export function pendant({ matte, glow }: RoomKit, x: number, z: number, height: number, color: number): void {
  matte.cylinder(0.015, 0.015, 3.3 - height, [x, (3.3 + height) / 2, z], INK, [0, 0, 0], 6);
  matte.cylinder(0.08, 0.3, 0.2, [x, height, z], color, [0, 0, 0], 24);
  glow.cylinder(0.22, 0.22, 0.03, [x, height - 0.1, z], 0xffe2a0, [0, 0, 0], 24);
}
