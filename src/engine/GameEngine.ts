import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  advanceMissionProgress,
  applyWeaponReload,
  calculateWeaponDamage,
  clampCameraPitch,
  computeCameraRigTargets,
  computeEnemyPolicy,
  computePlayerMotionParams,
  resolveCircleAABBCollision,
} from '../game/rules';
import {
  ENEMY_PATROL_ANCHORS,
  MISSIONS,
  PLAYER_SPAWN,
  WEAPONS,
  WORLD_BUILDINGS,
} from '../game/worldData';
import type {
  CharacterRecord,
  EnemyArchetype,
  GameSettings,
  GameStateMode,
  HudSnapshot,
  MissionState,
  WeaponId,
  WeaponInventorySlot,
} from '../types/game';
import { soundEngine } from './audio';
import {
  instantiateCharacterRig,
  loadRemoteCharacterTemplate,
  type CharacterRigInstance,
  type ParsedModelTemplate,
} from './modelInspector';
import {
  BUILTIN_STARTER_CHARACTERS,
  createWeaponMesh,
  getStarterCharacterTemplate,
} from './starterCharacters';
import { createProceduralTextures } from './textures';
import { buildOpenWorld } from './worldBuilder';

// Pre-allocated scratch math objects (Zero GC inside RAF loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _dummy = new THREE.Object3D();

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

interface TracerSlot {
  line: THREE.Line;
  life: number;
}

interface EnemyActor {
  id: string;
  archetype: EnemyArchetype;
  rig: CharacterRigInstance;
  shadow: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackCooldown: number;
  telegraphTimer: number;
  hitFlashTimer: number;
  koTimer: number;
  dead: boolean;
  strafeDir: number;
  weaponGroup: THREE.Object3D;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameStateChange: (mode: GameStateMode) => void;
  onMissionComplete: (missionTitle: string, rewardScore: number) => void;
}

const MAX_PARTICLES = 64;
const MAX_ENEMIES = 7;

export const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private textures: ReturnType<typeof createProceduralTextures>;
  private world: ReturnType<typeof buildOpenWorld>;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private lastTickTime = 0;
  private hudEmitAccum = 0;
  private fpsCounter = 60;

  private mode: GameStateMode = 'title';
  private settings: GameSettings;
  private availableCharacters: CharacterRecord[] = [...BUILTIN_STARTER_CHARACTERS];

  // Player state
  private playerGroup = new THREE.Group();
  private playerShadow: THREE.Mesh;
  private playerRig: CharacterRigInstance | null = null;
  private playerWeaponGroup: THREE.Object3D | null = null;
  private activeCharacter: CharacterRecord = BUILTIN_STARTER_CHARACTERS[0];
  private px = PLAYER_SPAWN.x;
  private py = 0;
  private pz = PLAYER_SPAWN.z;
  private vy = 0;
  private playerYaw = PLAYER_SPAWN.yaw;
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private hp = 100;
  private maxHp = 100;
  private stamina = 100;
  private medkits = 1;
  private score = 0;
  private kills = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private shootRecoil = 0;
  private playerHitFlash = 0;
  private footstepAccum = 0;
  private transformBurstTimer = 0;
  private transformRing: THREE.Mesh;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.22;
  private targetCamYaw = 0;
  private targetCamPitch = 0.22;
  private camVelYaw = 0;
  private camVelPitch = 0;
  private manualCameraCooldown = 0;
  private camCurrentDist = 5.0;
  private camCurrentShoulder = 0.85;
  private camCurrentPivotY = 1.64;
  private camInitialized = false;
  private camPos = new THREE.Vector3(0.85, 3.3, 23);
  private camLook = new THREE.Vector3(0.85, 1.2, 4);
  private raycaster = new THREE.Raycaster();

  // Weapons
  private activeWeaponId: WeaponId = 'pulse_pistol';
  private weapons: WeaponInventorySlot[] = [
    { id: 'pulse_pistol', ammoInMag: 12, reserveAmmo: 96, unlocked: true },
    { id: 'tactical_smg', ammoInMag: 30, reserveAmmo: 90, unlocked: false },
    { id: 'plasma_rifle', ammoInMag: 24, reserveAmmo: 72, unlocked: false },
    { id: 'heavy_shotgun', ammoInMag: 6, reserveAmmo: 24, unlocked: false },
  ];
  private fireCooldown = 0;
  private reloadTimer = 0;
  private isReloading = false;
  private isAiming = false;
  private isCrouching = false;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private touchShooting = false;
  private mouseShooting = false;
  private sprinting = false;

  // Missions & Waypoint
  private missionState: MissionState = {
    activeMissionId: MISSIONS[0].id,
    objectiveProgress: {},
    completedMissionIds: [],
    defendTimer: 0,
  };
  private customWaypoint: { x: number; z: number; label: string } | null = null;

  // Notifications & Loading progress
  private notification: HudSnapshot['notification'] = null;
  private notifId = 0;
  private notifTimer = 0;
  private hitmarkerAt = 0;
  private damageFlashAt = 0;
  private modelLoadProgress: HudSnapshot['modelLoadProgress'] = null;
  private switchToken = 0;

  // Enemies & Pooled VFX
  private enemies: EnemyActor[] = [];
  private enemySpawnTimer = 1.5;
  private particles: ParticleSlot[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;
  private tracers: TracerSlot[] = [];

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && this.settings.graphicsQuality !== 'ultra_light',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.applyQualitySettings(this.settings);
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.0095);

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      260,
    );

    // Studio PBR environment reflection + Warm/Cool lighting
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.9);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.keyLight.position.set(42, 68, 36);
    this.keyLight.castShadow = !isSoftwareGl && this.settings.graphicsQuality === 'high';
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -65;
    this.keyLight.shadow.camera.right = 65;
    this.keyLight.shadow.camera.top = 65;
    this.keyLight.shadow.camera.bottom = -65;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildOpenWorld(this.textures, this.keyLight.castShadow);
    this.scene.add(this.world.group);

    // Player root & contact shadow
    const shGeo = new THREE.CircleGeometry(0.55, 16);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    });
    this.playerShadow = new THREE.Mesh(shGeo, shMat);
    this.playerShadow.position.y = 0.065;
    this.playerGroup.add(this.playerShadow);

    // Ben-10 style transformation holographic ring
    const tRingGeo = new THREE.RingGeometry(0.75, 1.15, 24);
    tRingGeo.rotateX(-Math.PI / 2);
    const tRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    this.transformRing = new THREE.Mesh(tRingGeo, tRingMat);
    this.transformRing.position.y = 0.12;
    this.transformRing.visible = false;
    this.playerGroup.add(this.transformRing);

    this.playerGroup.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerGroup);

    // Pooled InstancedMesh particles (Zero GC)
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 0.4,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.scene.add(this.particleMesh);

    // Pooled bullet tracers
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const mat = new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.scene.add(line);
      this.tracers.push({ line, life: 0 });
    }

    // Mount initial starter character & initial enemies
    this.mountCharacterFromTemplate(
      this.activeCharacter,
      getStarterCharacterTemplate(this.activeCharacter.modelUrl),
    );
    for (let i = 0; i < 4; i++) {
      this.spawnEnemy();
    }

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private onBlur = () => {
    this.keys.clear();
    this.mouseShooting = false;
    this.touchShooting = false;
    this.isAiming = false;
  };

  private onVisibility = () => {
    if (document.hidden) this.onBlur();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (this.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      return;
    }

    if (!this.keys.has(code)) {
      this.keys.add(code);
      if (this.mode === 'playing') {
        soundEngine.unlock();
        if (code === 'Space') this.triggerJump();
        if (code === 'KeyR') this.triggerReload();
        if (code === 'KeyE') this.triggerInteract();
        if (code === 'KeyV' || code === 'ControlLeft') this.toggleCrouch();
        if (code === 'KeyQ' || code === 'KeyH') this.useMedkit();
        if (code === 'Tab' || code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4') {
          e.preventDefault();
          if (code === 'Tab') this.cycleWeapon();
          else {
            const idx = Number(code.replace('Digit', '')) - 1;
            const slot = this.weapons[idx];
            if (slot?.unlocked) this.selectWeapon(slot.id);
          }
        }
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.vy > 2.2) {
      this.vy *= 0.48;
    }
  };

  public applyQualitySettings(next: GameSettings) {
    this.settings = { ...next };
    soundEngine.setSettings(next.soundVolume, next.musicVolume, next.muted);

    const dpr = isSoftwareGl
      ? 1
      : next.graphicsQuality === 'ultra_light'
        ? Math.min(window.devicePixelRatio, 1)
        : next.graphicsQuality === 'balanced'
          ? Math.min(window.devicePixelRatio, 1.4)
          : Math.min(window.devicePixelRatio, 2);

    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = !isSoftwareGl && next.graphicsQuality === 'high';
    if (this.keyLight) {
      this.keyLight.castShadow = this.renderer.shadowMap.enabled;
    }
    if (this.scene?.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = next.graphicsQuality === 'ultra_light' ? 0.014 : 0.009;
    }
  }

  public setMode(mode: GameStateMode) {
    const prevMode = this.mode;
    this.mode = mode;
    document.body.dataset.state = mode;
    this.keys.clear();
    this.mouseShooting = false;
    this.touchShooting = false;
    this.sprinting = false;
    this.joyX = 0;
    this.joyY = 0;
    soundEngine.setPaused(mode !== 'playing');
    if (mode === 'playing' && prevMode === 'title') {
      // Snap gameplay camera cleanly behind player on game start
      const behindYaw = this.playerYaw - Math.PI;
      this.targetCamYaw = behindYaw;
      this.camYaw = behindYaw;
      this.targetCamPitch = 0.22;
      this.camPitch = 0.22;
      this.camVelYaw = 0;
      this.camVelPitch = 0;
      this.camInitialized = false;
      this.updateCamera(0.016);
      this.renderer.render(this.scene, this.camera);
    }
    this.callbacks.onGameStateChange(mode);
  }

  public setAvailableCharacters(chars: CharacterRecord[]) {
    this.availableCharacters = chars.length > 0 ? chars : [...BUILTIN_STARTER_CHARACTERS];
  }

  public setJoystick(x: number, y: number) {
    const sens = this.settings.joystickSensitivity;
    this.joyX = THREE.MathUtils.clamp(x * sens, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y * sens, -1, 1);
  }

  public addCameraLookDelta(dx: number, dy: number) {
    const sens = 0.0046 * this.settings.cameraSensitivity;
    const ySign = this.settings.invertLookY ? -1 : 1;
    const dYaw = -dx * sens;
    const dPitch = dy * sens * ySign;
    this.targetCamYaw += dYaw;
    this.targetCamPitch = clampCameraPitch(this.targetCamPitch + dPitch);
    // Gentle flick angular momentum (clamped) + suppress auto-follow briefly
    this.camVelYaw = THREE.MathUtils.clamp(dYaw * 24, -4.5, 4.5);
    this.camVelPitch = THREE.MathUtils.clamp(dPitch * 24, -2.5, 2.5);
    this.manualCameraCooldown = 1.25;
  }

  public recenterCamera() {
    if (this.mode !== 'playing') return;
    let target = this.playerYaw - Math.PI;
    // Shortest angular path relative to current targetCamYaw
    let diff = target - this.targetCamYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.targetCamYaw += diff;
    this.targetCamPitch = 0.22;
    this.camVelYaw = 0;
    this.camVelPitch = 0;
  }

  public setTouchShoot(active: boolean) {
    this.touchShooting = active;
  }

  public setMouseShoot(active: boolean) {
    this.mouseShooting = active;
  }

  public setAiming(active: boolean) {
    this.isAiming = active;
    this.emitHud();
  }

  public setSprinting(active: boolean) {
    this.sprinting = active;
    if (active && this.isCrouching) {
      this.isCrouching = false;
    }
  }

  public setCrouching(active: boolean) {
    this.isCrouching = active;
    if (active) this.sprinting = false;
    this.emitHud();
  }

  public toggleCrouch() {
    this.setCrouching(!this.isCrouching);
  }

  public useMedkit() {
    if (this.mode !== 'playing') return;
    if (this.medkits <= 0) {
      this.showNotification('No medkits carried — find green cross boxes', 'warn');
      this.emitHud();
      return;
    }
    if (this.hp >= this.maxHp) {
      this.showNotification('Health already full', 'info');
      this.emitHud();
      return;
    }
    this.medkits -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    soundEngine.playPickup('medkit');
    this.spawnBurst(this.px, this.py + 1.0, this.pz, '#22c55e', 10);
    this.showNotification(`Medkit used (+45 HP · ${this.medkits} left)`, 'success');
    this.emitHud();
  }

  public triggerJump() {
    if (this.mode !== 'playing') return;
    if (this.isCrouching) this.isCrouching = false;
    this.jumpBufferTimer = 0.12;
  }

  public triggerReload() {
    if (this.mode !== 'playing' || this.isReloading) return;
    const slot = this.weapons.find((w) => w.id === this.activeWeaponId);
    const def = WEAPONS[this.activeWeaponId];
    if (!slot || slot.ammoInMag >= def.magSize || slot.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.reloadTimer = def.reloadTimeSec;
    soundEngine.playReload();
  }

  public selectWeapon(id: WeaponId) {
    const slot = this.weapons.find((w) => w.id === id);
    if (!slot || !slot.unlocked) return;
    this.activeWeaponId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.attachActiveWeaponMesh();
    this.emitHud();
  }

  public cycleWeapon() {
    const unlocked = this.weapons.filter((w) => w.unlocked);
    if (unlocked.length <= 1) return;
    const idx = unlocked.findIndex((w) => w.id === this.activeWeaponId);
    const next = unlocked[(idx + 1) % unlocked.length];
    this.selectWeapon(next.id);
  }

  public triggerInteract() {
    if (this.mode !== 'playing') return;
    for (const p of this.world.pickups) {
      if (!p.active) continue;
      const dist = Math.hypot(p.spawn.x - this.px, p.spawn.z - this.pz);
      if (dist <= 3.1) {
        this.collectPickup(p);
        break;
      }
    }
  }

  private collectPickup(p: (typeof this.world.pickups)[number]) {
    p.active = false;
    p.group.visible = false;
    p.respawnTimer = 24;

    if (p.spawn.kind === 'medkit') {
      if (this.hp < 85 || this.medkits >= 3) {
        this.hp = Math.min(this.maxHp, this.hp + 45);
        this.showNotification('Medkit collected (+45 HP)', 'success');
      } else {
        this.medkits = Math.min(3, this.medkits + 1);
        this.showNotification(`Medkit stored (${this.medkits}/3)`, 'success');
      }
      soundEngine.playPickup('medkit');
    } else if (p.spawn.weaponId) {
      const wId = p.spawn.weaponId;
      const slot = this.weapons.find((w) => w.id === wId);
      const def = WEAPONS[wId];
      if (slot) {
        slot.unlocked = true;
        slot.ammoInMag = def.magSize;
        slot.reserveAmmo += def.magSize * 3;
        this.activeWeaponId = wId;
        this.attachActiveWeaponMesh();
      }
      soundEngine.playPickup('weapon');
      this.showNotification(`Equipped ${def.name}`, 'info');

      if (this.missionState.activeMissionId) {
        const m = MISSIONS.find((x) => x.id === this.missionState.activeMissionId);
        if (m) {
          const res = advanceMissionProgress(m, this.missionState, {
            type: 'collect_weapon',
            weaponId: wId,
          });
          this.handleMissionUpdate(m, res);
        }
      }
    }
    this.emitHud();
  }

  public startMission(missionId: string) {
    const m = MISSIONS.find((x) => x.id === missionId);
    if (!m) return;
    this.missionState = {
      ...this.missionState,
      activeMissionId: m.id,
      objectiveProgress: {},
      defendTimer: 0,
    };
    // Ensure at least 4 enemies are alive around active zones
    while (this.enemies.filter((e) => !e.dead).length < 5) {
      this.spawnEnemy();
    }
    this.showNotification(`Mission Started: ${m.title}`, 'info');
    this.emitHud();
  }

  public setWaypoint(wp: { x: number; z: number; label: string } | null) {
    this.customWaypoint = wp;
    this.emitHud();
  }

  public resetRun(startMissionId?: string) {
    this.px = PLAYER_SPAWN.x;
    this.py = 0;
    this.pz = PLAYER_SPAWN.z;
    this.vy = 0;
    this.playerYaw = PLAYER_SPAWN.yaw;
    this.camYaw = PLAYER_SPAWN.yaw - Math.PI;
    this.targetCamYaw = PLAYER_SPAWN.yaw - Math.PI;
    this.camPitch = 0.22;
    this.targetCamPitch = 0.22;
    this.camVelYaw = 0;
    this.camVelPitch = 0;
    this.camInitialized = false;
    this.hp = this.maxHp;
    this.stamina = 100;
    this.medkits = 1;
    this.score = 0;
    this.kills = 0;
    this.isReloading = false;
    this.isAiming = false;
    this.isCrouching = false;
    this.weapons = [
      { id: 'pulse_pistol', ammoInMag: 12, reserveAmmo: 96, unlocked: true },
      { id: 'tactical_smg', ammoInMag: 30, reserveAmmo: 90, unlocked: false },
      { id: 'plasma_rifle', ammoInMag: 24, reserveAmmo: 72, unlocked: false },
      { id: 'heavy_shotgun', ammoInMag: 6, reserveAmmo: 24, unlocked: false },
    ];
    this.activeWeaponId = 'pulse_pistol';
    this.attachActiveWeaponMesh();

    for (const p of this.world.pickups) {
      p.active = true;
      p.group.visible = true;
      p.respawnTimer = 0;
    }

    this.missionState = {
      ...this.missionState,
      activeMissionId: startMissionId || MISSIONS[0].id,
      objectiveProgress: {},
      defendTimer: 0,
    };
    this.playerGroup.position.set(this.px, this.py, this.pz);
    this.setMode('playing');
    this.emitHud();
  }

  public async switchCharacter(target: CharacterRecord): Promise<void> {
    if (target.id === this.activeCharacter.id) return;
    const token = ++this.switchToken;

    try {
      let template: ParsedModelTemplate;
      if (target.modelUrl.startsWith('builtin://')) {
        template = getStarterCharacterTemplate(target.modelUrl);
      } else {
        this.modelLoadProgress = { name: target.name, pct: 5 };
        this.emitHud();
        template = await loadRemoteCharacterTemplate(target, (p) => {
          if (token !== this.switchToken) return;
          this.modelLoadProgress = { name: target.name, pct: p.pct };
          this.emitHud();
        });
      }

      if (token !== this.switchToken || this.disposed) return;

      if (!template.inspection.valid) {
        this.modelLoadProgress = null;
        this.showNotification(template.inspection.compatibilityReport, 'warn');
        this.emitHud();
        return;
      }

      this.mountCharacterFromTemplate(target, template);
      this.activeCharacter = target;
      this.modelLoadProgress = null;
      this.transformBurstTimer = 0.55;
      this.transformRing.visible = true;
      (this.transformRing.material as THREE.MeshBasicMaterial).color.set(target.accentColor || '#10b981');
      this.spawnBurst(this.px, this.py + 1.0, this.pz, target.accentColor || '#10b981', 16);
      soundEngine.playCharacterSwitch('transform');
      this.showNotification(`Switched to ${target.name}`, 'success');
      this.emitHud();
    } catch (err) {
      if (token !== this.switchToken) return;
      this.modelLoadProgress = null;
      const msg = err instanceof Error ? err.message : 'Download failed';
      this.showNotification(`Could not load ${target.name}: ${msg}`, 'warn');
      this.emitHud();
    }
  }

  private mountCharacterFromTemplate(char: CharacterRecord, template: ParsedModelTemplate) {
    // Strictly remove & dispose previous character rig to prevent duplicate spawns
    if (this.playerRig) {
      this.playerGroup.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = null;
    }

    const rig = instantiateCharacterRig(
      template,
      char.scaleCorrection,
      char.rotationOffsetY,
      char.groundOffsetY,
      this.keyLight.castShadow,
    );
    this.playerRig = rig;
    this.playerGroup.add(rig.root);
    this.attachActiveWeaponMesh();
  }

  private attachActiveWeaponMesh() {
    if (!this.playerRig) return;
    if (this.playerWeaponGroup && this.playerWeaponGroup.parent) {
      this.playerWeaponGroup.parent.remove(this.playerWeaponGroup);
    }
    const weaponMesh = createWeaponMesh(this.activeWeaponId);
    this.playerWeaponGroup = weaponMesh;
    this.playerRig.weaponSocket.add(weaponMesh);
  }

  private showNotification(text: string, tone: 'info' | 'success' | 'warn') {
    this.notifId += 1;
    this.notification = { text, tone, id: this.notifId };
    this.notifTimer = 3.2;
  }

  private spawnEnemy() {
    if (this.enemies.length >= MAX_ENEMIES) return;
    const anchor = ENEMY_PATROL_ANCHORS[Math.floor(Math.random() * ENEMY_PATROL_ANCHORS.length)];
    let ex = anchor.x + (Math.random() - 0.5) * 14;
    let ez = anchor.z + (Math.random() - 0.5) * 14;
    if (Math.hypot(ex - this.px, ez - this.pz) < 18) {
      ex = -ex;
      ez = -ez;
    }
    const safe = resolveCircleAABBCollision(ex, ez, 0.7, WORLD_BUILDINGS);

    const archetypes: EnemyArchetype[] = ['chaser', 'kiter', 'charger'];
    const archetype = archetypes[Math.floor(Math.random() * archetypes.length)];

    // Use available starter or published character visuals for enemy diversity
    const pool = this.availableCharacters.filter((c) => c.modelUrl.startsWith('builtin://'));
    const chosen = pool[Math.floor(Math.random() * pool.length)] || BUILTIN_STARTER_CHARACTERS[0];
    const template = getStarterCharacterTemplate(chosen.modelUrl);
    const rig = instantiateCharacterRig(template, 1, 0, 0, this.keyLight.castShadow);

    // Subtle enemy silhouette tinting by archetype
    const enemyTint =
      archetype === 'charger' ? 0xef4444 : archetype === 'kiter' ? 0xa855f7 : 0xf97316;
    rig.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (mat && mat.color && mat.metalness > 0.5) {
          mat.color.setHex(enemyTint);
        }
      }
    });

    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      }),
    );
    sh.position.y = 0.065;
    rig.root.add(sh);

    const tRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.95, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
    );
    tRing.position.y = 0.08;
    tRing.visible = false;
    rig.root.add(tRing);

    const weaponGroup = createWeaponMesh(archetype === 'kiter' ? 'plasma_rifle' : 'pulse_pistol');
    rig.weaponSocket.add(weaponGroup);

    rig.root.position.set(safe.x, 0, safe.z);
    this.scene.add(rig.root);

    const maxHp = archetype === 'charger' ? 120 : archetype === 'kiter' ? 75 : 90;
    this.enemies.push({
      id: `enemy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      archetype,
      rig,
      shadow: sh,
      telegraphRing: tRing,
      x: safe.x,
      z: safe.z,
      yaw: 0,
      hp: maxHp,
      maxHp,
      speed: archetype === 'charger' ? 5.1 : archetype === 'kiter' ? 4.3 : 5.4,
      attackCooldown: 1 + Math.random(),
      telegraphTimer: 0,
      hitFlashTimer: 0,
      koTimer: 0,
      dead: false,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      weaponGroup,
    });
  }

  private spawnBurst(x: number, y: number, z: number, hexColor: string, count: number) {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.28 + Math.random() * 0.25;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.2;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = 1.5 + Math.random() * 4.5;
      slot.vz = Math.sin(angle) * spd;
      slot.scale = 0.7 + Math.random() * 0.8;
      slot.color.set(hexColor);
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: string) {
    const slot = this.tracers.find((t) => t.life <= 0) || this.tracers[0];
    const pos = slot.line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, start.x, start.y, start.z);
    pos.setXYZ(1, end.x, end.y, end.z);
    pos.needsUpdate = true;
    (slot.line.material as THREE.LineBasicMaterial).color.set(colorHex);
    slot.line.visible = true;
    slot.life = 0.08;
  }

  private fireActiveWeapon() {
    const def = WEAPONS[this.activeWeaponId];
    const slot = this.weapons.find((w) => w.id === this.activeWeaponId);
    if (!slot || this.isReloading || this.fireCooldown > 0) return;
    if (slot.ammoInMag <= 0) {
      this.triggerReload();
      return;
    }

    slot.ammoInMag -= 1;
    this.fireCooldown = def.fireRateMs / 1000;
    this.shootRecoil = 1;
    this.trauma = Math.min(0.45, this.trauma + (def.id === 'heavy_shotgun' ? 0.26 : 0.1));
    soundEngine.playShot(def.id);

    // Orient player cleanly toward camera look direction when firing
    this.playerYaw = this.camYaw + Math.PI;
    this.playerGroup.rotation.y = this.playerYaw;

    // Cast from screen center crosshair
    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir);

    const muzzleWorld = _v2.set(this.px, this.py + (this.isCrouching ? 0.96 : 1.32), this.pz);
    const enemyMeshes = this.enemies.filter((e) => !e.dead).map((e) => e.rig.root);
    const motionParams = computePlayerMotionParams({
      isAiming: this.isAiming,
      isSprinting: this.sprinting,
      isCrouching: this.isCrouching,
      baseSpread: def.spread,
    });

    let hitEnemyAny = false;
    let killedAny = false;

    for (let p = 0; p < def.pellets; p++) {
      const spreadScale = motionParams.spread;
      _v1.copy(_rayDir);
      _v1.x += (Math.random() - 0.5) * spreadScale;
      _v1.y += (Math.random() - 0.5) * spreadScale;
      _v1.z += (Math.random() - 0.5) * spreadScale;
      _v1.normalize();

      this.raycaster.set(_rayOrigin, _v1);
      this.raycaster.far = def.range + 10;

      const worldHits = this.raycaster.intersectObjects(this.world.collidableMeshes, false);
      const worldDist = worldHits.length > 0 ? worldHits[0].distance : def.range + 10;

      const enemyHits = this.raycaster.intersectObjects(enemyMeshes, true);
      if (enemyHits.length > 0 && enemyHits[0].distance <= worldDist) {
        const hit = enemyHits[0];
        const hitActor = this.enemies.find((e) => {
          let cur: THREE.Object3D | null = hit.object;
          while (cur) {
            if (cur === e.rig.root) return true;
            cur = cur.parent;
          }
          return false;
        });

        const endPt = hit.point;
        this.spawnTracer(muzzleWorld, endPt, def.muzzleColor);
        this.spawnBurst(endPt.x, endPt.y, endPt.z, '#ef4444', 6);

        if (hitActor && !hitActor.dead) {
          const distFromPlayer = Math.hypot(hitActor.x - this.px, hitActor.z - this.pz);
          const dmg = calculateWeaponDamage(def, distFromPlayer, this.isAiming);
          hitActor.hp = Math.max(0, hitActor.hp - dmg);
          hitActor.hitFlashTimer = 0.08;
          hitActor.rig.setHitFlash(true);
          // Knockback impulse
          const kx = hitActor.x - this.px;
          const kz = hitActor.z - this.pz;
          const kLen = Math.hypot(kx, kz) || 1;
          const pushed = resolveCircleAABBCollision(
            hitActor.x + (kx / kLen) * 0.55,
            hitActor.z + (kz / kLen) * 0.55,
            0.55,
            WORLD_BUILDINGS,
          );
          hitActor.x = pushed.x;
          hitActor.z = pushed.z;

          hitEnemyAny = true;
          if (hitActor.hp <= 0) {
            hitActor.dead = true;
            hitActor.koTimer = 0.45;
            hitActor.telegraphRing.visible = false;
            this.kills += 1;
            this.score += 120;
            killedAny = true;
            this.hitstopTimer = 0.045;
            this.spawnBurst(hitActor.x, 1.0, hitActor.z, '#f97316', 18);

            if (this.missionState.activeMissionId) {
              const m = MISSIONS.find((x) => x.id === this.missionState.activeMissionId);
              if (m) {
                const res = advanceMissionProgress(m, this.missionState, { type: 'kill' });
                this.handleMissionUpdate(m, res);
              }
            }
          }
        }
      } else {
        const endPt =
          worldHits.length > 0
            ? worldHits[0].point
            : _v3.copy(_rayOrigin).addScaledVector(_v1, def.range);
        this.spawnTracer(muzzleWorld, endPt, def.muzzleColor);
        if (worldHits.length > 0) {
          this.spawnBurst(endPt.x, endPt.y, endPt.z, def.muzzleColor, 4);
        }
      }
    }

    if (hitEnemyAny) {
      this.hitmarkerAt = performance.now();
      soundEngine.playHit(killedAny);
    }

    if (!def.auto) {
      this.mouseShooting = false;
      this.touchShooting = false;
    }
  }

  private handleMissionUpdate(
    mission: (typeof MISSIONS)[number],
    res: ReturnType<typeof advanceMissionProgress>,
  ) {
    this.missionState = res.nextState;
    if (res.completedNow) {
      this.score += mission.rewardScore;
      soundEngine.playMissionComplete();
      this.showNotification(
        `Mission Complete: ${mission.title} (+${mission.rewardScore} pts)`,
        'success',
      );
      this.callbacks.onMissionComplete(mission.title, mission.rewardScore);
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      if (this.settings.fpsCap === 30 && !isSoftwareGl && now - this.lastTickTime < 30) {
        this.frameId = requestAnimationFrame(tick);
        return;
      }
      this.lastTickTime = now;
      if (rawDt > 0.001) {
        this.fpsCounter = Math.round(THREE.MathUtils.lerp(this.fpsCounter, Math.min(60, 1 / rawDt), 0.1));
      }

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    this.elapsed += dt;

    if (this.notifTimer > 0) {
      this.notifTimer -= dt;
      if (this.notifTimer <= 0) this.notification = null;
    }

    // Update particles & tracers even during brief hitstop
    this.updateVfx(dt);

    if (this.mode === 'title') {
      // Live World Camera Tour panning around Nexus Spire & Central Plaza
      const angle = this.elapsed * 0.16;
      this.camera.position.set(Math.sin(angle) * 34, 15 + Math.sin(angle * 2) * 2.5, Math.cos(angle) * 34);
      this.camera.lookAt(0, 7, -14);
      this.playerRig?.updateAnimation(dt, {
        speed: 0,
        isGrounded: true,
        isAiming: false,
        shootRecoil: 0,
        time: this.elapsed,
      });
      return;
    }

    if (this.mode !== 'playing') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    // Reload & fire cooldowns
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    this.shootRecoil = Math.max(0, this.shootRecoil - dt * 5.5);
    if (this.playerHitFlash > 0) {
      this.playerHitFlash -= dt;
      if (this.playerHitFlash <= 0) this.playerRig?.setHitFlash(false);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const idx = this.weapons.findIndex((w) => w.id === this.activeWeaponId);
        if (idx >= 0) {
          this.weapons[idx] = applyWeaponReload(
            this.weapons[idx],
            WEAPONS[this.activeWeaponId].magSize,
          );
        }
      }
    }

    if (this.mouseShooting || this.touchShooting) {
      this.fireActiveWeapon();
    }

    // Movement input (Keyboard + Virtual Joystick)
    let moveRight = this.joyX;
    let moveForward = -this.joyY; // joystick up is negative Y in screen space
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;

    const inputLen = Math.hypot(moveRight, moveForward);
    if (inputLen > 1) {
      moveRight /= inputLen;
      moveForward /= inputLen;
    }

    const joyEdgeSprint = Math.hypot(this.joyX, this.joyY) > 0.9;
    const wantSprint =
      (this.sprinting || joyEdgeSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      inputLen > 0.25 &&
      !this.isAiming &&
      !this.isCrouching &&
      this.stamina > 2;

    if (wantSprint) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 16);
    }

    const { maxSpeed } = computePlayerMotionParams({
      isAiming: this.isAiming,
      isSprinting: wantSprint,
      isCrouching: this.isCrouching,
      baseSpread: 0,
    });
    const targetSpeed = Math.min(1, inputLen) * maxSpeed;

    // Gentle GTA-style auto-follow camera when strafing without manual camera swipe
    if (this.manualCameraCooldown > 0) {
      this.manualCameraCooldown = Math.max(0, this.manualCameraCooldown - dt);
    } else if (this.settings.autoFollowCamera && !this.isAiming && Math.abs(moveRight) > 0.25) {
      this.targetCamYaw -= moveRight * 0.48 * dt;
    }

    // Camera-relative horizontal basis
    const forwardX = -Math.sin(this.camYaw);
    const forwardZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const worldMoveX = forwardX * moveForward + rightX * moveRight;
    const worldMoveZ = forwardZ * moveForward + rightZ * moveRight;

    if (inputLen > 0.08) {
      const nextPos = resolveCircleAABBCollision(
        this.px + worldMoveX * maxSpeed * dt,
        this.pz + worldMoveZ * maxSpeed * dt,
        0.55,
        WORLD_BUILDINGS,
      );
      this.px = nextPos.x;
      this.pz = nextPos.z;

      const targetYaw = this.isAiming
        ? this.camYaw + Math.PI
        : Math.atan2(worldMoveX, worldMoveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-14 * dt));

      if (this.isGrounded) {
        this.footstepAccum += targetSpeed * dt;
        if (this.footstepAccum > (wantSprint ? 2.4 : 2.1)) {
          this.footstepAccum = 0;
          soundEngine.playFootstep(wantSprint);
        }
      }
    } else if (this.isAiming) {
      const targetYaw = this.camYaw + Math.PI;
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-14 * dt));
    }

    // Jump + Coyote Time + Input Buffer
    if (this.isGrounded) this.coyoteTimer = 0.1;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer -= dt;

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = 8.4;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      soundEngine.playJump();
    }

    this.vy -= 21 * dt;
    this.py += this.vy * dt;
    if (this.py <= 0) {
      this.py = 0;
      this.vy = 0;
      this.isGrounded = true;
    }

    this.playerGroup.position.set(this.px, this.py, this.pz);
    this.playerGroup.rotation.y = this.playerYaw;
    this.playerShadow.position.y = Math.max(0.065, 0.065 - this.py * 0.02);
    this.playerShadow.scale.setScalar(Math.max(0.55, 1 - this.py * 0.12));

    if (this.transformBurstTimer > 0) {
      this.transformBurstTimer -= dt;
      const t = 1 - this.transformBurstTimer / 0.55;
      this.transformRing.scale.setScalar(1 + t * 2.2);
      this.transformRing.position.y = 0.15 + t * 1.4;
      (this.transformRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      if (this.transformBurstTimer <= 0) this.transformRing.visible = false;
    }

    this.playerRig?.updateAnimation(dt, {
      speed: targetSpeed,
      isGrounded: this.isGrounded,
      isAiming: this.isAiming,
      isCrouching: this.isCrouching,
      shootRecoil: this.shootRecoil,
      time: this.elapsed,
    });

    // Pickups animation & auto/proximity check
    for (const p of this.world.pickups) {
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.group.visible = true;
        }
        continue;
      }
      p.itemMesh.rotation.y += dt * 1.8;
      p.ringMesh.rotation.z -= dt * 1.2;
      const dist = Math.hypot(p.spawn.x - this.px, p.spawn.z - this.pz);
      if (dist <= 1.85) {
        this.collectPickup(p);
      }
    }

    // Active Mission position & waypoint updates
    if (this.missionState.activeMissionId) {
      const m = MISSIONS.find((x) => x.id === this.missionState.activeMissionId);
      if (m) {
        const res = advanceMissionProgress(m, this.missionState, {
          type: 'position',
          x: this.px,
          z: this.pz,
          dt,
        });
        this.handleMissionUpdate(m, res);
      }
    }

    const wp = this.getActiveWaypoint();
    if (wp) {
      this.world.waypointBeacon.visible = true;
      this.world.waypointBeacon.position.set(wp.x, 0, wp.z);
    } else {
      this.world.waypointBeacon.visible = false;
    }

    // Update Enemy AI
    this.updateEnemies(dt);

    // Camera follow & wall pull-in
    this.updateCamera(dt);

    // Throttled HUD updates (<= 10Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateEnemies(dt: number) {
    this.enemySpawnTimer -= dt;
    if (this.enemySpawnTimer <= 0) {
      this.enemySpawnTimer = 4.5;
      if (this.enemies.length < MAX_ENEMIES) {
        this.spawnEnemy();
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        e.koTimer -= dt;
        e.rig.root.rotation.x = THREE.MathUtils.damp(e.rig.root.rotation.x, -Math.PI / 2, 12, dt);
        e.rig.root.position.y = THREE.MathUtils.damp(e.rig.root.position.y, -0.35, 10, dt);
        if (e.koTimer <= 0) {
          this.scene.remove(e.rig.root);
          e.rig.dispose();
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) e.rig.setHitFlash(false);
      }
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      const policy = computeEnemyPolicy(e, this.px, this.pz);

      if (policy.shouldTelegraph) {
        e.telegraphTimer = e.archetype === 'charger' ? 0.6 : 0.4;
        e.telegraphRing.visible = true;
      }

      if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        e.telegraphRing.visible = true;
        e.telegraphRing.scale.setScalar(1 + Math.sin(this.elapsed * 22) * 0.15);
        if (e.telegraphTimer <= 0) {
          e.telegraphRing.visible = false;
          e.attackCooldown = e.archetype === 'kiter' ? 1.8 : 1.4;
        }
      }

      if (policy.shouldFire) {
        this.handleEnemyAttack(e);
      }

      const spd = e.speed * policy.speedMultiplier;
      if (spd > 0.05) {
        const next = resolveCircleAABBCollision(
          e.x + policy.moveX * spd * dt,
          e.z + policy.moveZ * spd * dt,
          0.55,
          WORLD_BUILDINGS,
        );
        e.x = next.x;
        e.z = next.z;
      }

      if (policy.lookAtPlayer) {
        e.yaw = Math.atan2(this.px - e.x, this.pz - e.z);
      } else if (spd > 0.1) {
        e.yaw = Math.atan2(policy.moveX, policy.moveZ);
      }

      e.rig.root.position.set(e.x, 0, e.z);
      e.rig.root.rotation.y = e.yaw;
      e.rig.updateAnimation(dt, {
        speed: spd,
        isGrounded: true,
        isAiming: e.archetype === 'kiter',
        shootRecoil: 0,
        time: this.elapsed,
      });
    }
  }

  private handleEnemyAttack(e: EnemyActor) {
    const dist = Math.hypot(this.px - e.x, this.pz - e.z);
    if (e.archetype === 'kiter' && dist <= 28) {
      this.spawnTracer(
        _v1.set(e.x, 1.35, e.z),
        _v2.set(this.px + (Math.random() - 0.5) * 0.9, this.py + 1.1, this.pz + (Math.random() - 0.5) * 0.9),
        '#c084fc',
      );
      if (Math.random() < 0.72) {
        this.damagePlayer(9);
      }
      e.attackCooldown = 1.9;
    } else if (dist <= 2.8) {
      this.damagePlayer(e.archetype === 'charger' ? 18 : 11);
      e.attackCooldown = 1.4;
    }
  }

  private damagePlayer(amount: number) {
    if (this.mode !== 'playing') return;
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlashAt = performance.now();
    this.playerHitFlash = 0.1;
    this.playerRig?.setHitFlash(true);
    this.trauma = Math.min(0.65, this.trauma + 0.3);
    soundEngine.playHit(false);

    if (this.hp <= 0) {
      this.setMode('gameover');
    }
    this.emitHud();
  }

  private updateCamera(dt: number) {
    // 1. Subtle flick inertia + silky exponential angular smoothing
    if (Math.abs(this.camVelYaw) > 0.005 || Math.abs(this.camVelPitch) > 0.005) {
      this.targetCamYaw += this.camVelYaw * dt * 0.12;
      this.targetCamPitch = clampCameraPitch(this.targetCamPitch + this.camVelPitch * dt * 0.1);
      const decay = Math.exp(-16 * dt);
      this.camVelYaw *= decay;
      this.camVelPitch *= decay;
    }

    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.targetCamYaw, 34, dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.targetCamPitch, 34, dt);

    // 2. Dynamic FOV, distance, shoulder offset, and crouch height
    const movingFast =
      (this.sprinting || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      !this.isAiming &&
      !this.isCrouching &&
      (Math.hypot(this.joyX, this.joyY) > 0.25 ||
        this.keys.has('KeyW') ||
        this.keys.has('KeyA') ||
        this.keys.has('KeyS') ||
        this.keys.has('KeyD'));

    const rig = computeCameraRigTargets({
      isAiming: this.isAiming,
      isSprinting: movingFast,
      isCrouching: this.isCrouching,
    });

    if (Math.abs(this.camera.fov - rig.fov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, rig.fov, 13, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camCurrentShoulder = THREE.MathUtils.damp(this.camCurrentShoulder, rig.shoulderOffset, 12, dt);
    this.camCurrentPivotY = THREE.MathUtils.damp(this.camCurrentPivotY, rig.pivotHeight, 12, dt);

    // 3. Shoulder-safe anchor raycast so shoulder never clips through buildings
    const chestY = this.py + this.camCurrentPivotY;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    _rayOrigin.set(this.px, chestY, this.pz);
    _rayDir.set(rightX, 0, rightZ);
    this.raycaster.set(_rayOrigin, _rayDir);
    this.raycaster.far = this.camCurrentShoulder + 0.2;
    const shoulderHits = this.raycaster.intersectObjects(this.world.collidableMeshes, false);
    const safeShoulder =
      shoulderHits.length > 0
        ? Math.max(0.15, shoulderHits[0].distance - 0.22)
        : this.camCurrentShoulder;

    const anchorX = this.px + rightX * safeShoulder;
    const anchorY = chestY;
    const anchorZ = this.pz + rightZ * safeShoulder;

    // 4. Collinear forward look direction -> exact crosshair alignment at all pitch angles
    const cosPitch = Math.cos(this.camPitch);
    const forwardX = -Math.sin(this.camYaw) * cosPitch;
    const forwardY = -Math.sin(this.camPitch);
    const forwardZ = -Math.cos(this.camYaw) * cosPitch;

    // 5. Two-rate wall pull-in (instant pull-in when blocked, smooth ease-out when clear)
    _rayOrigin.set(anchorX, anchorY, anchorZ);
    _rayDir.set(-forwardX, -forwardY, -forwardZ);
    this.raycaster.set(_rayOrigin, _rayDir);
    this.raycaster.far = rig.distance + 0.35;
    const wallHits = this.raycaster.intersectObjects(this.world.collidableMeshes, false);
    const targetDist =
      wallHits.length > 0 ? Math.max(0.95, wallHits[0].distance - 0.35) : rig.distance;

    const distLambda = targetDist < this.camCurrentDist ? 30 : 10;
    this.camCurrentDist = THREE.MathUtils.damp(this.camCurrentDist, targetDist, distLambda, dt);

    const desiredX = anchorX - forwardX * this.camCurrentDist;
    const desiredY = Math.max(0.45, anchorY - forwardY * this.camCurrentDist);
    const desiredZ = anchorZ - forwardZ * this.camCurrentDist;

    if (!this.camInitialized) {
      this.camPos.set(desiredX, desiredY, desiredZ);
      this.camLook.set(
        anchorX + forwardX * 24,
        anchorY + forwardY * 24,
        anchorZ + forwardZ * 24,
      );
      this.camInitialized = true;
    } else {
      const posDamp = 1 - Math.exp(-26 * dt);
      this.camPos.lerp(_v2.set(desiredX, desiredY, desiredZ), posDamp);
      this.camLook.set(
        anchorX + forwardX * 24,
        anchorY + forwardY * 24,
        anchorZ + forwardZ * 24,
      );
    }

    // 6. Trauma camera shake
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shake = this.trauma * this.trauma * 0.24;

    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      Math.max(0.45, this.camPos.y + (Math.random() - 0.5) * shake),
      this.camPos.z + (Math.random() - 0.5) * shake,
    );
    this.camera.lookAt(this.camLook);
  }

  private updateVfx(dt: number) {
    let anyParticle = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticle = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 12 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const s = p.scale * (1 - p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyParticle) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        if (t.life <= 0) t.line.visible = false;
      }
    }
  }

  private getActiveWaypoint(): { x: number; z: number; label: string } | null {
    if (this.customWaypoint) return this.customWaypoint;
    if (!this.missionState.activeMissionId) return null;
    const m = MISSIONS.find((x) => x.id === this.missionState.activeMissionId);
    if (!m) return null;

    for (const obj of m.objectives) {
      const prog = this.missionState.objectiveProgress[obj.id] ?? 0;
      if (prog >= obj.targetCount) continue;
      if (obj.targetZone) {
        return { x: obj.targetZone.x, z: obj.targetZone.z, label: obj.targetZone.label };
      }
      if (obj.type === 'collect_weapon' && obj.targetWeaponId) {
        const pk = this.world.pickups.find(
          (p) => p.active && p.spawn.weaponId === obj.targetWeaponId,
        );
        if (pk) return { x: pk.spawn.x, z: pk.spawn.z, label: pk.spawn.label };
      }
      if (obj.type === 'eliminate' && this.enemies.length > 0) {
        const alive = this.enemies.find((e) => !e.dead);
        if (alive) return { x: alive.x, z: alive.z, label: 'Hostile Target' };
      }
    }
    return null;
  }

  public getMissionState(): MissionState {
    return this.missionState;
  }

  private emitHud() {
    const activeSlot =
      this.weapons.find((w) => w.id === this.activeWeaponId) || this.weapons[0];

    let nearbyPickupLabel: string | null = null;
    for (const p of this.world.pickups) {
      if (!p.active) continue;
      if (Math.hypot(p.spawn.x - this.px, p.spawn.z - this.pz) <= 3.1) {
        nearbyPickupLabel = p.spawn.label;
        break;
      }
    }

    const activeMission = this.missionState.activeMissionId
      ? MISSIONS.find((m) => m.id === this.missionState.activeMissionId) || null
      : null;

    let activeObjectiveText: string | null = null;
    if (activeMission) {
      const nextObj =
        activeMission.objectives.find(
          (o) => (this.missionState.objectiveProgress[o.id] ?? 0) < o.targetCount,
        ) || activeMission.objectives[0];
      const cur = this.missionState.objectiveProgress[nextObj.id] ?? 0;
      activeObjectiveText = `${nextObj.label} (${cur}/${nextObj.targetCount})`;
    }

    const activeDef = WEAPONS[this.activeWeaponId];
    const reloadProgress =
      this.isReloading && activeDef.reloadTimeSec > 0
        ? Math.max(0, Math.min(1, 1 - this.reloadTimer / activeDef.reloadTimeSec))
        : 0;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      medkits: this.medkits,
      score: this.score,
      kills: this.kills,
      activeCharacterId: this.activeCharacter.id,
      activeCharacterName: this.activeCharacter.name,
      activeWeaponId: this.activeWeaponId,
      ammoInMag: activeSlot.ammoInMag,
      reserveAmmo: activeSlot.reserveAmmo,
      isReloading: this.isReloading,
      reloadProgress,
      isAiming: this.isAiming,
      isCrouching: this.isCrouching,
      isSprinting:
        this.sprinting || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      weapons: this.weapons.map((w) => ({ ...w })),
      nearbyPickupLabel,
      activeMissionId: activeMission?.id || null,
      activeMissionTitle: activeMission?.title || null,
      activeObjectiveText,
      waypoint: this.getActiveWaypoint(),
      playerPos: { x: this.px, y: this.py, z: this.pz, yaw: this.camYaw },
      enemiesOnMap: this.enemies
        .filter((e) => !e.dead)
        .map((e) => ({
          x: e.x,
          z: e.z,
          archetype: e.archetype,
          hpRatio: e.hp / e.maxHp,
        })),
      activePickups: this.world.pickups
        .filter((p) => p.active)
        .map((p) => ({
          id: p.spawn.id,
          kind: p.spawn.kind,
          x: p.spawn.x,
          z: p.spawn.z,
          label: p.spawn.label,
        })),
      hitmarkerAt: this.hitmarkerAt,
      damageFlashAt: this.damageFlashAt,
      notification: this.notification,
      modelLoadProgress: this.modelLoadProgress,
      fps: this.fpsCounter,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();

    this.playerRig?.dispose();
    for (const e of this.enemies) {
      e.rig.dispose();
    }
    this.world.dispose();
    this.textures.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
