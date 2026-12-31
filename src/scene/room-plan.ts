import type { FloorStyle } from "../levels/types";
import type { GeometryBatch } from "./geometry-batch";

/** Rectangle of the floor, in the coordinates of the room. */
export interface Area {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** What a floor can use to place its own furniture. */
export interface RoomKit {
  matte: GeometryBatch;
  metal: GeometryBatch;
  /** Shapes that shine by themselves, such as strips of light. */
  glow: GeometryBatch;
  /** Stops the player from walking over an area, given by its center and size. */
  block: (x: number, z: number, width: number, depth: number) => void;
}

export interface ItemPlace {
  at: [number, number];
  /** Height of the base, for things on top of a desk or on a wall. */
  y?: number;
  faces?: "front" | "right";
}

/** Only the left and back sides have walls. The other two are open, so the camera sees inside. */
export type WallSide = "left" | "back";

export interface RoomPlan {
  areas: Area[];
  wall: number;
  panel: number;
  trim: number;
  floor: FloorStyle;
  floorTint: number;
  /** Where the player arrives from the floor above. */
  entry: { side: WallSide; at: number } | null;
  exit: { side: "right" | "front"; at: number; kind: "stairs" | "elevator" | "garage" };
  start: [number, number];
  items: ItemPlace[];
  desk: [number, number];
  /** Where the loose pages show up. The furniture itself is part of `furnish`. */
  table: { at: [number, number]; height: number; radius: number };
  board: { side: WallSide; at: number };
  windows: { side: WallSide; at: number; width: number }[];
  rug: { color: string; line: string; at: [number, number]; size: [number, number] } | null;
  marta?: [number, number];
  furnish: (kit: RoomKit) => void;
}

/** Position of the wall that passes by a point: its x for the left side, its z for the back side. */
export function wallPosition(areas: Area[], side: WallSide, at: number): number {
  const edges = areas
    .filter((area) => (side === "left" ? at > area.minZ && at < area.maxZ : at > area.minX && at < area.maxX))
    .map((area) => (side === "left" ? area.minX : area.minZ));
  return Math.min(...edges);
}

/** Position of the open edge that passes by a point: its x for the right side, its z for the front. */
export function edgePosition(areas: Area[], side: "right" | "front", at: number): number {
  const edges = areas
    .filter((area) => (side === "right" ? at > area.minZ && at < area.maxZ : at > area.minX && at < area.maxX))
    .map((area) => (side === "right" ? area.maxX : area.maxZ));
  return Math.max(...edges);
}

export function boundsOf(areas: Area[]): Area {
  return {
    minX: Math.min(...areas.map((area) => area.minX)),
    maxX: Math.max(...areas.map((area) => area.maxX)),
    minZ: Math.min(...areas.map((area) => area.minZ)),
    maxZ: Math.max(...areas.map((area) => area.maxZ)),
  };
}

export type Range = [from: number, to: number];

/** What is left of a range after taking other ranges out of it. */
export function subtractRanges(range: Range, holes: Range[]): Range[] {
  let pieces: Range[] = [range];
  for (const [from, to] of holes) {
    pieces = pieces.flatMap(([start, end]): Range[] => {
      if (to <= start || from >= end) return [[start, end]];
      const kept: Range[] = [];
      if (from > start) kept.push([start, from]);
      if (to < end) kept.push([to, end]);
      return kept;
    });
  }
  return pieces;
}
