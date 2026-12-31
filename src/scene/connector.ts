import * as THREE from "three";
import { GeometryBatch, glowing, matte, metal } from "./geometry-batch";
import { FLOOR_DROP, GARAGE_WIDTH, OPENING_HEIGHT, OPENING_WIDTH } from "./room-builder";
import { exitSignTexture } from "./textures";

export type ConnectorKind = "stairs" | "elevator" | "garage";

/** Horizontal distance between the edge of a floor and the wall of the next one. */
export const CONNECTOR_LENGTH: Record<ConnectorKind, number> = { stairs: 5.8, elevator: 2.3, garage: 6 };
const LIFT_SPEED = 3.4;
const STEPS = 14;
const LOCKED = 0xff5442;
const UNLOCKED = 0x4dff9d;

interface Leaf {
  group: THREE.Group;
  end: "top" | "bottom";
  apply: (group: THREE.Group, amount: number) => void;
}

/**
 * The way out of a floor. Its group stands on the edge of the upper floor:
 * +z goes to the next floor and x runs along the edge.
 */
export class Connector {
  readonly group = new THREE.Group();
  private readonly forward: THREE.Vector3;
  private readonly led = new THREE.MeshBasicMaterial({ color: LOCKED });
  private readonly cabin = new THREE.Group();
  private readonly leaves: Leaf[] = [];
  private readonly open = { top: 0, bottom: 0 };
  private readonly openTarget = { top: 0, bottom: 0 };
  private cabinTarget = 0;

  constructor(
    readonly kind: ConnectorKind,
    private readonly from: THREE.Vector3,
    side: "right" | "front",
    trim: number,
  ) {
    this.group.position.copy(from);
    this.group.rotation.y = side === "right" ? Math.PI / 2 : 0;
    this.forward = side === "right" ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const solid = new GeometryBatch();
    const steel = new GeometryBatch();
    const shine = new GeometryBatch();
    this.buildFrame(solid, trim);
    if (kind === "stairs") this.buildStairs(solid, steel);
    else if (kind === "elevator") this.buildElevator(steel, shine);
    else this.buildGarage(solid, shine);
    for (const mesh of [solid.build(matte()), steel.build(metal()), shine.build(glowing(), "none")]) if (mesh) this.group.add(mesh);
    this.group.add(this.cabin);
  }

  /** A point of the way, by how far it is from the edge and how deep. */
  point(distance: number, y: number): THREE.Vector3 {
    return this.from.clone().addScaledVector(this.forward, distance).add(new THREE.Vector3(0, y, 0));
  }

  get lightAt(): THREE.Vector3 {
    return this.point(1.3, 2);
  }

  unlock(): void {
    this.led.color.set(UNLOCKED);
  }

  setOpen(end: "top" | "bottom", isOpen: boolean): void {
    this.openTarget[end] = isOpen ? 1 : 0;
  }

  /** True when the doors of that side finished moving. */
  isSettled(end: "top" | "bottom"): boolean {
    return Math.abs(this.open[end] - this.openTarget[end]) < 0.12;
  }

  sendCabin(end: "top" | "bottom", atOnce = false): void {
    this.cabinTarget = end === "top" ? 0 : -FLOOR_DROP;
    if (atOnce) this.cabin.position.y = this.cabinTarget;
  }

  get cabinY(): number {
    return this.from.y + this.cabin.position.y;
  }

  get isCabinThere(): boolean {
    return this.cabin.position.y === this.cabinTarget;
  }

  update(delta: number): void {
    const ease = Math.min(1, delta * 8);
    for (const end of ["top", "bottom"] as const) this.open[end] += (this.openTarget[end] - this.open[end]) * ease;
    for (const leaf of this.leaves) leaf.apply(leaf.group, this.open[leaf.end]);
    const step = LIFT_SPEED * delta;
    const gap = this.cabinTarget - this.cabin.position.y;
    this.cabin.position.y = Math.abs(gap) <= step ? this.cabinTarget : this.cabin.position.y + Math.sign(gap) * step;
  }

  dispose(): void {
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    this.group.removeFromParent();
  }

  private get width(): number {
    return this.kind === "garage" ? GARAGE_WIDTH : OPENING_WIDTH;
  }

  private buildFrame(solid: GeometryBatch, trim: number): void {
    const { width } = this;
    for (const side of [-1, 1]) solid.box([0.16, OPENING_HEIGHT, 0.24], [side * (width / 2 + 0.05), OPENING_HEIGHT / 2, -0.02], trim);
    solid.box([width + 0.34, 0.5, 0.26], [0, OPENING_HEIGHT + 0.2, -0.02], trim);
    const label = { stairs: "ESCADA", elevator: "ELEVADOR", garage: "GARAGEM" }[this.kind];
    const sign = new THREE.MeshBasicMaterial({ map: exitSignTexture(label) });
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.38), sign);
      plate.position.set(0, OPENING_HEIGHT + 0.2, side * 0.14 - 0.02);
      if (side < 0) plate.rotation.y = Math.PI;
      this.group.add(plate);
    }
    // The keypad stands on both faces, because the camera is outside.
    solid.box([0.3, 0.46, 0.3], [-width / 2 - 0.26, 1.4, -0.02], 0x222a38, 0.03);
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.34), this.led);
    light.position.set(-width / 2 - 0.26, 1.53, -0.02);
    this.group.add(light);
  }

  private buildStairs(solid: GeometryBatch, steel: GeometryBatch): void {
    const width = OPENING_WIDTH - 0.14;
    const hinge = new THREE.Group();
    const door = new GeometryBatch();
    door.box([width, OPENING_HEIGHT - 0.08, 0.09], [width / 2, OPENING_HEIGHT / 2, 0], 0x8f3f33);
    for (const y of [0.72, 1.78]) for (const z of [-0.04, 0.04]) door.box([width - 0.36, 0.78, 0.05], [width / 2, y, z], 0x753025, 0.02);
    for (const z of [-0.1, 0.1]) door.sphere(0.075, [width - 0.14, 1.2, z], 0xf0c969);
    const leaf = door.build(matte());
    if (leaf) hinge.add(leaf);
    hinge.position.set(-width / 2, 0, 0);
    this.group.add(hinge);
    this.leaves.push({
      group: hinge,
      end: "top",
      apply: (group, amount) => {
        group.rotation.y = amount * -1.75;
      },
    });

    const landing = 0.9;
    const run = CONNECTOR_LENGTH.stairs - landing * 2;
    solid.box([OPENING_WIDTH + 0.3, 0.2, landing], [0, -0.1, landing / 2], 0xb9a88a);
    solid.box([OPENING_WIDTH + 0.3, 0.2, landing], [0, -FLOOR_DROP - 0.1, CONNECTOR_LENGTH.stairs - landing / 2], 0xb9a88a);
    for (let step = 0; step < STEPS; step++) {
      const y = -((step + 1) * FLOOR_DROP) / (STEPS + 1);
      const z = landing + ((step + 0.5) * run) / STEPS;
      solid.box([OPENING_WIDTH, 0.12, run / STEPS + 0.05], [0, y - 0.06, z], step % 2 === 0 ? 0xb39f80 : 0xa8946f);
    }
    const slope = Math.atan2(FLOOR_DROP, run);
    const length = Math.hypot(FLOOR_DROP, run);
    for (const side of [-1, 1]) {
      const x = side * (OPENING_WIDTH / 2 + 0.08);
      solid.box([0.12, 0.42, length], [x, -FLOOR_DROP / 2 - 0.12, landing + run / 2], 0x4a3a30, 0, [slope, 0, 0]);
      steel.box([0.06, 0.06, length], [x, -FLOOR_DROP / 2 + 0.95, landing + run / 2], 0xd9c9a3, 0, [slope, 0, 0]);
      for (let post = 0; post <= 5; post++) {
        const ratio = post / 5;
        steel.box([0.04, 0.95, 0.04], [x, -FLOOR_DROP * ratio + 0.47, landing + run * ratio], 0xd9c9a3);
      }
    }
  }

  private buildElevator(steel: GeometryBatch, shine: GeometryBatch): void {
    const half = OPENING_WIDTH / 2 + 0.12;
    const length = CONNECTOR_LENGTH.elevator;
    const top = OPENING_HEIGHT + 0.5;
    const height = top + FLOOR_DROP;
    for (const x of [-half, half]) {
      for (const z of [0.12, length - 0.12]) steel.box([0.13, height, 0.13], [x, top - height / 2, z], 0x9aa6ba);
      for (const y of [top, -FLOOR_DROP + top]) steel.box([0.1, 0.1, length - 0.2], [x, y, length / 2], 0x9aa6ba);
    }
    for (const z of [0.12, length - 0.12]) steel.box([half * 2, 0.1, 0.1], [0, top, z], 0x9aa6ba);
    steel.box([half * 2, 0.14, length], [0, -FLOOR_DROP - 0.12, length / 2], 0x5f6a7e);
    shine.box([0.06, height - 0.4, 0.03], [half, top - height / 2, length - 0.04], 0x6fd8ff);

    const glass = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false });
    const body = new GeometryBatch();
    body.box([half * 2 - 0.2, 0.1, length - 0.3], [0, -0.04, length / 2], 0xc7b48c);
    for (const x of [-half + 0.14, half - 0.14]) body.box([0.08, 0.08, length - 0.3], [x, OPENING_HEIGHT, length / 2], 0x6f7b90);
    body.box([0.05, 0.05, length - 0.4], [half - 0.14, 1, length / 2], 0xe0cf9f);
    const cabin = body.build(metal());
    if (cabin) this.cabin.add(cabin);
    for (const x of [-half + 0.1, half - 0.1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.3, OPENING_HEIGHT), glass);
      pane.rotation.y = Math.PI / 2;
      pane.position.set(x, OPENING_HEIGHT / 2, length / 2);
      this.cabin.add(pane);
    }
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(half * 2 - 0.3, 0.05, 0.12), new THREE.MeshBasicMaterial({ color: 0xfff0cc }));
    lamp.position.set(0, OPENING_HEIGHT - 0.06, length / 2);
    this.cabin.add(lamp);

    const leafWidth = (OPENING_WIDTH - 0.06) / 2;
    const doorGlass = new THREE.MeshStandardMaterial({ color: 0xa9bdd6, roughness: 0.25, metalness: 0.4, transparent: true, opacity: 0.72 });
    for (const end of ["top", "bottom"] as const) {
      for (const side of [-1, 1]) {
        const group = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(leafWidth - 0.02, OPENING_HEIGHT - 0.06, 0.06), doorGlass);
        pane.position.y = OPENING_HEIGHT / 2;
        group.add(pane);
        const closed = (side * leafWidth) / 2;
        group.position.set(closed, end === "top" ? 0 : -FLOOR_DROP, end === "top" ? 0.06 : length - 0.3);
        this.group.add(group);
        this.leaves.push({
          group,
          end,
          apply: (leaf, amount) => {
            leaf.position.x = closed + side * leafWidth * 0.92 * amount;
          },
        });
      }
    }
  }

  private buildGarage(solid: GeometryBatch, shine: GeometryBatch): void {
    const door = new GeometryBatch();
    for (let slat = 0; slat < 8; slat++) {
      door.box([GARAGE_WIDTH - 0.04, 0.3, 0.07], [0, 0.17 + slat * 0.315, 0], slat % 2 === 0 ? 0x8b96a8 : 0x7d889b, 0.02);
    }
    const shutter = door.build(metal());
    const group = new THREE.Group();
    if (shutter) group.add(shutter);
    this.group.add(group);
    this.leaves.push({
      group,
      end: "top",
      apply: (leaf, amount) => {
        leaf.scale.y = 1 - amount * 0.94;
        leaf.position.y = OPENING_HEIGHT * amount * 0.94;
      },
    });
    const length = CONNECTOR_LENGTH.garage;
    solid.box([GARAGE_WIDTH + 1.6, 0.24, length], [0, -0.14, length / 2 + 0.06], 0x4a5163);
    for (const side of [-1, 1]) solid.box([0.14, 0.12, length], [side * (GARAGE_WIDTH / 2 + 0.6), 0.03, length / 2 + 0.06], 0xe0b04d);
    for (let dash = 0; dash < 4; dash++) shine.box([0.12, 0.02, 0.7], [0, 0, 0.9 + dash * 1.35], 0xd9d3c0);
  }
}
