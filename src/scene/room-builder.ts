import * as THREE from "three";
import type { Level, StationName } from "../levels/types";
import { Character, MARTA_LOOK } from "./character";
import { GeometryBatch, glowing, matte, metal } from "./geometry-batch";
import { ITEM_SIZES, RoomItemModel } from "./room-item";
import { type Area, boundsOf, edgePosition, type Range, type RoomPlan, subtractRanges, type WallSide, wallPosition } from "./room-plan";
import { boardTexture, facadeTexture, floorTexture, rugTexture, screenTexture, skylineTexture } from "./textures";

export type InteractableKind = StationName | "computer" | "item" | "up";

export interface Interactable {
  kind: InteractableKind;
  itemId: number | null;
  /** Where the floating label and marker appear, in the building. */
  anchor: THREE.Vector3;
  /** Where the player has to stand, in the building. */
  spot: THREE.Vector3;
  radius: number;
}

export const WALL_HEIGHT = 3.3;
export const OPENING_WIDTH = 1.7;
export const OPENING_HEIGHT = 2.55;
export const GARAGE_WIDTH = 3.2;
/** Vertical distance between two floors. */
export const FLOOR_DROP = 4.4;
const WALL_THICKNESS = 0.22;
const FLOOR_TILE = 8.2;
/** Color that multiplies everything in a floor whose lights are still off. */
const DARK_TINT = new THREE.Color(0.3, 0.38, 0.66);
const LIT_TINT = new THREE.Color(1, 1, 1);
const PLAYER_RADIUS = 0.3;
const AROUND = Array.from({ length: 8 }, (_, index): [number, number] => [
  Math.cos((index * Math.PI) / 4) * PLAYER_RADIUS,
  Math.sin((index * Math.PI) / 4) * PLAYER_RADIUS,
]);

/** One floor of the building. Its group sits at the place of the floor, so everything inside uses local coordinates. */
export class Room {
  readonly group = new THREE.Group();
  readonly items = new Map<number, RoomItemModel>();
  readonly interactables: Interactable[] = [];
  readonly loosePage = new THREE.Group();
  readonly bounds: Area;
  /** Places of the lamp, the screen and the ceiling lights, for the lights shared by all floors. */
  readonly lampAt: THREE.Vector3;
  readonly screenAt: THREE.Vector3;
  readonly ceilingAt: [THREE.Vector3, THREE.Vector3];
  private readonly obstacles: Area[] = [];
  private readonly tinted: { material: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
  private readonly marta: Character | null;
  private readonly still = new THREE.Vector3();
  private brightness = 0;
  private brightnessTarget = 0;
  private paintedBrightness = -1;

  constructor(
    level: Level,
    readonly plan: RoomPlan,
    readonly origin: THREE.Vector3,
  ) {
    this.group.position.copy(origin);
    this.bounds = boundsOf(plan.areas);
    const [deskX, deskZ] = plan.desk;
    this.lampAt = this.world(deskX - 0.98, 1.6, deskZ + 0.05);
    this.screenAt = this.world(deskX, 1.5, deskZ + 0.6);
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const middle = (minZ + maxZ) / 2;
    this.ceilingAt = [
      this.world(minX + (maxX - minX) * 0.28, 3.4, middle),
      this.world(minX + (maxX - minX) * 0.72, 3.4, middle),
    ];

    const furniture = new GeometryBatch();
    const shiny = new GeometryBatch();
    const lights = new GeometryBatch();
    this.buildFloor();
    this.buildWalls();
    this.buildWindows(furniture);
    this.buildFacade(level);
    this.buildDesk(furniture);
    this.buildBoard(furniture);
    this.buildPage();
    plan.furnish({
      matte: furniture,
      metal: shiny,
      glow: lights,
      block: (x, z, width, depth) => this.block(x, z, width, depth),
    });
    this.addMesh(furniture.build(matte()));
    this.addMesh(shiny.build(metal()));
    this.addMesh(lights.build(glowing(), "none"));
    this.buildItems(level);
    this.marta = this.buildMarta();
    this.addConnections();
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || object.material instanceof Array) return;
      const material: unknown = object.material;
      if (!(material instanceof THREE.MeshStandardMaterial) || this.tinted.some((entry) => entry.material === material)) return;
      if (this.marta && isInside(object, this.marta.group)) return;
      this.tinted.push({ material, base: material.color.clone() });
    });
  }

  /** How lit the floor is, from 0 (only the lamp) to 1. */
  get light(): number {
    return this.brightness;
  }

  setBright(bright: boolean, atOnce: boolean): void {
    this.brightnessTarget = bright ? 1 : 0;
    if (atOnce) this.brightness = this.brightnessTarget;
  }

  update(delta: number, time: number): void {
    for (const item of this.items.values()) item.update(delta, time);
    this.marta?.update(delta, this.still);
    this.brightness += (this.brightnessTarget - this.brightness) * Math.min(1, delta * 1.6);
    if (Math.abs(this.brightness - this.paintedBrightness) > 0.004) {
      this.paintedBrightness = this.brightness;
      const tint = DARK_TINT.clone().lerp(LIT_TINT, this.brightness);
      for (const { material, base } of this.tinted) material.color.copy(base).multiply(tint);
    }
    this.loosePage.position.y = this.plan.table.height + 0.12 + Math.sin(time * 2.5) * 0.05;
  }

  /** Takes a point of the building. */
  isBlocked(worldX: number, worldZ: number): boolean {
    const x = worldX - this.origin.x;
    const z = worldZ - this.origin.z;
    const inside = AROUND.every(([dx, dz]) =>
      this.plan.areas.some((area) => x + dx >= area.minX && x + dx <= area.maxX && z + dz >= area.minZ && z + dz <= area.maxZ),
    );
    if (!inside) return true;
    return this.obstacles.some((box) => {
      const nearestX = Math.max(box.minX, Math.min(x, box.maxX));
      const nearestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
      return Math.hypot(x - nearestX, z - nearestZ) < PLAYER_RADIUS;
    });
  }

  world(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).add(this.origin);
  }

  /** Center of the way out, on the edge of the floor. */
  exitPoint(): THREE.Vector3 {
    const { side, at } = this.plan.exit;
    const edge = edgePosition(this.plan.areas, side, at);
    return side === "right" ? this.world(edge, 0, at) : this.world(at, 0, edge);
  }

  dispose(): void {
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return;
      object.geometry.dispose();
      const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    this.group.removeFromParent();
  }

  private addMesh(mesh: THREE.Object3D | null): void {
    if (mesh) this.group.add(mesh);
  }

  private block(x: number, z: number, width: number, depth: number): void {
    this.obstacles.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
  }

  private interact(
    kind: InteractableKind,
    anchor: [number, number, number],
    spot: [number, number],
    radius: number,
    itemId: number | null = null,
  ): void {
    this.interactables.push({ kind, itemId, anchor: this.world(...anchor), spot: this.world(spot[0], 0, spot[1]), radius });
  }

  private buildFloor(): void {
    const base = new GeometryBatch();
    const material = new THREE.MeshStandardMaterial({ map: floorTexture(this.plan.floor), color: this.plan.floorTint, roughness: 0.75 });
    for (const { minX, maxX, minZ, maxZ } of this.plan.areas) {
      const width = maxX - minX;
      const depth = maxZ - minZ;
      base.box([width, 0.3, depth], [(minX + maxX) / 2, -0.16, (minZ + maxZ) / 2], 0x2a2f42);
      const geometry = new THREE.PlaneGeometry(width, depth);
      const uv = geometry.getAttribute("uv");
      for (let index = 0; index < uv.count; index++) {
        uv.setXY(index, (minX + uv.getX(index) * width) / FLOOR_TILE, -(minZ + (1 - uv.getY(index)) * depth) / FLOOR_TILE);
      }
      const floor = new THREE.Mesh(geometry, material);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
      floor.receiveShadow = true;
      this.group.add(floor);
    }
    this.addMesh(base.build(matte(), "none"));
    if (this.plan.rug) {
      const { color, line, at, size } = this.plan.rug;
      const rug = new THREE.Mesh(
        new THREE.PlaneGeometry(...size),
        new THREE.MeshStandardMaterial({ map: rugTexture(color, line), roughness: 1 }),
      );
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(at[0], 0.012, at[1]);
      rug.receiveShadow = true;
      this.group.add(rug);
    }
  }

  private buildWalls(): void {
    const { areas, entry, wall, panel, trim } = this.plan;
    const batch = new GeometryBatch();
    const doorway = (side: WallSide): Range[] =>
      entry?.side === side ? [[entry.at - OPENING_WIDTH / 2, entry.at + OPENING_WIDTH / 2]] : [];
    const half = WALL_THICKNESS / 2;
    for (const area of areas) {
      const backNeighbors = areas.filter((other) => other.maxZ === area.minZ).map((other): Range => [other.minX, other.maxX]);
      for (const [from, to] of subtractRanges([area.minX, area.maxX], backNeighbors)) {
        const isOuter = wallPosition(areas, "back", (from + to) / 2) === area.minZ;
        const start = from === area.minX ? from - WALL_THICKNESS : from;
        for (const [left, right] of subtractRanges([start, to], isOuter ? doorway("back") : [])) {
          const width = right - left;
          const x = (left + right) / 2;
          batch.box([width, WALL_HEIGHT, WALL_THICKNESS], [x, WALL_HEIGHT / 2, area.minZ - half], wall);
          batch.box([width, 1.1, 0.05], [x, 0.55, area.minZ + 0.02], panel);
          batch.box([width, 0.08, 0.09], [x, 1.12, area.minZ + 0.03], trim);
          batch.box([width, 0.1, WALL_THICKNESS + 0.1], [x, WALL_HEIGHT + 0.05, area.minZ - half], trim);
        }
      }
      const leftNeighbors = areas.filter((other) => other.maxX === area.minX).map((other): Range => [other.minZ, other.maxZ]);
      for (const [from, to] of subtractRanges([area.minZ, area.maxZ], leftNeighbors)) {
        const isOuter = wallPosition(areas, "left", (from + to) / 2) === area.minX;
        for (const [back, front] of subtractRanges([from, to], isOuter ? doorway("left") : [])) {
          const depth = front - back;
          const z = (back + front) / 2;
          batch.box([WALL_THICKNESS, WALL_HEIGHT, depth], [area.minX - half, WALL_HEIGHT / 2, z], wall);
          batch.box([0.05, 1.1, depth], [area.minX + 0.02, 0.55, z], panel);
          batch.box([0.09, 0.08, depth], [area.minX + 0.03, 1.12, z], trim);
          batch.box([WALL_THICKNESS + 0.1, 0.1, depth], [area.minX - half, WALL_HEIGHT + 0.05, z], trim);
        }
      }
    }
    if (entry) {
      const edge = wallPosition(areas, entry.side, entry.at);
      const frame = entry.side === "left" ? batch.at(edge, 0, entry.at, Math.PI / 2) : batch.at(entry.at, 0, edge);
      const top = WALL_HEIGHT - OPENING_HEIGHT;
      frame.box([OPENING_WIDTH, top, WALL_THICKNESS], [0, OPENING_HEIGHT + top / 2, -half], wall);
      frame.box([OPENING_WIDTH, 0.1, WALL_THICKNESS + 0.1], [0, WALL_HEIGHT + 0.05, -half], trim);
      for (const side of [-1, 1]) frame.box([0.12, OPENING_HEIGHT, 0.34], [(side * OPENING_WIDTH) / 2, OPENING_HEIGHT / 2, -0.08], trim);
      frame.box([OPENING_WIDTH + 0.12, 0.12, 0.34], [0, OPENING_HEIGHT, -0.08], trim);
    }
    this.addMesh(batch.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), "receive"));
  }

  private buildWindows(furniture: GeometryBatch): void {
    if (this.plan.windows.length === 0) return;
    const sky = new THREE.MeshBasicMaterial({ map: skylineTexture() });
    for (const { side, at, width } of this.plan.windows) {
      const edge = wallPosition(this.plan.areas, side, at);
      const turn = side === "left" ? Math.PI / 2 : 0;
      const [x, z] = side === "left" ? [edge, at] : [at, edge];
      const frame = furniture.at(x, 2.3, z, turn);
      frame.box([width + 0.2, 1.45, 0.1], [0, 0, 0.02], this.plan.trim);
      const view = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.25), sky);
      view.position.set(x + (side === "left" ? 0.09 : 0), 2.3, z + (side === "left" ? 0 : 0.09));
      view.rotation.y = turn;
      this.group.add(view);
      for (let bar = 1; bar < Math.round(width / 1.3); bar++) {
        frame.box([0.06, 1.25, 0.05], [-width / 2 + (bar * width) / Math.round(width / 1.3), 0, 0.1], this.plan.trim);
      }
    }
  }

  /** The outside of the building, under the two open edges, with the name of the floor. */
  private buildFacade(level: Level): void {
    const height = FLOOR_DROP + 0.4;
    const face = (from: number, to: number, edge: number, side: "right" | "front", named: boolean): void => {
      const width = to - from;
      const texture = facadeTexture(width, height, this.plan.wall, named ? `${level.floor} · ${level.room}` : "");
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
      const center = (from + to) / 2;
      if (side === "front") mesh.position.set(center, -height / 2, edge + 0.01);
      else {
        mesh.position.set(edge + 0.01, -height / 2, center);
        mesh.rotation.y = Math.PI / 2;
      }
      this.group.add(mesh);
    };
    const { areas } = this.plan;
    for (const area of areas) {
      const fronts = areas.filter((other) => other.minZ === area.maxZ).map((other): Range => [other.minX, other.maxX]);
      for (const [from, to] of subtractRanges([area.minX, area.maxX], fronts)) face(from, to, area.maxZ, "front", area.maxZ === this.bounds.maxZ);
      const rights = areas.filter((other) => other.minX === area.maxX).map((other): Range => [other.minZ, other.maxZ]);
      for (const [from, to] of subtractRanges([area.minZ, area.maxZ], rights)) face(from, to, area.maxX, "right", false);
    }
  }

  private buildDesk(furniture: GeometryBatch): void {
    const [x, z] = this.plan.desk;
    const dark = 0x262c3a;
    const cream = 0xf1e6cd;
    const desk = furniture.at(x, 0, z);
    desk.box([2.6, 0.12, 1.15], [0, 0.86, 0], 0x7b4a2f, 0.04);
    for (const side of [-1, 1]) desk.box([0.14, 0.82, 1], [side * 1.15, 0.41, 0], 0x7b4a2f);
    desk.box([2.2, 0.5, 0.06], [0, 0.55, -0.42], 0x6a3e26);
    desk.box([0.36, 0.05, 0.28], [0, 0.95, -0.2], dark);
    desk.box([0.08, 0.24, 0.08], [0, 1.05, -0.22], dark);
    desk.box([1.08, 0.72, 0.09], [0, 1.47, -0.2], dark, 0.03);
    desk.box([0.7, 0.04, 0.24], [0, 0.94, 0.26], cream, 0.015);
    desk.box([0.12, 0.04, 0.17], [0.52, 0.94, 0.26], cream, 0.015);
    desk.cylinder(0.13, 0.15, 0.05, [-0.98, 0.95, -0.2], dark);
    desk.cylinder(0.025, 0.025, 0.55, [-0.98, 1.22, -0.2], dark, [0, 0, 0], 10);
    this.block(x, z, 2.6, 1.15);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.61), new THREE.MeshBasicMaterial({ map: screenTexture() }));
    screen.position.set(x, 1.47, z - 0.15);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.25, 0.26, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffae3c, emissiveIntensity: 1.3, side: THREE.DoubleSide }),
    );
    shade.position.set(x - 0.98, 1.56, z - 0.2);
    this.group.add(screen, shade);
    this.interact("computer", [x, 1.95, z - 0.2], [x, z + 1], 1.25);
  }

  private buildPage(): void {
    const { at, height, radius } = this.plan.table;
    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.02, 0.64),
      new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe39a, emissiveIntensity: 0.8 }),
    );
    sheet.rotation.set(0.35, 0.5, 0);
    this.loosePage.add(sheet);
    this.loosePage.position.set(at[0], height + 0.12, at[1]);
    this.loosePage.visible = false;
    this.group.add(this.loosePage);
    this.interact("table", [at[0], height + 0.45, at[1]], at, radius);
  }

  private buildBoard(furniture: GeometryBatch): void {
    const { side, at } = this.plan.board;
    const edge = wallPosition(this.plan.areas, side, at);
    const onLeft = side === "left";
    const texture = boardTexture();
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 1.18),
      new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.18 }),
    );
    face.rotation.y = onLeft ? Math.PI / 2 : 0;
    face.position.set(onLeft ? edge + 0.13 : at, 2, onLeft ? at : edge + 0.13);
    this.group.add(face);
    furniture.at(onLeft ? edge + 0.07 : at, 2, onLeft ? at : edge + 0.07, onLeft ? Math.PI / 2 : 0).box([1.9, 1.35, 0.08], [0, 0, 0], 0x7b4a2f);
    this.interact("board", [onLeft ? edge + 0.2 : at, 2.75, onLeft ? at : edge + 0.2], onLeft ? [edge + 0.6, at] : [at, edge + 0.6], 1.1);
  }

  private buildItems(level: Level): void {
    const { width, height, depth } = ITEM_SIZES[level.itemStyle];
    level.items.forEach((item, index) => {
      const place = this.plan.items[index];
      if (!place) throw new Error(`No place for item ${item.id} in ${level.id}`);
      const [x, z] = place.at;
      const y = place.y ?? 0;
      const facesRight = place.faces === "right";
      const model = new RoomItemModel(item, level.itemStyle, y);
      model.group.position.set(x, y, z);
      if (facesRight) model.group.rotation.y = Math.PI / 2;
      this.group.add(model.group);
      this.items.set(item.id, model);
      this.block(x, z, facesRight ? depth : width, facesRight ? width : depth);
      const reach = depth / 2 + 0.52;
      this.interact("item", [x, y + height + 0.2, z], facesRight ? [x + reach, z] : [x, z + reach], 0.85, item.id);
    });
  }

  private buildMarta(): Character | null {
    if (!this.plan.marta) return null;
    const [x, z] = this.plan.marta;
    const marta = new Character(MARTA_LOOK);
    marta.group.position.set(x, 0, z);
    marta.group.rotation.y = Math.PI / 4;
    this.group.add(marta.group);
    this.block(x, z, 0.5, 0.5);
    this.interact("marta", [x, 1.75, z], [x, z], 1.4);
    return marta;
  }

  private addConnections(): void {
    const { entry, exit, areas } = this.plan;
    const edge = edgePosition(areas, exit.side, exit.at);
    if (exit.side === "right") this.interact("door", [edge, 2.75, exit.at], [edge - 0.7, exit.at], 1.5);
    else this.interact("door", [exit.at, 2.75, edge], [exit.at, edge - 0.7], 1.5);
    if (!entry) return;
    const wall = wallPosition(areas, entry.side, entry.at);
    if (entry.side === "left") this.interact("up", [wall + 0.1, 2.7, entry.at], [wall + 0.6, entry.at], 1.1);
    else this.interact("up", [entry.at, 2.7, wall + 0.1], [entry.at, wall + 0.6], 1.1);
  }
}

function isInside(object: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) if (current === ancestor) return true;
  return false;
}
