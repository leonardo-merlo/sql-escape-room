import * as THREE from "three";

const DIRECTION = new THREE.Vector3(1, 1.12, 1).normalize();
const FOV = 26;
const TANGENT = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const UP = new THREE.Vector3().crossVectors(DIRECTION, RIGHT).normalize();
/** Free space around what is on screen, in proportion to the whole. The keys stay at the bottom. */
const SIDE_MARGIN = 0.03;
const TOP_MARGIN = 0.04;
const BOTTOM_MARGIN = 0.12;
const FIT_STEPS = 6;

/** Camera that glides from one view of the building to another. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 600);
  private readonly center = new THREE.Vector3();
  private readonly targetCenter = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private distance = 34;
  private targetDistance = 34;
  /** Points that must be on screen, measured along the three directions of the camera. */
  private points: THREE.Vector3[] = [];
  private panelWidth = 0;
  private shiftX = 0;
  private shiftY = 0;
  private speed = 3;

  lookAt(points: THREE.Vector3[], speed: number, offset?: THREE.Vector3): void {
    this.points = points.map((point) => new THREE.Vector3(point.dot(RIGHT), point.dot(UP), point.dot(DIRECTION)));
    this.speed = speed;
    if (offset) this.offset.copy(offset);
    else this.offset.set(0, 0, 0);
  }

  setPanelWidth(width: number): void {
    this.panelWidth = width;
  }

  update(delta: number, atOnce = false): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const available = Math.max(320, width - this.panelWidth);
    const spare = this.fit(available / height);
    // With the computer open, the floor drops to the bottom so the objective card does not cover it.
    const shiftY = this.panelWidth > 0 ? (-spare * height) / 2 : 0;
    const ease = atOnce ? 1 : 1 - Math.exp(-delta * this.speed);
    const shiftEase = atOnce ? 1 : 1 - Math.exp(-delta * 9);
    this.center.lerp(this.targetCenter, ease);
    this.distance += (this.targetDistance - this.distance) * ease;
    this.shiftX += (this.panelWidth / 2 - this.shiftX) * shiftEase;
    this.shiftY += (shiftY - this.shiftY) * shiftEase;
    this.camera.aspect = width / height;
    this.camera.position.copy(this.center).addScaledVector(DIRECTION, this.distance);
    this.camera.lookAt(this.center);
    this.camera.setViewOffset(width, height, this.shiftX, this.shiftY, width, height);
    this.camera.updateMatrixWorld();
  }

  /** Finds the closest camera that sees every point. Returns the share of the height that is left free. */
  private fit(aspect: number): number {
    const { points } = this;
    if (points.length === 0) return 0;
    const depth = points.reduce((sum, point) => sum + point.z, 0) / points.length;
    let x = points.reduce((sum, point) => sum + point.x, 0) / points.length;
    let y = points.reduce((sum, point) => sum + point.y, 0) / points.length;
    let distance = 60;
    let spare = 0;
    for (let step = 0; step < FIT_STEPS; step++) {
      let left = Infinity;
      let right = -Infinity;
      let low = Infinity;
      let high = -Infinity;
      for (const point of points) {
        // Closer points look bigger, so each one is measured where it falls on the screen.
        const scale = distance / Math.max(1, distance - (point.z - depth));
        left = Math.min(left, (point.x - x) * scale);
        right = Math.max(right, (point.x - x) * scale);
        low = Math.min(low, (point.y - y) * scale);
        high = Math.max(high, (point.y - y) * scale);
      }
      const wide = (right - left) / (1 - SIDE_MARGIN * 2) / aspect;
      const tall = (high - low) / (1 - TOP_MARGIN - BOTTOM_MARGIN);
      const visible = Math.max(wide, tall);
      spare = 1 - tall / visible;
      x += (left + right) / 2;
      y += (low + high) / 2 - ((BOTTOM_MARGIN - TOP_MARGIN) * visible) / 2;
      distance = visible / (2 * TANGENT);
    }
    this.targetDistance = distance;
    this.targetCenter
      .set(0, 0, 0)
      .addScaledVector(RIGHT, x)
      .addScaledVector(UP, y)
      .addScaledVector(DIRECTION, depth)
      .add(this.offset);
    return spare;
  }
}
