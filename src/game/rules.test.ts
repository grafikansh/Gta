import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceMissionProgress,
  applyCharacterSwitchSnapshot,
  applyWeaponReload,
  calculateWeaponDamage,
  clampCameraPitch,
  computeCameraRigTargets,
  computeEnemyPolicy,
  computePlayerMotionParams,
  evaluateModelCompatibility,
  MultiTouchActionTracker,
  resolveCircleAABBCollision,
} from './rules';
import { MISSIONS, WEAPONS, WORLD_BUILDINGS } from './worldData';

test('collision pushes player cleanly out of building AABB', () => {
  const spire = WORLD_BUILDINGS[0]; // x: 0, z: -26, w: 8, d: 8
  const res = resolveCircleAABBCollision(0, -26, 0.5, [spire]);
  const distFromCenter = Math.max(Math.abs(res.x - spire.x), Math.abs(res.z - spire.z));
  assert.ok(distFromCenter >= spire.w * 0.5 + 0.49);
});

test('weapon damage scales with distance and aim bonus', () => {
  const pistol = WEAPONS.pulse_pistol;
  const closeHip = calculateWeaponDamage(pistol, 10, false);
  const closeAim = calculateWeaponDamage(pistol, 10, true);
  const farHip = calculateWeaponDamage(pistol, 50, false);
  const outOfRange = calculateWeaponDamage(pistol, 80, true);

  assert.equal(closeHip, pistol.damage);
  assert.ok(closeAim > closeHip);
  assert.ok(farHip > 0 && farHip < closeHip);
  assert.equal(outOfRange, 0);
});

test('weapon reload transfers reserve ammo accurately', () => {
  const reloaded = applyWeaponReload(
    { id: 'pulse_pistol', ammoInMag: 4, reserveAmmo: 20, unlocked: true },
    12,
  );
  assert.equal(reloaded.ammoInMag, 12);
  assert.equal(reloaded.reserveAmmo, 12);
});

test('enemy AI policies diverge across chaser, kiter, and charger', () => {
  const kiterClose = computeEnemyPolicy(
    { id: 'e1', archetype: 'kiter', x: 0, z: 6, hp: 100, maxHp: 100, attackCooldown: 1, telegraphTimer: 0, strafeDir: 1 },
    0,
    0,
  );
  // Kiter at 6m backs away (positive z away from player at 0,0)
  assert.ok(kiterClose.moveZ > 0);

  const chaser = computeEnemyPolicy(
    { id: 'e2', archetype: 'chaser', x: 0, z: 10, hp: 100, maxHp: 100, attackCooldown: 1, telegraphTimer: 0, strafeDir: 1 },
    0,
    0,
  );
  // Chaser at 10m closes in (negative z toward player at 0,0)
  assert.ok(chaser.moveZ < 0);

  const chargerTelegraph = computeEnemyPolicy(
    { id: 'e3', archetype: 'charger', x: 0, z: 10, hp: 100, maxHp: 100, attackCooldown: 0, telegraphTimer: 0, strafeDir: 1 },
    0,
    0,
  );
  assert.equal(chargerTelegraph.shouldTelegraph, true);
  assert.equal(chargerTelegraph.speedMultiplier, 0);
});

import type { MissionState } from '../types/game';

test('mission progress completes when all objectives are satisfied', () => {
  const mission = MISSIONS[0];
  let state: MissionState = {
    activeMissionId: mission.id,
    objectiveProgress: {},
    completedMissionIds: [],
    defendTimer: 0,
  };

  let res = advanceMissionProgress(mission, state, { type: 'collect_weapon', weaponId: 'tactical_smg' });
  assert.equal(res.completedNow, false);
  state = res.nextState;

  for (let i = 0; i < 3; i++) {
    res = advanceMissionProgress(mission, state, { type: 'kill' });
    state = res.nextState;
  }
  assert.equal(res.completedNow, true);
  assert.ok(state.completedMissionIds.includes(mission.id));
});

test('GTA character switch preserves position, camera, health, and mission', () => {
  const initial = {
    x: 14.5,
    y: 0,
    z: -32.2,
    yaw: 1.2,
    cameraYaw: 0.9,
    cameraPitch: 0.2,
    hp: 74,
    activeCharacterId: 'starter_vanguard',
    activeMissionId: 'm_supply_sweep',
    score: 350,
  };
  const switched = applyCharacterSwitchSnapshot(initial, 'custom_hero_glb');
  assert.equal(switched.activeCharacterId, 'custom_hero_glb');
  assert.equal(switched.x, initial.x);
  assert.equal(switched.z, initial.z);
  assert.equal(switched.cameraYaw, initial.cameraYaw);
  assert.equal(switched.hp, initial.hp);
  assert.equal(switched.activeMissionId, initial.activeMissionId);
});

test('model compatibility inspector handles FBX cm scale, procedural fallback, and broken models', () => {
  const fbxRigged = evaluateModelCompatibility({
    format: 'fbx',
    meshCount: 3,
    triangleCount: 12000,
    boneNames: ['mixamorigHips', 'mixamorigSpine', 'mixamorigHead', 'mixamorigLeftArm', 'mixamorigRightArm'],
    animationNames: [],
    rawSize: { x: 80, y: 182, z: 50 }, // cm scale FBX
    minY: 0,
  });
  assert.equal(fbxRigged.valid, true);
  assert.equal(fbxRigged.animationMode, 'retargeted');
  assert.equal(fbxRigged.recommendedScale, 0.01);

  const staticMesh = evaluateModelCompatibility({
    format: 'glb',
    meshCount: 1,
    triangleCount: 4000,
    boneNames: [],
    animationNames: [],
    rawSize: { x: 1, y: 2, z: 1 },
    minY: -1,
  });
  assert.equal(staticMesh.valid, true);
  assert.equal(staticMesh.compatibilityStatus, 'procedural_fallback');
  assert.ok(Math.abs(staticMesh.recommendedGroundOffsetY - 0.91) < 0.01);

  const emptyBroken = evaluateModelCompatibility({
    format: 'glb',
    meshCount: 0,
    triangleCount: 0,
    boneNames: [],
    animationNames: [],
    rawSize: { x: 0, y: 0, z: 0 },
    minY: 0,
  });
  assert.equal(emptyBroken.valid, false);
  assert.equal(emptyBroken.compatibilityStatus, 'incompatible');
});

test('camera rig targets smoothly adapt across hip, aim, sprint, and crouch', () => {
  const hip = computeCameraRigTargets({ isAiming: false, isSprinting: false, isCrouching: false });
  const aim = computeCameraRigTargets({ isAiming: true, isSprinting: false, isCrouching: false });
  const sprint = computeCameraRigTargets({ isAiming: false, isSprinting: true, isCrouching: false });
  const crouchAim = computeCameraRigTargets({ isAiming: true, isSprinting: false, isCrouching: true });

  assert.ok(aim.fov < hip.fov && sprint.fov > hip.fov);
  assert.ok(aim.distance < hip.distance && sprint.distance > hip.distance);
  assert.ok(crouchAim.pivotHeight < aim.pivotHeight);
  assert.equal(clampCameraPitch(2.0), 0.95);
  assert.equal(clampCameraPitch(-2.0), -0.26);
});

test('crouch lowers movement speed and tightens weapon spread', () => {
  const stand = computePlayerMotionParams({ isAiming: false, isSprinting: false, isCrouching: false, baseSpread: 0.1 });
  const crouch = computePlayerMotionParams({ isAiming: false, isSprinting: false, isCrouching: true, baseSpread: 0.1 });
  const crouchAim = computePlayerMotionParams({ isAiming: true, isSprinting: false, isCrouching: true, baseSpread: 0.1 });

  assert.ok(crouch.maxSpeed < stand.maxSpeed);
  assert.ok(crouch.spread < stand.spread);
  assert.ok(crouchAim.spread < crouch.spread);
});

test('multi-touch action tracker handles simultaneous button presses independently', () => {
  const tracker = new MultiTouchActionTracker<'joy' | 'look' | 'fire' | 'jump' | 'crouch'>();
  tracker.press(1, 'joy');
  tracker.press(2, 'look');
  tracker.press(3, 'fire');
  tracker.press(4, 'jump');

  assert.equal(tracker.activeCount(), 4);
  assert.equal(tracker.hasAction('joy'), true);
  assert.equal(tracker.hasAction('fire'), true);
  assert.equal(tracker.hasAction('jump'), true);

  // Releasing jump leaves joystick, look, and fire active
  assert.equal(tracker.release(4), 'jump');
  assert.equal(tracker.hasAction('jump'), false);
  assert.equal(tracker.hasAction('joy'), true);
  assert.equal(tracker.hasAction('look'), true);
  assert.equal(tracker.hasAction('fire'), true);
  assert.equal(tracker.activeCount(), 3);

  tracker.clear();
  assert.equal(tracker.activeCount(), 0);
});
