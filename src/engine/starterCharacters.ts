import * as THREE from 'three';
import type { CharacterRecord } from '../types/game';
import type { ParsedModelTemplate } from './modelInspector';

export const BUILTIN_STARTER_CHARACTERS: CharacterRecord[] = [
  {
    id: 'starter_vanguard',
    name: 'Vanguard MK-I',
    description: 'Tactical urban operative built for agile movement and rapid weapon handling.',
    format: 'glb',
    modelUrl: 'builtin://vanguard',
    thumbnailDataUrl: '',
    status: 'published',
    scaleCorrection: 1,
    rotationOffsetY: 0,
    groundOffsetY: 0,
    hasSkeleton: true,
    boneCount: 10,
    hasAnimations: false,
    animationMode: 'retargeted',
    animationNames: ['Idle', 'Walk', 'Run', 'Aim'],
    compatibilityStatus: 'compatible',
    compatibilityReport: 'Articulated humanoid rig ready.',
    fileSizeBytes: 0,
    accentColor: '#10b981',
    authorUid: 'system',
    version: 1,
    isBuiltIn: true,
  },
  {
    id: 'starter_strider',
    name: 'Shadow Strider',
    description: 'Lightweight recon unit tuned for flanking sprints and precision fire.',
    format: 'glb',
    modelUrl: 'builtin://strider',
    thumbnailDataUrl: '',
    status: 'published',
    scaleCorrection: 1,
    rotationOffsetY: 0,
    groundOffsetY: 0,
    hasSkeleton: true,
    boneCount: 10,
    hasAnimations: false,
    animationMode: 'retargeted',
    animationNames: ['Idle', 'Walk', 'Run', 'Aim'],
    compatibilityStatus: 'compatible',
    compatibilityReport: 'Articulated humanoid rig ready.',
    fileSizeBytes: 0,
    accentColor: '#38bdf8',
    authorUid: 'system',
    version: 1,
    isBuiltIn: true,
  },
  {
    id: 'starter_enforcer',
    name: 'Titan Enforcer',
    description: 'Heavy armored defender equipped for front-line plaza defense.',
    format: 'glb',
    modelUrl: 'builtin://enforcer',
    thumbnailDataUrl: '',
    status: 'published',
    scaleCorrection: 1,
    rotationOffsetY: 0,
    groundOffsetY: 0,
    hasSkeleton: true,
    boneCount: 10,
    hasAnimations: false,
    animationMode: 'retargeted',
    animationNames: ['Idle', 'Walk', 'Run', 'Aim'],
    compatibilityStatus: 'compatible',
    compatibilityReport: 'Articulated humanoid rig ready.',
    fileSizeBytes: 0,
    accentColor: '#f59e0b',
    authorUid: 'system',
    version: 1,
    isBuiltIn: true,
  },
];

const starterTemplates = new Map<string, ParsedModelTemplate>();

/**
 * Builds a composite 10-part articulated humanoid 3D mesh with named joint pivots
 * (spine, head, left/right arms, forearms, thighs, shins) so starter & enemy units
 * animate smoothly via the exact same procedural retargeter as uploaded GLB/FBX models.
 */
export function getStarterCharacterTemplate(builtinUrl: string): ParsedModelTemplate {
  if (starterTemplates.has(builtinUrl)) {
    return starterTemplates.get(builtinUrl)!;
  }

  const variant =
    builtinUrl.includes('strider')
      ? { primary: 0x0f172a, secondary: 0x38bdf8, accent: 0xe0f2fe, bulk: 0.92 }
      : builtinUrl.includes('enforcer')
        ? { primary: 0x292524, secondary: 0xf59e0b, accent: 0xfef3c7, bulk: 1.16 }
        : { primary: 0x1e293b, secondary: 0x10b981, accent: 0xd1fae5, bulk: 1.0 };

  const armorMat = new THREE.MeshStandardMaterial({
    color: variant.primary,
    roughness: 0.55,
    metalness: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: variant.secondary,
    roughness: 0.25,
    metalness: 0.65,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: variant.accent,
    emissive: variant.secondary,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.8,
  });

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.y = 0.92;
  root.add(hips);

  // Pelvis belt
  const pelvisMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.42 * variant.bulk, 0.18, 0.26),
    armorMat,
  );
  hips.add(pelvisMesh);

  // Spine / Torso
  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.y = 0.12;
  hips.add(spine);

  const chestMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.48 * variant.bulk, 0.48, 0.28 * variant.bulk),
    armorMat,
  );
  chestMesh.position.y = 0.24;
  spine.add(chestMesh);

  const chestPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.34 * variant.bulk, 0.24, 0.31 * variant.bulk),
    trimMat,
  );
  chestPlate.position.set(0, 0.28, 0.01);
  spine.add(chestPlate);

  // Backpack / Core pack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.14), trimMat);
  pack.position.set(0, 0.28, -0.2);
  spine.add(pack);

  // Head + Visor
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.y = 0.54;
  spine.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.29), armorMat);
  helmet.position.y = 0.14;
  head.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), visorMat);
  visor.position.set(0, 0.16, 0.14);
  head.add(visor);

  // Arms (+Z is character front, so anatomical right arm is on -X)
  const makeArm = (side: -1 | 1) => {
    const isRight = side === -1;
    const upper = new THREE.Group();
    upper.name = isRight ? 'RightArm' : 'LeftArm';
    upper.position.set(side * 0.32 * variant.bulk, 0.42, 0);
    spine.add(upper);

    const shoulderPad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), trimMat);
    upper.add(shoulderPad);

    const upperMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.12), armorMat);
    upperMesh.position.y = -0.14;
    upper.add(upperMesh);

    const fore = new THREE.Group();
    fore.name = isRight ? 'RightForeArm' : 'LeftForeArm';
    fore.position.y = -0.28;
    upper.add(fore);

    const foreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.11), trimMat);
    foreMesh.position.y = -0.13;
    fore.add(foreMesh);

    if (isRight) {
      const hand = new THREE.Group();
      hand.name = 'RightHand';
      hand.position.y = -0.27;
      fore.add(hand);
    }
  };
  makeArm(-1);
  makeArm(1);

  // Legs (+Z is character front, so anatomical right leg is on -X)
  const makeLeg = (side: -1 | 1) => {
    const isRight = side === -1;
    const thigh = new THREE.Group();
    thigh.name = isRight ? 'RightUpLeg' : 'LeftUpLeg';
    thigh.position.set(side * 0.13 * variant.bulk, -0.04, 0);
    hips.add(thigh);

    const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), armorMat);
    thighMesh.position.y = -0.21;
    thigh.add(thighMesh);

    const shin = new THREE.Group();
    shin.name = isRight ? 'RightLeg' : 'LeftLeg';
    shin.position.y = -0.42;
    thigh.add(shin);

    const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.15), trimMat);
    shinMesh.position.y = -0.18;
    shin.add(shinMesh);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.24), armorMat);
    boot.position.set(0, -0.41, 0.04);
    shin.add(boot);
  };
  makeLeg(-1);
  makeLeg(1);

  const template: ParsedModelTemplate = {
    scene: root,
    clips: [],
    inspection: {
      valid: true,
      format: 'glb',
      hasSkeleton: true,
      boneCount: 10,
      boneNames: ['Hips', 'Spine', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'],
      matchedHumanoidBones: {
        hips: 'Hips',
        spine: 'Spine',
        head: 'Head',
        leftArm: 'LeftArm',
        rightArm: 'RightArm',
        leftUpLeg: 'LeftUpLeg',
        rightUpLeg: 'RightUpLeg',
      },
      hasAnimations: false,
      animationNames: [],
      animationMode: 'retargeted',
      compatibilityStatus: 'compatible',
      compatibilityReport: 'Articulated composite humanoid rig ready.',
      meshCount: 12,
      triangleCount: 144,
      rawSize: { x: 0.78, y: 1.82, z: 0.46 },
      recommendedScale: 1,
      recommendedGroundOffsetY: 0,
      recommendedRotationOffsetY: 0,
    },
  };
  starterTemplates.set(builtinUrl, template);
  return template;
}

export function createWeaponMesh(weaponId: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.75 });
  const accentHex =
    weaponId === 'heavy_shotgun'
      ? 0xfb7185
      : weaponId === 'plasma_rifle'
        ? 0x34d399
        : weaponId === 'tactical_smg'
          ? 0x38bdf8
          : 0xf59e0b;
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.6,
  });

  const length = weaponId === 'plasma_rifle' ? 0.62 : weaponId === 'heavy_shotgun' ? 0.56 : weaponId === 'tactical_smg' ? 0.38 : 0.26;
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, length), bodyMat);
  barrel.position.set(0, 0, length * 0.45);
  g.add(barrel);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, length * 0.75), trimMat);
  rail.position.set(0, 0.05, length * 0.45);
  g.add(rail);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.06), bodyMat);
  grip.position.set(0, -0.07, 0.05);
  grip.rotation.x = 0.25;
  g.add(grip);

  return g;
}
