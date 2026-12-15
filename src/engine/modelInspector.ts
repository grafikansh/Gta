import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { evaluateModelCompatibility } from '../game/rules';
import type { CharacterRecord, ModelFormat, ModelInspectionResult } from '../types/game';
import { fetchModelBufferWithProgress, type DownloadProgress } from './modelCache';

export interface ParsedModelTemplate {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  inspection: ModelInspectionResult;
}

export interface CharacterAnimationState {
  speed: number; // 0..11 m/s
  isGrounded: boolean;
  isAiming: boolean;
  isCrouching?: boolean;
  shootRecoil: number; // 0..1
  time: number;
}

export interface CharacterRigInstance {
  root: THREE.Group;
  weaponSocket: THREE.Object3D;
  updateAnimation: (dt: number, state: CharacterAnimationState) => void;
  setHitFlash: (active: boolean) => void;
  dispose: () => void;
}

const templateCache = new Map<string, ParsedModelTemplate>();

function collectGeometryStats(root: THREE.Object3D) {
  let meshCount = 0;
  let triangleCount = 0;
  const boneNameSet = new Set<string>();

  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneNameSet.add(obj.name);
    }
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      sm.skeleton?.bones.forEach((b) => boneNameSet.add(b.name));
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      meshCount += 1;
      const geo = mesh.geometry;
      if (geo) {
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (geo.attributes.position) {
          triangleCount += Math.floor(geo.attributes.position.count / 3);
        }
      }
    }
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  }

  return {
    meshCount,
    triangleCount,
    boneNames: Array.from(boneNameSet),
    rawSize: { x: size.x, y: size.y, z: size.z },
    minY: box.isEmpty() ? 0 : box.min.y,
  };
}

export async function parseAndInspectModelBuffer(
  buffer: ArrayBuffer,
  format: ModelFormat,
): Promise<ParsedModelTemplate> {
  if (format === 'glb' || format === 'gltf') {
    const loader = new GLTFLoader();
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
      (resolve, reject) => {
        loader.parse(
          buffer,
          '',
          (res) => resolve({ scene: res.scene, animations: res.animations || [] }),
          (err) => reject(err instanceof Error ? err : new Error(String(err))),
        );
      },
    );
    const stats = collectGeometryStats(gltf.scene);
    const inspection = evaluateModelCompatibility({
      format,
      meshCount: stats.meshCount,
      triangleCount: stats.triangleCount,
      boneNames: stats.boneNames,
      animationNames: gltf.animations.map((c) => c.name || 'Clip'),
      rawSize: stats.rawSize,
      minY: stats.minY,
    });
    return {
      scene: gltf.scene,
      clips: gltf.animations,
      inspection,
    };
  }

  // FBX
  const fbxLoader = new FBXLoader();
  const fbxRoot = fbxLoader.parse(buffer, '');
  const clips = fbxRoot.animations || [];
  const stats = collectGeometryStats(fbxRoot);
  const inspection = evaluateModelCompatibility({
    format: 'fbx',
    meshCount: stats.meshCount,
    triangleCount: stats.triangleCount,
    boneNames: stats.boneNames,
    animationNames: clips.map((c) => c.name || 'FBXClip'),
    rawSize: stats.rawSize,
    minY: stats.minY,
  });
  return {
    scene: fbxRoot,
    clips,
    inspection,
  };
}

export async function loadRemoteCharacterTemplate(
  char: CharacterRecord,
  onProgress?: (p: DownloadProgress) => void,
): Promise<ParsedModelTemplate> {
  const cacheKey = `${char.id}:${char.version}:${char.modelUrl}`;
  if (templateCache.has(cacheKey)) {
    onProgress?.({ loaded: 1, total: 1, pct: 100 });
    return templateCache.get(cacheKey)!;
  }

  const buffer = await fetchModelBufferWithProgress(char.modelUrl, onProgress);
  const parsed = await parseAndInspectModelBuffer(buffer, char.format);
  if (parsed.inspection.valid) {
    templateCache.set(cacheKey, parsed);
  }
  return parsed;
}

function findClip(clips: THREE.AnimationClip[], patterns: RegExp[]): THREE.AnimationClip | null {
  for (const pat of patterns) {
    const found = clips.find((c) => pat.test(c.name));
    if (found) return found;
  }
  return null;
}

function buildBoneMap(root: THREE.Object3D): Record<string, THREE.Object3D> {
  const map: Record<string, THREE.Object3D> = {};
  const patterns: Record<string, RegExp> = {
    hips: /(hips|pelvis|bip01_pelvis)/i,
    spine: /(spine1?|torso|chest)/i,
    head: /(head)/i,
    leftArm: /(left.*(upperarm|arm)|l_upperarm|arm_l)/i,
    leftForeArm: /(left.*(forearm|lowerarm)|l_forearm)/i,
    rightArm: /(right.*(upperarm|arm|shoulder)|r_upperarm|arm_r)/i,
    rightForeArm: /(right.*(forearm|lowerarm)|r_forearm)/i,
    leftUpLeg: /(left.*(upleg|thigh)|l_thigh|thigh_l)/i,
    leftLeg: /(left.*(leg|shin|calf)|l_calf)/i,
    rightUpLeg: /(right.*(upleg|thigh)|r_thigh|thigh_r)/i,
    rightLeg: /(right.*(leg|shin|calf)|r_calf)/i,
    rightHand: /(right.*hand|r_hand|hand_r)/i,
  };

  root.traverse((obj) => {
    if (!obj.name) return;
    for (const [slot, regex] of Object.entries(patterns)) {
      if (!map[slot] && regex.test(obj.name)) {
        map[slot] = obj;
      }
    }
  });
  return map;
}

/**
 * Instantiates a playable, grounded, animated CharacterRigInstance from either
 * a parsed GLB/GLTF/FBX template or a custom Object3D rig.
 */
export function instantiateCharacterRig(
  template: ParsedModelTemplate,
  scaleCorrection: number,
  rotationOffsetY: number,
  groundOffsetY: number,
  castShadows: boolean,
): CharacterRigInstance {
  const root = new THREE.Group();
  const modelHolder = new THREE.Group();
  const cloned = cloneSkinned(template.scene);

  cloned.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = castShadows;
      m.receiveShadow = castShadows;
      m.frustumCulled = false;
      // Ensure independent material instance for hit flashes without affecting template
      if (Array.isArray(m.material)) {
        m.material = m.material.map((mat) => mat.clone());
      } else if (m.material) {
        m.material = m.material.clone();
      }
    }
  });

  // Center custom models horizontally on X/Z so off-origin exports align with player shadow
  cloned.updateMatrixWorld(true);
  const preBox = new THREE.Box3().setFromObject(cloned);
  if (!preBox.isEmpty()) {
    const center = new THREE.Vector3();
    preBox.getCenter(center);
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
  }

  modelHolder.add(cloned);
  modelHolder.scale.setScalar(scaleCorrection || template.inspection.recommendedScale);
  modelHolder.rotation.y = rotationOffsetY;
  modelHolder.position.y = groundOffsetY;
  root.add(modelHolder);

  // Weapon socket attached to detected right hand or fallback shoulder mount
  const boneMap = buildBoneMap(cloned);
  const weaponSocket = new THREE.Group();
  if (boneMap.rightHand) {
    boneMap.rightHand.add(weaponSocket);
    weaponSocket.position.set(0, 0, 0.08);
  } else {
    root.add(weaponSocket);
    weaponSocket.position.set(0.32, 1.15, 0.28);
  }

  // Animation setup: prefer embedded clips -> retargeted bones -> procedural whole-body
  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runAction: THREE.AnimationAction | null = null;
  let jumpAction: THREE.AnimationAction | null = null;

  if (template.clips.length > 0) {
    mixer = new THREE.AnimationMixer(cloned);
    const idleClip = findClip(template.clips, [/idle/i, /stand/i, /breath/i]) || template.clips[0];
    const walkClip = findClip(template.clips, [/walk/i, /locomotion/i]) || template.clips[0];
    const runClip = findClip(template.clips, [/run/i, /sprint/i, /jog/i]) || walkClip;
    const jumpClip = findClip(template.clips, [/jump/i, /air/i, /fall/i]);

    idleAction = mixer.clipAction(idleClip);
    walkAction = mixer.clipAction(walkClip);
    runAction = mixer.clipAction(runClip);
    idleAction.play();
    walkAction.play();
    runAction.play();
    walkAction.setEffectiveWeight(0);
    runAction.setEffectiveWeight(0);
    if (jumpClip) {
      jumpAction = mixer.clipAction(jumpClip);
      jumpAction.play();
      jumpAction.setEffectiveWeight(0);
    }
  }

  // Save rest rotations for procedural bone retargeting
  const restEuler: Record<string, THREE.Euler> = {};
  for (const [k, b] of Object.entries(boneMap)) {
    restEuler[k] = b.rotation.clone();
  }

  let gaitPhase = 0;

  const updateAnimation = (dt: number, state: CharacterAnimationState) => {
    const speedRatio = Math.min(1, state.speed / 8.5);
    if (state.speed > 0.25) {
      gaitPhase += dt * (4.2 + state.speed * 1.15);
    }

    if (mixer && idleAction && walkAction && runAction) {
      if (!state.isGrounded && jumpAction) {
        idleAction.setEffectiveWeight(0);
        walkAction.setEffectiveWeight(0);
        runAction.setEffectiveWeight(0);
        jumpAction.setEffectiveWeight(1);
      } else {
        if (jumpAction) jumpAction.setEffectiveWeight(0);
        if (state.speed < 0.35) {
          idleAction.setEffectiveWeight(1);
          walkAction.setEffectiveWeight(0);
          runAction.setEffectiveWeight(0);
        } else if (state.speed < 5.4) {
          const t = (state.speed - 0.35) / 5.05;
          idleAction.setEffectiveWeight(1 - t);
          walkAction.setEffectiveWeight(t);
          runAction.setEffectiveWeight(0);
        } else {
          const t = Math.min(1, (state.speed - 5.4) / 3.5);
          idleAction.setEffectiveWeight(0);
          walkAction.setEffectiveWeight(1 - t);
          runAction.setEffectiveWeight(t);
        }
      }
      mixer.update(dt);
    } else if (Object.keys(boneMap).length >= 4) {
      // Procedural humanoid skeletal retargeting
      const swing = Math.sin(gaitPhase) * 0.65 * speedRatio;
      const breath = Math.sin(state.time * 2.4) * 0.03;
      const crouchHipBend = state.isCrouching ? 0.42 : 0;
      const crouchKneeBend = state.isCrouching ? 0.72 : 0;

      if (boneMap.spine) {
        boneMap.spine.rotation.x = restEuler.spine.x + speedRatio * 0.14 + breath + (state.isCrouching ? 0.16 : 0);
      }
      if (boneMap.leftUpLeg) {
        boneMap.leftUpLeg.rotation.x = restEuler.leftUpLeg.x + (state.isGrounded ? swing - crouchHipBend : -0.45);
      }
      if (boneMap.rightUpLeg) {
        boneMap.rightUpLeg.rotation.x = restEuler.rightUpLeg.x + (state.isGrounded ? -swing - crouchHipBend : 0.25);
      }
      if (boneMap.leftLeg) {
        boneMap.leftLeg.rotation.x = restEuler.leftLeg.x + (state.isGrounded ? Math.max(0, -swing) * 0.7 + crouchKneeBend : 0.6);
      }
      if (boneMap.rightLeg) {
        boneMap.rightLeg.rotation.x = restEuler.rightLeg.x + (state.isGrounded ? Math.max(0, swing) * 0.7 + crouchKneeBend : 0.4);
      }
      if (boneMap.leftArm) {
        boneMap.leftArm.rotation.x = restEuler.leftArm.x - swing * 0.85;
      }
      if (boneMap.rightArm) {
        const aimAngle = state.isAiming ? -1.25 - state.shootRecoil * 0.2 : -swing * 0.85;
        boneMap.rightArm.rotation.x = restEuler.rightArm.x + aimAngle;
      }
    }

    // Subtle squash-and-stretch + crouch stance + recoil + idle/stride bob on root holder
    const crouchScaleY = state.isCrouching && state.isGrounded ? 0.74 : 1;
    const crouchScaleXZ = state.isCrouching && state.isGrounded ? 1.07 : 1;
    const targetScaleY = (!state.isGrounded ? 1.07 : 1 + Math.sin(gaitPhase * 2) * 0.02 * speedRatio) * crouchScaleY;
    const targetScaleXZ = (!state.isGrounded ? 0.96 : 1) * crouchScaleXZ;
    const baseScale = scaleCorrection || template.inspection.recommendedScale;
    modelHolder.scale.y = THREE.MathUtils.damp(modelHolder.scale.y, baseScale * targetScaleY, 14, dt);
    modelHolder.scale.x = THREE.MathUtils.damp(modelHolder.scale.x, baseScale * targetScaleXZ, 14, dt);
    modelHolder.scale.z = THREE.MathUtils.damp(modelHolder.scale.z, baseScale * targetScaleXZ, 14, dt);

    if (!mixer && Object.keys(boneMap).length < 4) {
      // Pure procedural fallback for unrigged static models
      modelHolder.rotation.x = THREE.MathUtils.damp(
        modelHolder.rotation.x,
        speedRatio * 0.16 - state.shootRecoil * 0.12 + (state.isCrouching ? 0.12 : 0),
        12,
        dt,
      );
      modelHolder.rotation.z = THREE.MathUtils.damp(
        modelHolder.rotation.z,
        Math.sin(gaitPhase) * 0.07 * speedRatio,
        12,
        dt,
      );
      modelHolder.position.y =
        groundOffsetY * crouchScaleY + (state.isGrounded ? Math.abs(Math.sin(gaitPhase)) * 0.09 * speedRatio : 0.06);
    }

    if (!boneMap.rightHand) {
      weaponSocket.position.z = 0.28 - state.shootRecoil * 0.08;
      weaponSocket.position.y = (state.isCrouching ? 0.85 : 1.15) + Math.sin(state.time * 2.5) * 0.015;
    }
  };

  const setHitFlash = (active: boolean) => {
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mats = Array.isArray((child as THREE.Mesh).material)
          ? ((child as THREE.Mesh).material as THREE.MeshStandardMaterial[])
          : [(child as THREE.Mesh).material as THREE.MeshStandardMaterial];
        for (const m of mats) {
          if (m && m.emissive) {
            m.emissive.setHex(active ? 0xffffff : 0x000000);
            m.emissiveIntensity = active ? 0.85 : 0;
          }
        }
      }
    });
  };

  const dispose = () => {
    mixer?.stopAllAction();
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const raw = (child as THREE.Mesh).material;
        const mats: THREE.Material[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return {
    root,
    weaponSocket,
    updateAnimation,
    setHitFlash,
    dispose,
  };
}
