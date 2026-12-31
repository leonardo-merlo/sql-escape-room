import * as THREE from "three";
import type { Level } from "../levels/types";
import { CameraRig } from "./camera-rig";
import { Character, PLAYER_LOOK } from "./character";
import { Connector, CONNECTOR_LENGTH } from "./connector";
import { planOf } from "./plans";
import { FLOOR_DROP, type Interactable, type InteractableKind, Room, WALL_HEIGHT } from "./room-builder";
import { edgePosition, type RoomPlan, wallPosition } from "./room-plan";

const PLAYER_SPEED = 4.3;
const FOLLOW_SPEED = 3;
const PULL_BACK_SPEED = 1.7;
/** How much of the player's walk the camera follows inside a floor. */
const FOLLOW_AMOUNT = 0.14;
const RISE_FROM = -7;

/** Where each floor sits: every way out ends exactly at the entrance of the next floor. */
function placeFloors(plans: RoomPlan[]): THREE.Vector3[] {
  const origins = [new THREE.Vector3()];
  for (let index = 1; index < plans.length; index++) {
    const above = plans[index - 1];
    const plan = plans[index];
    const start = origins[index - 1];
    if (!above || !plan?.entry || !start) throw new Error(`Floor ${index} has no entrance`);
    const { side, at, kind } = above.exit;
    if ((side === "right") !== (plan.entry.side === "left")) throw new Error(`Floor ${index} opens to the wrong side`);
    const reach = edgePosition(above.areas, side, at) + CONNECTOR_LENGTH[kind];
    const wall = wallPosition(plan.areas, plan.entry.side, plan.entry.at);
    const along = reach - wall;
    const across = at - plan.entry.at;
    origins.push(new THREE.Vector3(side === "right" ? along : across, -FLOOR_DROP, side === "right" ? across : along).add(start));
  }
  return origins;
}

/** The whole building, one floor below and beside the other, and who walks in it. */
export class RoomScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly rig = new CameraRig();
  private readonly character = new Character(PLAYER_LOOK);
  private readonly keyLight = new THREE.DirectionalLight(0xfff0d8, 1.7);
  private readonly lampLight = new THREE.PointLight(0xffb45c, 11, 6.5, 1.6);
  private readonly screenLight = new THREE.PointLight(0x6ff0cc, 4, 4, 1.6);
  private readonly pageLight = new THREE.PointLight(0xffdf90, 3, 3, 1.6);
  private readonly passageLight = new THREE.PointLight(0xfff0cc, 0, 9, 1.4);
  private readonly ceilingLights = [new THREE.PointLight(0xffdca8, 0, 12, 1.5), new THREE.PointLight(0xffdca8, 0, 12, 1.5)];
  private readonly marker = new THREE.Group();
  private readonly plans: RoomPlan[];
  private readonly origins: THREE.Vector3[];
  private rooms: Room[] = [];
  private connectors: Connector[] = [];
  /** Floor of the current mission, and floor where the player is. */
  private active = 0;
  private visited = 0;
  private markerKind: InteractableKind | null = null;
  private rising: { floor: number; amount: number } | null = null;
  private path: THREE.Vector3[] = [];
  private riding: Connector | null = null;
  private waiting: { test: () => boolean; resolve: () => void }[] = [];
  private travelFrame: THREE.Vector3[] | null = null;
  private traveling = false;
  private mapOpen = false;
  private time = 0;

  constructor(
    container: HTMLElement,
    private readonly levels: Level[],
  ) {
    this.plans = levels.map((level) => planOf(level.id));
    this.origins = placeFloors(this.plans);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.className = "room";
    container.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0x0d1326);
    this.buildLights();
    this.buildMarker();
    this.scene.add(this.character.group);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    window.addEventListener("resize", () => this.renderer.setSize(window.innerWidth, window.innerHeight));
  }

  /** Puts on screen every floor already reached, with the player on the floor of the mission. */
  showBuilding(active: number, reached: number, isBright: boolean): void {
    const count = Math.max(active, reached) + 1;
    while (this.rooms.length > count) this.rooms.pop()?.dispose();
    while (this.connectors.length > count) this.connectors.pop()?.dispose();
    // The floor of the mission is built again, so nothing is left open from another visit.
    this.rooms[active]?.dispose();
    this.connectors[active]?.dispose();
    for (let index = 0; index < count; index++) {
      if (index >= this.rooms.length || index === active) this.addFloor(index);
      const room = this.rooms[index];
      room?.group.position.copy(room.origin);
      room?.setBright(index !== active || isBright, true);
      if (room) room.group.visible = true;
      const connector = this.connectors[index];
      if (connector) connector.group.visible = true;
      if (index < count - 1 && index !== active) connector?.unlock();
    }
    this.active = active;
    this.rising = null;
    this.path = [];
    this.riding = null;
    this.waiting = [];
    this.traveling = false;
    this.mapOpen = false;
    this.enterFloor(active);
    const [x, z] = this.plan.start;
    this.character.group.position.copy(this.room.world(x, 0, z));
    this.character.group.rotation.y = Math.PI * 0.25;
    this.aimCamera();
    this.rig.update(0, true);
    this.prepareFloor(count);
  }

  /** Index of the floor where the player is. */
  get floor(): number {
    return this.visited;
  }

  get isMapOpen(): boolean {
    return this.mapOpen;
  }

  setPanelWidth(width: number): void {
    this.rig.setPanelWidth(width);
  }

  setMapOpen(open: boolean): void {
    this.mapOpen = open;
  }

  setHighlight(ids: number[], numbered: boolean): void {
    for (const [id, item] of this.activeRoom.items) {
      const index = ids.indexOf(id);
      item.setLit(index >= 0, numbered && index >= 0 ? index + 1 : null);
    }
  }

  openItem(id: number): void {
    this.activeRoom.items.get(id)?.setOpen();
  }

  brighten(): void {
    this.activeRoom.setBright(true, false);
  }

  showLoosePage(visible: boolean): void {
    this.activeRoom.loosePage.visible = visible;
  }

  setMarker(kind: InteractableKind | null): void {
    this.markerKind = kind;
  }

  /** Lights up the next floor and takes the player there. On the last floor, the player leaves the building. */
  async descend(): Promise<void> {
    const from = this.active;
    const connector = this.connectors[from];
    if (!connector) return;
    connector.unlock();
    if (from + 1 >= this.levels.length) {
      await this.leaveBuilding(connector);
      return;
    }
    this.prepareFloor(from + 1);
    const room = this.roomAt(from + 1);
    if (!room.group.visible) {
      room.group.visible = true;
      room.group.position.y = room.origin.y + RISE_FROM;
      room.setBright(false, true);
      this.rising = { floor: from + 1, amount: 0 };
    }
    this.active = from + 1;
    await this.travel(from, from + 1);
    this.prepareFloor(from + 2);
  }

  /** Takes the player to the floor right above or below, when it is already open. */
  async visit(floor: number): Promise<void> {
    if (!this.canVisit(floor)) return;
    await this.travel(this.visited, floor);
  }

  canVisit(floor: number): boolean {
    return floor >= 0 && floor <= this.active && Math.abs(floor - this.visited) === 1;
  }

  nearest(): Interactable | null {
    const player = this.character.group.position;
    let best: Interactable | null = null;
    let bestDistance = Infinity;
    for (const item of this.room.interactables) {
      const distance = Math.hypot(player.x - item.spot.x, player.z - item.spot.z);
      if (distance <= item.radius && distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    }
    return best;
  }

  toScreen(point: THREE.Vector3): { x: number; y: number } {
    const projected = point.clone().project(this.rig.camera);
    return { x: ((projected.x + 1) / 2) * window.innerWidth, y: ((1 - projected.y) / 2) * window.innerHeight };
  }

  update(delta: number, right: number, up: number): void {
    if (this.rooms.length === 0) return;
    this.time += delta;
    const direction = new THREE.Vector3(right - up, 0, -right - up);
    if (direction.lengthSq() > 0) {
      direction.normalize();
      this.mapOpen = false;
    }
    if (this.traveling) this.followPath(direction, delta);
    else this.move(direction, delta);
    this.character.update(delta, direction);
    for (const connector of this.connectors) connector.update(delta);
    if (this.riding) this.character.group.position.y = this.riding.cabinY;
    this.raiseFloor(delta);
    for (const room of this.rooms) if (room.group.visible) room.update(delta, this.time);
    this.updateLights();
    this.updateMarker();
    this.aimCamera();
    this.rig.update(delta);
    this.waiting = this.waiting.filter(({ test, resolve }) => {
      if (!test()) return true;
      resolve();
      return false;
    });
    this.renderer.render(this.scene, this.rig.camera);
  }

  private get room(): Room {
    return this.roomAt(this.visited);
  }

  private get activeRoom(): Room {
    return this.roomAt(this.active);
  }

  private get plan(): RoomPlan {
    return this.room.plan;
  }

  private roomAt(index: number): Room {
    const room = this.rooms[index];
    if (!room) throw new Error(`Floor ${index} is not built`);
    return room;
  }

  private addFloor(index: number): THREE.Group[] {
    const level = this.levels[index];
    const plan = this.plans[index];
    const origin = this.origins[index];
    if (!level || !plan || !origin) return [];
    const room = new Room(level, plan, origin);
    const connector = new Connector(plan.exit.kind, room.exitPoint(), plan.exit.side, plan.trim);
    this.rooms[index] = room;
    this.connectors[index] = connector;
    this.scene.add(room.group, connector.group);
    return [room.group, connector.group];
  }

  /** Builds a floor out of sight ahead of time, so that the walk down to it does not stutter. */
  private prepareFloor(index: number): void {
    if (index >= this.levels.length || this.rooms[index]) return;
    for (const group of this.addFloor(index)) {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) this.renderer.initTexture(value);
        }
      });
      group.visible = false;
    }
  }

  private get shownFloors(): number[] {
    return this.rooms.flatMap((room, index) => (room.group.visible ? [index] : []));
  }

  private enterFloor(index: number): void {
    this.visited = index;
    const { room } = this;
    this.lampLight.position.copy(room.lampAt);
    this.screenLight.position.copy(room.screenAt);
    this.ceilingLights.forEach((light, side) => {
      const place = room.ceilingAt[side];
      if (place) light.position.copy(place);
    });
    this.keyLight.position.set(-3.5, 13, 8).add(room.origin);
    this.keyLight.target.position.copy(room.origin);
  }

  private async travel(from: number, to: number): Promise<void> {
    const goesDown = to > from;
    const upper = Math.min(from, to);
    const connector = this.connectors[upper];
    const top = this.rooms[upper];
    const bottom = this.rooms[upper + 1];
    const entry = bottom?.plan.entry;
    if (!connector || !top || !bottom || !entry) return;
    this.mapOpen = false;
    this.traveling = true;
    this.travelFrame = this.frameOf([upper, upper + 1]);
    const length = CONNECTOR_LENGTH[connector.kind];
    // Far enough from the edge for the elevator not to hide the player.
    const inside = connector.point(-2, 0);
    const outside = connector.point(length + 0.9, -FLOOR_DROP);
    this.passageLight.position.copy(connector.lightAt);
    const near = goesDown ? "top" : "bottom";
    const far = goesDown ? "bottom" : "top";
    const [start, end] = goesDown ? [inside, outside] : [outside, inside];

    if (connector.kind === "stairs") {
      const steps = [
        connector.point(0.7, 0),
        connector.point(length - 0.9, -FLOOR_DROP),
      ];
      connector.setOpen("top", true);
      await this.walk([start]);
      await this.until(() => connector.isSettled("top") && !this.rising);
      await this.walk([...(goesDown ? steps : steps.reverse()), end]);
    } else {
      connector.sendCabin(near);
      await this.walk([start]);
      await this.until(() => connector.isCabinThere && !this.rising);
      connector.setOpen(near, true);
      await this.until(() => connector.isSettled(near));
      await this.walk([connector.point(length / 2, goesDown ? 0 : -FLOOR_DROP)]);
      connector.setOpen(near, false);
      await this.until(() => connector.isSettled(near));
      this.riding = connector;
      connector.sendCabin(far);
      await this.until(() => connector.isCabinThere);
      this.riding = null;
      connector.setOpen(far, true);
      await this.until(() => connector.isSettled(far));
      await this.walk([end]);
      connector.setOpen(far, false);
    }
    this.character.group.position.y = this.roomAt(to).origin.y;
    this.enterFloor(to);
    this.travelFrame = null;
    this.traveling = false;
  }

  private async leaveBuilding(connector: Connector): Promise<void> {
    this.traveling = true;
    this.travelFrame = this.frameOf(this.shownFloors);
    this.passageLight.position.copy(connector.lightAt);
    await this.walk([connector.point(-0.9, 0)]);
    connector.setOpen("top", true);
    await this.until(() => connector.isSettled("top"));
    await this.walk([connector.point(4.8, 0)]);
  }

  private walk(points: THREE.Vector3[]): Promise<void> {
    this.path = points;
    return this.until(() => this.path.length === 0);
  }

  private until(test: () => boolean): Promise<void> {
    return new Promise((resolve) => this.waiting.push({ test, resolve }));
  }

  private followPath(direction: THREE.Vector3, delta: number): void {
    direction.set(0, 0, 0);
    const target = this.path[0];
    if (!target) return;
    const player = this.character.group.position;
    const gap = target.clone().sub(player);
    const flat = Math.hypot(gap.x, gap.z);
    const step = PLAYER_SPEED * delta;
    if (flat <= step) {
      player.copy(target);
      this.path.shift();
      return;
    }
    player.addScaledVector(gap, step / flat);
    direction.set(gap.x, 0, gap.z).normalize();
  }

  private move(direction: THREE.Vector3, delta: number): void {
    const player = this.character.group.position;
    const step = PLAYER_SPEED * delta;
    const nextX = player.x + direction.x * step;
    if (!this.room.isBlocked(nextX, player.z)) player.x = nextX;
    const nextZ = player.z + direction.z * step;
    if (!this.room.isBlocked(player.x, nextZ)) player.z = nextZ;
  }

  private raiseFloor(delta: number): void {
    if (!this.rising) return;
    const { floor } = this.rising;
    const room = this.roomAt(floor);
    this.rising.amount = Math.min(1, this.rising.amount + delta / 1.5);
    const eased = 1 - (1 - this.rising.amount) ** 3;
    room.group.position.y = room.origin.y + RISE_FROM * (1 - eased);
    if (this.rising.amount < 1) return;
    const connector = this.connectors[floor];
    if (connector) connector.group.visible = true;
    this.rising = null;
  }

  private updateLights(): void {
    const { light } = this.room;
    for (const lamp of this.ceilingLights) lamp.intensity = light * 14;
    this.passageLight.intensity = this.traveling ? 26 : 0;
    const { loosePage } = this.activeRoom;
    this.pageLight.intensity = loosePage.visible ? 3 : 0;
    this.pageLight.position.copy(loosePage.position).add(this.activeRoom.origin);
    this.pageLight.position.y += 0.5;
  }

  private updateMarker(): void {
    // On another floor, the arrow shows the way back to the mission.
    const kind = this.visited === this.active ? this.markerKind : "door";
    const anchor = this.traveling ? null : (this.room.interactables.find((item) => item.kind === kind)?.anchor ?? null);
    this.marker.visible = anchor !== null && !this.mapOpen;
    if (!anchor) return;
    this.marker.position.copy(anchor);
    this.marker.position.y += 0.75 + Math.sin(this.time * 4) * 0.12;
    this.marker.rotation.y = this.time * 2;
  }

  private aimCamera(): void {
    if (this.travelFrame) {
      this.rig.lookAt(this.travelFrame, PULL_BACK_SPEED);
      return;
    }
    if (this.mapOpen) {
      this.rig.lookAt(this.frameOf(this.shownFloors), PULL_BACK_SPEED * 1.6);
      return;
    }
    const { minX, maxX, minZ, maxZ } = this.room.bounds;
    const middle = this.room.world((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    const offset = this.character.group.position.clone().sub(middle).multiplyScalar(FOLLOW_AMOUNT);
    this.rig.lookAt(this.frameOf([this.visited]), FOLLOW_SPEED, offset);
  }

  /** Points that show where the floors begin and end, for the camera. */
  private frameOf(floors: number[]): THREE.Vector3[] {
    return floors.flatMap((index) => {
      const room = this.roomAt(index);
      const { minX, maxX, minZ, maxZ } = room.bounds;
      const top = WALL_HEIGHT + 0.2;
      return [
        room.world(minX, top, minZ),
        room.world(maxX, top, minZ),
        room.world(minX, top, maxZ),
        room.world(minX, -0.9, maxZ),
        room.world(maxX, -0.9, minZ),
        room.world(maxX, -0.9, maxZ),
        room.exitPoint().add(new THREE.Vector3(0, top, 0)),
      ];
    });
  }

  private buildLights(): void {
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.03;
    this.keyLight.shadow.radius = 4;
    const frustum = this.keyLight.shadow.camera;
    frustum.left = -12;
    frustum.right = 12;
    frustum.top = 11;
    frustum.bottom = -11;
    frustum.far = 32;
    const fill = new THREE.DirectionalLight(0xffdcb0, 0.6);
    fill.position.set(10, 6, 3);
    this.scene.add(new THREE.HemisphereLight(0xa9bcf0, 0x4a3a36, 1.5), this.keyLight, this.keyLight.target, fill);
    this.scene.add(this.lampLight, this.screenLight, this.pageLight, this.passageLight, ...this.ceilingLights);
  }

  private buildMarker(): void {
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.4, 4),
      new THREE.MeshBasicMaterial({ color: 0xffcf5c, depthTest: false }),
    );
    arrow.rotation.x = Math.PI;
    arrow.renderOrder = 6;
    this.marker.add(arrow);
    this.scene.add(this.marker);
  }
}
