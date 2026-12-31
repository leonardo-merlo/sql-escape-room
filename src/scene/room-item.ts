import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { ItemStyle, RoomItem } from "../levels/types";
import { GeometryBatch, metal } from "./geometry-batch";
import {
  boxFrontTexture,
  drawerFrontTexture,
  glowTexture,
  lockerFrontTexture,
  monitorTexture,
  positionBadgeTexture,
  rackFrontTexture,
  safeFrontTexture,
} from "./textures";

export interface ItemSize {
  width: number;
  height: number;
  depth: number;
}

export const ITEM_SIZES: Record<ItemStyle, ItemSize> = {
  drawer: { width: 1.16, height: 1.25, depth: 0.9 },
  locker: { width: 1.06, height: 2.05, depth: 0.78 },
  safe: { width: 1.14, height: 1.32, depth: 0.88 },
  box: { width: 1.02, height: 0.68, depth: 0.7 },
  monitor: { width: 1.62, height: 1.16, depth: 0.2 },
  rack: { width: 1.02, height: 2.1, depth: 0.86 },
};

/** The part of the item that opens, and how it looks when the item is open (0 to 1). */
interface Opening {
  part: THREE.Group;
  animate: (part: THREE.Group, amount: number) => void;
  page: [number, number, number] | null;
}

/** One thing of the room, which stands for one row of a table. Its front faces +z before rotation. */
export class RoomItemModel {
  readonly group = new THREE.Group();
  private readonly frontMaterial: THREE.MeshStandardMaterial;
  private readonly floorGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly badge: THREE.Sprite;
  private readonly page: THREE.Mesh;
  private readonly opening: Opening;
  private lit = false;
  private open = false;
  private glow = 0;
  private openAmount = 0;

  constructor(
    readonly item: RoomItem,
    style: ItemStyle,
    /** How high the thing is, so that its light falls on the floor. */
    heightFromFloor: number,
  ) {
    const size = ITEM_SIZES[style];
    const texture = this.paintFront(style);
    this.frontMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.12,
      roughness: 0.6,
    });
    this.page = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.03, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe9a8, emissiveIntensity: 0.7 }),
    );
    this.page.visible = false;
    this.opening = this.build(style, size);
    if (this.opening.page) {
      this.page.position.set(...this.opening.page);
      (style === "drawer" ? this.opening.part : this.group).add(this.page);
    }
    this.floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(size.width * 1.75, 2.1),
      new THREE.MeshBasicMaterial({
        map: glowTexture(),
        color: 0xffc75a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.set(0, 0.035 - heightFromFloor, size.depth / 2 + 0.65);

    this.badge = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.badge.scale.setScalar(0.72);
    this.badge.position.set(0, size.height + 0.45, 0);
    this.badge.renderOrder = 5;
    this.badge.visible = false;
    this.group.add(this.opening.part, this.floorGlow, this.badge);
  }

  setLit(lit: boolean, position: number | null): void {
    this.lit = lit;
    if (lit) this.open = false;
    this.badge.visible = position !== null;
    if (position !== null) {
      this.badge.material.map?.dispose();
      this.badge.material.map = positionBadgeTexture(position);
      this.badge.material.needsUpdate = true;
    }
  }

  setOpen(): void {
    this.open = true;
    this.page.visible = this.opening.page !== null;
  }

  update(delta: number, time: number): void {
    const ease = Math.min(1, delta * 7);
    this.glow += ((this.lit ? 1 : 0) - this.glow) * ease;
    const pulse = 0.88 + Math.sin(time * 3 + this.item.id) * 0.12;
    this.frontMaterial.emissiveIntensity = 0.18 + this.glow * 0.7 * pulse;
    this.floorGlow.material.opacity = this.glow * 0.6 * pulse;
    this.openAmount += ((this.open ? 1 : 0) - this.openAmount) * ease;
    this.opening.animate(this.opening.part, this.openAmount);
  }

  private paintFront(style: ItemStyle): THREE.Texture {
    switch (style) {
      case "drawer":
        return drawerFrontTexture(this.item);
      case "locker":
        return lockerFrontTexture(this.item);
      case "safe":
        return safeFrontTexture(this.item);
      case "box":
        return boxFrontTexture(this.item);
      case "monitor":
        return monitorTexture(this.item);
      case "rack":
        return rackFrontTexture(this.item);
    }
  }

  private front(width: number, height: number, depth: number): THREE.Mesh {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, 0.025), this.frontMaterial);
    mesh.castShadow = true;
    return mesh;
  }

  /** Body of the thing and the part that moves, each one in a single mesh. */
  private solid(target: THREE.Group, draw: (batch: GeometryBatch) => void): void {
    const batch = new GeometryBatch();
    draw(batch);
    const material = metal();
    material.metalness = 0.12;
    material.roughness = 0.62;
    const mesh = batch.build(material);
    if (mesh) target.add(mesh);
  }

  private build(style: ItemStyle, { width, height, depth }: ItemSize): Opening {
    const part = new THREE.Group();
    switch (style) {
      case "drawer": {
        this.solid(this.group, (batch) => batch.box([width, height, depth], [0, height / 2, 0], 0x59657a, 0.05));
        part.add(this.front(1.02, 1.02, 0.08));
        this.solid(part, (batch) =>
          batch.box([0.42, 0.07, 0.09], [0, -0.26, 0.07], 0xe9d9ae, 0.03).box([0.92, 0.5, 0.66], [0, -0.1, -0.36], 0x343d4d),
        );
        part.position.y = 0.64;
        return {
          part,
          page: [0, 0.2, -0.28],
          animate: (group, amount) => {
            group.position.z = depth / 2 + 0.01 + amount * 0.52;
          },
        };
      }
      case "locker":
      case "safe": {
        const isLocker = style === "locker";
        this.solid(this.group, (batch) => batch.box([width, height, depth], [0, height / 2, 0], isLocker ? 0x4c5563 : 0x3b424e, 0.04));
        const doorWidth = width - 0.12;
        const door = this.front(doorWidth, height - 0.14, 0.09);
        door.position.x = doorWidth / 2;
        part.add(door);
        this.solid(part, (batch) => {
          if (isLocker) batch.box([0.06, 0.26, 0.07], [doorWidth - 0.1, -0.12, 0.07], 0xe9d9ae, 0.02);
          else {
            batch.cylinder(0.15, 0.15, 0.09, [doorWidth / 2, -0.24, 0.08], 0xe9d9ae, [Math.PI / 2, 0, 0], 28);
            batch.box([0.32, 0.05, 0.05], [doorWidth / 2, -0.24, 0.15], 0xc9b98c);
          }
        });
        part.position.set(-doorWidth / 2, height / 2, depth / 2 + 0.02);
        return {
          part,
          page: [0, isLocker ? 0.95 : 0.5, depth / 2 + 0.05],
          animate: (group, amount) => {
            group.rotation.y = -amount * 1.75;
          },
        };
      }
      case "box": {
        const front = this.front(0.96, 0.52, 0.05);
        front.position.set(0, 0.27, 0.33);
        this.group.add(front);
        this.solid(this.group, (batch) => batch.box([0.96, 0.52, 0.62], [0, 0.27, 0], 0xb98a57));
        this.solid(part, (batch) => batch.box([1.02, 0.13, 0.74], [0, 0, 0], 0xa67845, 0.02));
        return {
          part,
          page: [0, 0.57, 0.05],
          animate: (group, amount) => {
            group.position.set(0, 0.58 + amount * 0.38, -amount * 0.24);
            group.rotation.x = -amount * 0.75;
          },
        };
      }
      case "monitor": {
        this.solid(this.group, (batch) => batch.box([width, height, 0.12], [0, height / 2, -0.03], 0x1b212e, 0.03));
        const screen = this.front(width - 0.12, height - 0.12, 0.04);
        screen.position.set(0, height / 2, 0.05);
        part.add(screen);
        return {
          part,
          page: null,
          animate: (group, amount) => {
            group.position.z = amount * 0.06;
          },
        };
      }
      case "rack": {
        this.solid(this.group, (batch) => batch.box([width, height, depth], [0, height / 2, 0], 0x141a26, 0.03));
        const front = this.front(width - 0.1, height - 0.12, 0.05);
        front.position.set(0, height / 2, depth / 2 + 0.01);
        const lock = new THREE.Group();
        this.solid(lock, (batch) => batch.box([0.2, 0.2, 0.06], [0, height / 2 + 0.08, depth / 2 + 0.07], 0x4dff9d, 0.03));
        lock.visible = false;
        part.add(front, lock);
        return {
          part,
          page: null,
          animate: (_, amount) => {
            lock.visible = amount > 0.3;
          },
        };
      }
    }
  }
}
