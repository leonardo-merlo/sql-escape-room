import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { CharacterBody, CharacterLook } from "./character-types";

/** Ground speed at which the walk animation was drawn. */
const WALK_SPEED = 4.3;
const BLEND_SPEED = 9;
/** Share of its own color that a character always shows, so it stays readable in dark rooms. */
const SELF_LIGHT = 0.14;

const files = new Map<CharacterLook["model"], Promise<GLTF>>();

/** Each file is downloaded once, even if the character shows up on several floors. */
function loadFile(model: CharacterLook["model"]): Promise<GLTF> {
  const known = files.get(model);
  if (known) return known;
  const file = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${model}.glb`).then((gltf) => {
    prepare(gltf.scene);
    return gltf;
  });
  files.set(model, file);
  // A failed download is forgotten, so the next floor can try again.
  file.catch(() => files.delete(model));
  return file;
}

function prepare(scene: THREE.Object3D): void {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    // The box used to skip off-screen objects does not follow the animation.
    object.frustumCulled = false;
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${SELF_LIGHT.toFixed(2)};`,
        );
      };
    }
  });
}

/** Smooth 3D model with a skeleton, animated by the clips saved in the file. */
class ModelBody implements CharacterBody {
  readonly group: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly idle: THREE.AnimationAction;
  private readonly walk: THREE.AnimationAction;
  private walking = 0;

  constructor(gltf: GLTF) {
    this.group = clone(gltf.scene);
    this.mixer = new THREE.AnimationMixer(this.group);
    this.idle = this.play(gltf, "idle");
    this.walk = this.play(gltf, "walk");
    this.walk.setEffectiveWeight(0);
    this.mixer.update(0);
  }

  update(delta: number, speed: number): void {
    const target = speed > 0 ? 1 : 0;
    if (target === 1 && this.walking < 0.02) this.walk.time = 0;
    this.walking += (target - this.walking) * Math.min(1, delta * BLEND_SPEED);
    this.walk.setEffectiveWeight(this.walking);
    this.idle.setEffectiveWeight(1 - this.walking);
    if (speed > 0) this.walk.timeScale = THREE.MathUtils.clamp(speed / WALK_SPEED, 0.6, 1.2);
    this.mixer.update(delta);
  }

  private play(gltf: GLTF, name: string): THREE.AnimationAction {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (!clip) throw new Error(`Animation "${name}" is missing from the character model`);
    return this.mixer.clipAction(clip).play();
  }
}

export async function loadModelBody(look: CharacterLook): Promise<CharacterBody> {
  return new ModelBody(await loadFile(look.model));
}
