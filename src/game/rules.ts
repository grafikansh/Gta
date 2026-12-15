import type {
  AnimationMode,
  CompatibilityStatus,
  EnemyArchetype,
  GameSettings,
  MissionDef,
  MissionState,
  ModelFormat,
  ModelInspectionResult,
  WeaponDef,
  WeaponInventorySlot,
  WorldBox,
} from '../types/game';
import { WORLD_RADIUS } from './worldData';

export interface Vec2 {
  x: number;
  z: number;
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'ultra_light',
  cameraSensitivity: 1.0,
  joystickSensitivity: 1.0,
  invertLookY: false,
  autoFollowCamera: true,
  soundVolume: 0.75,
  musicVolume: 0.45,
  fpsCap: 60,
  controlLayout: 'auto',
  muted: false,
};

/**
 * Resolves circle-vs-AABB collisions and clamps within playable world perimeter.
 */
export function resolveCircleAABBCollision(
  x: number,
  z: number,
  radius: number,
  boxes: readonly WorldBox[],
  maxRadius = WORLD_RADIUS - 4,
): Vec2 {
  let rx = Math.max(-maxRadius, Math.min(maxRadius, x));
  let rz = Math.max(-maxRadius, Math.min(maxRadius, z));

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const halfW = b.w * 0.5;
    const halfD = b.d * 0.5;
    const closestX = Math.max(b.x - halfW, Math.min(b.x + halfW, rx));
    const closestZ = Math.max(b.z - halfD, Math.min(b.z + halfD, rz));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Inside AABB: push out along shallowest axis
        const penLeft = Math.abs(rx - (b.x - halfW));
        const penRight = Math.abs(b.x + halfW - rx);
        const penTop = Math.abs(rz - (b.z - halfD));
        const penBottom = Math.abs(b.z + halfD - rz);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) rx = b.x - halfW - radius;
        else if (minPen === penRight) rx = b.x + halfW + radius;
        else if (minPen === penTop) rz = b.z - halfD - radius;
        else rz = b.z + halfD + radius;
      }
    }
  }

  return { x: rx, z: rz };
}

/**
 * Computes weapon damage with range falloff and precision aim bonus.
 */
export function calculateWeaponDamage(
  weapon: WeaponDef,
  distance: number,
  isAiming: boolean,
): number {
  if (distance > weapon.range) return 0;
  const falloffStart = weapon.range * 0.55;
  let multiplier = 1;
  if (distance > falloffStart) {
    const t = (distance - falloffStart) / (weapon.range - falloffStart);
    multiplier = Math.max(0.45, 1 - t * 0.55);
  }
  const aimBonus = isAiming ? 1.15 : 1;
  return Math.round(weapon.damage * multiplier * aimBonus);
}

/**
 * Reloads a weapon slot from reserve ammo cleanly.
 */
export function applyWeaponReload(
  slot: WeaponInventorySlot,
  magSize: number,
): WeaponInventorySlot {
  const needed = Math.max(0, magSize - slot.ammoInMag);
  if (needed === 0 || slot.reserveAmmo <= 0) return slot;
  const loaded = Math.min(needed, slot.reserveAmmo);
  return {
    ...slot,
    ammoInMag: slot.ammoInMag + loaded,
    reserveAmmo: slot.reserveAmmo - loaded,
  };
}

export interface EnemyAiStateInput {
  id: string;
  archetype: EnemyArchetype;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  attackCooldown: number;
  telegraphTimer: number;
  strafeDir: number;
}

export interface EnemyPolicyResult {
  moveX: number;
  moveZ: number;
  speedMultiplier: number;
  shouldTelegraph: boolean;
  shouldFire: boolean;
  lookAtPlayer: boolean;
}

/**
 * Computes distinct movement & attack decisions for the 3 enemy archetypes:
 * - chaser: aggressive pursuit + slight flank offset
 * - kiter: maintains 12-18m tactical range, strafes laterally, fires bursts
 * - charger: stalks within 16m, pauses to telegraph (0.55s), then lunges fast
 */
export function computeEnemyPolicy(
  enemy: EnemyAiStateInput,
  playerX: number,
  playerZ: number,
): EnemyPolicyResult {
  const dx = playerX - enemy.x;
  const dz = playerZ - enemy.z;
  const dist = Math.hypot(dx, dz);

  if (dist < 0.001) {
    return {
      moveX: 0,
      moveZ: 0,
      speedMultiplier: 0,
      shouldTelegraph: false,
      shouldFire: false,
      lookAtPlayer: true,
    };
  }

  const nx = dx / dist;
  const nz = dz / dist;
  const perpX = -nz * enemy.strafeDir;
  const perpZ = nx * enemy.strafeDir;

  if (dist > 44) {
    // Out of combat detection range: idle patrol drift
    return {
      moveX: perpX * 0.4,
      moveZ: perpZ * 0.4,
      speedMultiplier: 0.4,
      shouldTelegraph: false,
      shouldFire: false,
      lookAtPlayer: false,
    };
  }

  if (enemy.archetype === 'chaser') {
    if (dist > 2.2) {
      return {
        moveX: nx * 0.88 + perpX * 0.25,
        moveZ: nz * 0.88 + perpZ * 0.25,
        speedMultiplier: 1.05,
        shouldTelegraph: false,
        shouldFire: false,
        lookAtPlayer: true,
      };
    }
    return {
      moveX: 0,
      moveZ: 0,
      speedMultiplier: 0,
      shouldTelegraph: enemy.attackCooldown <= 0 && enemy.telegraphTimer <= 0,
      shouldFire: enemy.telegraphTimer > 0 && enemy.telegraphTimer <= 0.05,
      lookAtPlayer: true,
    };
  }

  if (enemy.archetype === 'kiter') {
    let forward = 0;
    if (dist > 18) forward = 0.8;
    else if (dist < 11) forward = -0.85;
    const mx = nx * forward + perpX * 0.7;
    const mz = nz * forward + perpZ * 0.7;
    const len = Math.hypot(mx, mz) || 1;
    return {
      moveX: mx / len,
      moveZ: mz / len,
      speedMultiplier: 0.85,
      shouldTelegraph: dist <= 26 && enemy.attackCooldown <= 0 && enemy.telegraphTimer <= 0,
      shouldFire: enemy.telegraphTimer > 0 && enemy.telegraphTimer <= 0.05,
      lookAtPlayer: true,
    };
  }

  // charger
  if (enemy.telegraphTimer > 0) {
    // Windup stance or lunge burst
    const isLunging = enemy.telegraphTimer <= 0.22;
    return {
      moveX: isLunging ? nx : 0,
      moveZ: isLunging ? nz : 0,
      speedMultiplier: isLunging ? 2.15 : 0,
      shouldTelegraph: false,
      shouldFire: isLunging && dist < 2.6,
      lookAtPlayer: true,
    };
  }

  if (dist <= 15 && enemy.attackCooldown <= 0) {
    return {
      moveX: 0,
      moveZ: 0,
      speedMultiplier: 0,
      shouldTelegraph: true,
      shouldFire: false,
      lookAtPlayer: true,
    };
  }

  return {
    moveX: nx,
    moveZ: nz,
    speedMultiplier: 0.9,
    shouldTelegraph: false,
    shouldFire: false,
    lookAtPlayer: true,
  };
}

/**
 * Updates mission objective progress purely and returns updated state + completion flag.
 */
export function advanceMissionProgress(
  mission: MissionDef,
  state: MissionState,
  event:
    | { type: 'kill' }
    | { type: 'collect_weapon'; weaponId: string }
    | { type: 'position'; x: number; z: number; dt: number },
): { nextState: MissionState; completedNow: boolean } {
  if (state.activeMissionId !== mission.id) {
    return { nextState: state, completedNow: false };
  }

  const nextProgress = { ...state.objectiveProgress };
  let nextDefendTimer = state.defendTimer;

  for (const obj of mission.objectives) {
    const prev = nextProgress[obj.id] ?? 0;
    if (prev >= obj.targetCount) continue;

    if (event.type === 'kill' && obj.type === 'eliminate') {
      nextProgress[obj.id] = Math.min(obj.targetCount, prev + 1);
    } else if (
      event.type === 'collect_weapon' &&
      obj.type === 'collect_weapon' &&
      obj.targetWeaponId === event.weaponId
    ) {
      nextProgress[obj.id] = obj.targetCount;
    } else if (event.type === 'position' && obj.targetZone) {
      const dist = Math.hypot(event.x - obj.targetZone.x, event.z - obj.targetZone.z);
      if (dist <= obj.targetZone.radius) {
        if (obj.type === 'reach_zone') {
          nextProgress[obj.id] = obj.targetCount;
        } else if (obj.type === 'defend_zone') {
          nextDefendTimer = Math.min(obj.targetCount, nextDefendTimer + event.dt);
          nextProgress[obj.id] = Math.floor(nextDefendTimer);
        }
      }
    }
  }

  const allDone = mission.objectives.every(
    (obj) => (nextProgress[obj.id] ?? 0) >= obj.targetCount,
  );

  if (allDone) {
    const completedIds = state.completedMissionIds.includes(mission.id)
      ? state.completedMissionIds
      : [...state.completedMissionIds, mission.id];
    return {
      nextState: {
        activeMissionId: null,
        objectiveProgress: {},
        completedMissionIds: completedIds,
        defendTimer: 0,
      },
      completedNow: true,
    };
  }

  return {
    nextState: {
      ...state,
      objectiveProgress: nextProgress,
      defendTimer: nextDefendTimer,
    },
    completedNow: false,
  };
}

export interface PlayerSwitchSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  cameraYaw: number;
  cameraPitch: number;
  hp: number;
  activeCharacterId: string;
  activeMissionId: string | null;
  score: number;
}

/**
 * Pure GTA-style character switch state transition:
 * changes activeCharacterId while strictly preserving world position, camera angle, HP, mission, and score.
 */
export function applyCharacterSwitchSnapshot(
  current: PlayerSwitchSnapshot,
  targetCharacterId: string,
): PlayerSwitchSnapshot {
  if (!targetCharacterId || current.activeCharacterId === targetCharacterId) {
    return current;
  }
  return {
    ...current,
    activeCharacterId: targetCharacterId,
  };
}

export interface RawModelStats {
  format: ModelFormat;
  meshCount: number;
  triangleCount: number;
  boneNames: string[];
  animationNames: string[];
  rawSize: { x: number; y: number; z: number };
  minY: number;
  parseError?: string;
}

const HUMANOID_BONE_PATTERNS: Record<string, RegExp> = {
  hips: /(hips|pelvis|root|bip01_pelvis)/i,
  spine: /(spine|torso|abdomen)/i,
  head: /(head|neck)/i,
  leftArm: /(left.*(upperarm|arm|shoulder)|l_upperarm|arm_l)/i,
  leftForeArm: /(left.*(forearm|lowerarm)|l_forearm|forearm_l)/i,
  rightArm: /(right.*(upperarm|arm|shoulder)|r_upperarm|arm_r)/i,
  rightForeArm: /(right.*(forearm|lowerarm)|r_forearm|forearm_r)/i,
  leftUpLeg: /(left.*(upleg|thigh)|l_thigh|thigh_l)/i,
  leftLeg: /(left.*(leg|shin|calf)|l_calf|shin_l)/i,
  rightUpLeg: /(right.*(upleg|thigh)|r_thigh|thigh_r)/i,
  rightLeg: /(right.*(leg|shin|calf)|r_calf|shin_r)/i,
};

/**
 * Inspects parsed 3D model geometry/rig stats and decides compatibility,
 * auto-scale to ~1.82m humanoid height, ground offset, and animation strategy.
 */
export function evaluateModelCompatibility(stats: RawModelStats): ModelInspectionResult {
  if (stats.parseError) {
    return {
      valid: false,
      format: stats.format,
      hasSkeleton: false,
      boneCount: 0,
      boneNames: [],
      matchedHumanoidBones: {},
      hasAnimations: false,
      animationNames: [],
      animationMode: 'incompatible',
      compatibilityStatus: 'incompatible',
      compatibilityReport: `Incompatible model: ${stats.parseError}`,
      meshCount: stats.meshCount,
      triangleCount: stats.triangleCount,
      rawSize: stats.rawSize,
      recommendedScale: 1,
      recommendedGroundOffsetY: 0,
      recommendedRotationOffsetY: 0,
    };
  }

  if (stats.meshCount === 0 || stats.triangleCount === 0) {
    return {
      valid: false,
      format: stats.format,
      hasSkeleton: stats.boneNames.length > 0,
      boneCount: stats.boneNames.length,
      boneNames: stats.boneNames,
      matchedHumanoidBones: {},
      hasAnimations: stats.animationNames.length > 0,
      animationNames: stats.animationNames,
      animationMode: 'incompatible',
      compatibilityStatus: 'incompatible',
      compatibilityReport: 'Incompatible model: no renderable mesh geometry found.',
      meshCount: stats.meshCount,
      triangleCount: stats.triangleCount,
      rawSize: stats.rawSize,
      recommendedScale: 1,
      recommendedGroundOffsetY: 0,
      recommendedRotationOffsetY: 0,
    };
  }

  const height = Math.max(stats.rawSize.y, 0.0001);
  const maxDim = Math.max(stats.rawSize.x, stats.rawSize.y, stats.rawSize.z);
  if (!Number.isFinite(height) || !Number.isFinite(maxDim) || maxDim < 0.0001) {
    return {
      valid: false,
      format: stats.format,
      hasSkeleton: false,
      boneCount: 0,
      boneNames: [],
      matchedHumanoidBones: {},
      hasAnimations: false,
      animationNames: [],
      animationMode: 'incompatible',
      compatibilityStatus: 'incompatible',
      compatibilityReport: 'Incompatible model: degenerate or invalid bounding volume.',
      meshCount: stats.meshCount,
      triangleCount: stats.triangleCount,
      rawSize: stats.rawSize,
      recommendedScale: 1,
      recommendedGroundOffsetY: 0,
      recommendedRotationOffsetY: 0,
    };
  }

  // Normalize target character height to ~1.82 meters
  const targetHeight = 1.82;
  const recommendedScale = Number((targetHeight / height).toFixed(4));
  const recommendedGroundOffsetY = Number((-stats.minY * recommendedScale).toFixed(4));

  const matchedHumanoidBones: Record<string, string> = {};
  for (const [slot, regex] of Object.entries(HUMANOID_BONE_PATTERNS)) {
    const match = stats.boneNames.find((b) => regex.test(b));
    if (match) matchedHumanoidBones[slot] = match;
  }

  const hasSkeleton = stats.boneNames.length > 0;
  const hasAnimations = stats.animationNames.length > 0;
  const matchedBoneCount = Object.keys(matchedHumanoidBones).length;

  let animationMode: AnimationMode = 'procedural';
  let compatibilityStatus: CompatibilityStatus = 'procedural_fallback';
  let compatibilityReport = '';

  if (hasAnimations && stats.triangleCount <= 180000) {
    animationMode = 'clips';
    compatibilityStatus = 'compatible';
    compatibilityReport = `Ready: ${stats.animationNames.length} embedded animation clip(s) and ${stats.boneNames.length} bone(s) detected.`;
  } else if (hasSkeleton && matchedBoneCount >= 4) {
    animationMode = 'retargeted';
    compatibilityStatus = 'compatible';
    compatibilityReport = `Skeleton detected (${matchedBoneCount} humanoid joints mapped) — procedural skeletal retargeting enabled.`;
  } else if (stats.triangleCount > 250000) {
    return {
      valid: false,
      format: stats.format,
      hasSkeleton,
      boneCount: stats.boneNames.length,
      boneNames: stats.boneNames,
      matchedHumanoidBones,
      hasAnimations,
      animationNames: stats.animationNames,
      animationMode: 'incompatible',
      compatibilityStatus: 'incompatible',
      compatibilityReport: `Incompatible for mobile/TV: ${stats.triangleCount.toLocaleString()} triangles exceeds 250,000 budget.`,
      meshCount: stats.meshCount,
      triangleCount: stats.triangleCount,
      rawSize: stats.rawSize,
      recommendedScale,
      recommendedGroundOffsetY,
      recommendedRotationOffsetY: 0,
    };
  } else {
    animationMode = 'procedural';
    compatibilityStatus = 'procedural_fallback';
    compatibilityReport = hasSkeleton
      ? 'Non-standard skeleton — automatic procedural locomotion applied.'
      : 'Static mesh without animations — automatic procedural locomotion applied.';
  }

  return {
    valid: true,
    format: stats.format,
    hasSkeleton,
    boneCount: stats.boneNames.length,
    boneNames: stats.boneNames,
    matchedHumanoidBones,
    hasAnimations,
    animationNames: stats.animationNames,
    animationMode,
    compatibilityStatus,
    compatibilityReport,
    meshCount: stats.meshCount,
    triangleCount: stats.triangleCount,
    rawSize: stats.rawSize,
    recommendedScale,
    recommendedGroundOffsetY,
    recommendedRotationOffsetY: 0,
  };
}

export interface CameraRigInput {
  isAiming: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
}

export interface CameraRigTargets {
  fov: number;
  distance: number;
  shoulderOffset: number;
  pivotHeight: number;
}

export function computeCameraRigTargets(input: CameraRigInput): CameraRigTargets {
  if (input.isAiming) {
    return {
      fov: 44,
      distance: 2.65,
      shoulderOffset: 0.78,
      pivotHeight: input.isCrouching ? 1.12 : 1.6,
    };
  }
  if (input.isSprinting && !input.isCrouching) {
    return {
      fov: 68,
      distance: 5.5,
      shoulderOffset: 0.86,
      pivotHeight: 1.66,
    };
  }
  return {
    fov: 62,
    distance: input.isCrouching ? 4.4 : 5.0,
    shoulderOffset: 0.85,
    pivotHeight: input.isCrouching ? 1.12 : 1.64,
  };
}

export function clampCameraPitch(pitch: number): number {
  return Math.max(-0.26, Math.min(0.95, pitch));
}

export function computePlayerMotionParams(opts: {
  isAiming: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  baseSpread: number;
}): { maxSpeed: number; spread: number } {
  const maxSpeed = opts.isCrouching
    ? 3.4
    : opts.isAiming
      ? 3.9
      : opts.isSprinting
        ? 9.2
        : 6.0;
  let spread = opts.baseSpread;
  if (opts.isAiming) spread *= 0.42;
  if (opts.isCrouching) spread *= 0.65;
  return { maxSpeed, spread };
}

/**
 * Tracks multiple simultaneous touch/pointer inputs independently by pointerId
 * so joystick, camera drag, fire, aim, crouch, sprint, and jump never block each other.
 */
export class MultiTouchActionTracker<T extends string = string> {
  private activePointers = new Map<number, T>();

  press(pointerId: number, action: T): T[] {
    this.activePointers.set(pointerId, action);
    return this.getActiveActions();
  }

  release(pointerId: number): T | null {
    const prev = this.activePointers.get(pointerId) ?? null;
    this.activePointers.delete(pointerId);
    return prev;
  }

  hasAction(action: T): boolean {
    for (const val of this.activePointers.values()) {
      if (val === action) return true;
    }
    return false;
  }

  getActiveActions(): T[] {
    return Array.from(new Set(this.activePointers.values()));
  }

  activeCount(): number {
    return this.activePointers.size;
  }

  clear(): void {
    this.activePointers.clear();
  }
}
