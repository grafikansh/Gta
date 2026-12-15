export type GameStateMode = 'title' | 'playing' | 'paused' | 'gameover';

export type GraphicsQuality = 'ultra_light' | 'balanced' | 'high';
export type ControlLayout = 'auto' | 'always' | 'compact';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  cameraSensitivity: number; // 0.3 - 2.5
  joystickSensitivity: number; // 0.5 - 2.0
  invertLookY: boolean;
  autoFollowCamera: boolean;
  soundVolume: number; // 0 - 1
  musicVolume: number; // 0 - 1
  fpsCap: 30 | 60;
  controlLayout: ControlLayout;
  muted: boolean;
}

export type ModelFormat = 'glb' | 'gltf' | 'fbx';
export type AnimationMode = 'clips' | 'retargeted' | 'procedural' | 'incompatible';
export type CompatibilityStatus = 'compatible' | 'procedural_fallback' | 'incompatible';

export interface CharacterRecord {
  id: string;
  name: string;
  description: string;
  format: ModelFormat;
  modelUrl: string; // '/api/models/...' or 'builtin://...'
  thumbnailDataUrl: string;
  status: 'draft' | 'published';
  scaleCorrection: number;
  rotationOffsetY: number;
  groundOffsetY: number;
  hasSkeleton: boolean;
  boneCount: number;
  hasAnimations: boolean;
  animationMode: AnimationMode;
  animationNames: string[];
  compatibilityStatus: CompatibilityStatus;
  compatibilityReport: string;
  fileSizeBytes: number;
  accentColor: string;
  authorUid: string;
  version: number;
  isBuiltIn?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModelInspectionResult {
  valid: boolean;
  format: ModelFormat;
  hasSkeleton: boolean;
  boneCount: number;
  boneNames: string[];
  matchedHumanoidBones: Record<string, string>;
  hasAnimations: boolean;
  animationNames: string[];
  animationMode: AnimationMode;
  compatibilityStatus: CompatibilityStatus;
  compatibilityReport: string;
  meshCount: number;
  triangleCount: number;
  rawSize: { x: number; y: number; z: number };
  recommendedScale: number;
  recommendedGroundOffsetY: number;
  recommendedRotationOffsetY: number;
}

export type WeaponId = 'pulse_pistol' | 'tactical_smg' | 'plasma_rifle' | 'heavy_shotgun';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  fireRateMs: number;
  magSize: number;
  reloadTimeSec: number;
  range: number;
  spread: number;
  pellets: number;
  muzzleColor: string;
  auto: boolean;
}

export interface WeaponInventorySlot {
  id: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
  unlocked: boolean;
}

export type EnemyArchetype = 'chaser' | 'kiter' | 'charger';

export interface MissionObjective {
  id: string;
  label: string;
  type: 'eliminate' | 'collect_weapon' | 'reach_zone' | 'defend_zone';
  targetCount: number;
  targetZone?: { x: number; z: number; radius: number; label: string };
  targetWeaponId?: WeaponId;
}

export interface MissionDef {
  id: string;
  title: string;
  district: string;
  description: string;
  difficulty: 'Standard' | 'Hard' | 'Elite';
  objectives: MissionObjective[];
  rewardScore: number;
}

export interface MissionState {
  activeMissionId: string | null;
  objectiveProgress: Record<string, number>;
  completedMissionIds: string[];
  defendTimer: number;
}

export interface WorldBox {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  district: string;
  kind: 'building' | 'cover' | 'landmark';
}

export interface WorldLandmark {
  id: string;
  name: string;
  district: string;
  x: number;
  z: number;
  kind: 'plaza' | 'combat' | 'residential' | 'harbor' | 'outpost';
}

export interface PickupSpawn {
  id: string;
  kind: 'weapon' | 'medkit';
  weaponId?: WeaponId;
  x: number;
  z: number;
  label: string;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  medkits: number;
  score: number;
  kills: number;
  activeCharacterId: string;
  activeCharacterName: string;
  activeWeaponId: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  isAiming: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  weapons: WeaponInventorySlot[];
  nearbyPickupLabel: string | null;
  activeMissionId: string | null;
  activeMissionTitle: string | null;
  activeObjectiveText: string | null;
  waypoint: { x: number; z: number; label: string } | null;
  playerPos: { x: number; y: number; z: number; yaw: number };
  enemiesOnMap: Array<{ x: number; z: number; archetype: EnemyArchetype; hpRatio: number }>;
  activePickups: Array<{ id: string; kind: 'weapon' | 'medkit'; x: number; z: number; label: string }>;
  hitmarkerAt: number;
  damageFlashAt: number;
  notification: { text: string; tone: 'info' | 'success' | 'warn'; id: number } | null;
  modelLoadProgress: { name: string; pct: number } | null;
  fps: number;
}
