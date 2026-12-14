import * as THREE from 'three';
import {
  PICKUP_SPAWNS,
  ROAD_COORDS,
  WORLD_BUILDINGS,
  WORLD_RADIUS,
} from '../game/worldData';
import type { PickupSpawn } from '../types/game';
import { createWeaponMesh } from './starterCharacters';
import type { ProceduralTexturePack } from './textures';

export interface PickupVisual {
  spawn: PickupSpawn;
  group: THREE.Group;
  itemMesh: THREE.Object3D;
  ringMesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  collidableMeshes: THREE.Object3D[];
  pickups: PickupVisual[];
  waypointBeacon: THREE.Group;
  dispose: () => void;
}

export function buildOpenWorld(
  textures: ProceduralTexturePack,
  castShadows: boolean,
): BuiltWorld {
  const group = new THREE.Group();
  const collidableMeshes: THREE.Object3D[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // 1. Extended Ground Plane (extends well beyond playable perimeter to meet horizon fog)
  const groundGeo = trackGeo(new THREE.PlaneGeometry(WORLD_RADIUS * 4, WORLD_RADIUS * 4, 1, 1));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.terrain,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = castShadows;
  group.add(groundMesh);

  // 2. Road Grid (offset >= 0.03 on Y to prevent Z-fighting)
  const roadLen = WORLD_RADIUS * 2;
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.08,
    }),
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      color: 0xcbd5e1,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );

  const nsRoadGeo = trackGeo(new THREE.PlaneGeometry(12, roadLen));
  nsRoadGeo.rotateX(-Math.PI / 2);
  const ewRoadGeo = trackGeo(new THREE.PlaneGeometry(12, roadLen));
  ewRoadGeo.rotateX(-Math.PI / 2);
  ewRoadGeo.rotateY(Math.PI / 2);

  const nsSideGeo = trackGeo(new THREE.PlaneGeometry(16, roadLen));
  nsSideGeo.rotateX(-Math.PI / 2);
  const ewSideGeo = trackGeo(new THREE.PlaneGeometry(16, roadLen));
  ewSideGeo.rotateX(-Math.PI / 2);
  ewSideGeo.rotateY(Math.PI / 2);

  for (const coord of ROAD_COORDS) {
    const sideNS = new THREE.Mesh(nsSideGeo, sidewalkMat);
    sideNS.position.set(coord, 0.02, 0);
    sideNS.receiveShadow = castShadows;
    group.add(sideNS);

    const roadNS = new THREE.Mesh(nsRoadGeo, roadMat);
    roadNS.position.set(coord, 0.045, 0);
    roadNS.receiveShadow = castShadows;
    group.add(roadNS);

    const sideEW = new THREE.Mesh(ewSideGeo, sidewalkMat);
    sideEW.position.set(0, 0.025, coord);
    sideEW.receiveShadow = castShadows;
    group.add(sideEW);

    const roadEW = new THREE.Mesh(ewRoadGeo, roadMat);
    roadEW.position.set(0, 0.05, coord);
    roadEW.receiveShadow = castShadows;
    group.add(roadEW);
  }

  // Central Nexus Plaza circular courtyard
  const plazaGeo = trackGeo(new THREE.CircleGeometry(21, 24));
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaMesh = new THREE.Mesh(plazaGeo, sidewalkMat);
  plazaMesh.position.set(0, 0.06, 0);
  plazaMesh.receiveShadow = castShadows;
  group.add(plazaMesh);

  // 3. Buildings, Cover Crates & Tall Nexus Spire Landmark
  const buildingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.facade,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.18,
    }),
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.6,
      metalness: 0.4,
    }),
  );
  const spireAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.6,
    }),
  );
  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );

  for (const b of WORLD_BUILDINGS) {
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, 0, b.z);

    if (b.kind === 'landmark') {
      // Multi-part Hero Landmark: Nexus Spire (pedestal + shaft + observation ring + beacon)
      const ped = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w, 4, b.d)),
        roofMat,
      );
      ped.position.y = 2;
      ped.castShadow = castShadows;
      ped.receiveShadow = castShadows;
      bGroup.add(ped);

      const shaft = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w * 0.68, b.h - 6, b.d * 0.68)),
        buildingMat,
      );
      shaft.position.y = 4 + (b.h - 6) * 0.5;
      shaft.castShadow = castShadows;
      bGroup.add(shaft);

      const crown = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(b.w * 0.58, b.w * 0.48, 2.2, 12)),
        spireAccentMat,
      );
      crown.position.y = b.h - 1.5;
      bGroup.add(crown);

      const antenna = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.15, 0.35, 9, 8)),
        roofMat,
      );
      antenna.position.y = b.h + 4;
      bGroup.add(antenna);

      collidableMeshes.push(ped, shaft);
    } else if (b.kind === 'cover') {
      const crate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d)),
        crateMat,
      );
      crate.position.y = b.h * 0.5;
      crate.castShadow = castShadows;
      crate.receiveShadow = castShadows;
      bGroup.add(crate);

      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w + 0.14, 0.16, b.d + 0.14)),
        roofMat,
      );
      cap.position.y = b.h + 0.08;
      bGroup.add(cap);
      collidableMeshes.push(crate);
    } else {
      const mat = buildingMat.clone();
      mat.color.set(b.color);
      trackMat(mat);

      const body = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d)),
        mat,
      );
      body.position.y = b.h * 0.5;
      body.castShadow = castShadows;
      body.receiveShadow = castShadows;
      bGroup.add(body);

      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w + 0.3, 0.55, b.d + 0.3)),
        roofMat,
      );
      trim.position.y = b.h + 0.25;
      bGroup.add(trim);

      const roofUnit = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(b.w * 0.35, 1.4, b.d * 0.35)),
        roofMat,
      );
      roofUnit.position.set(b.w * 0.15, b.h + 1.1, -b.d * 0.15);
      bGroup.add(roofUnit);

      collidableMeshes.push(body);
    }

    group.add(bGroup);
  }

  // 4. Instanced Trees & Streetlamps & Perimeter Natural Rock Outcrops (1 draw call each!)
  const treePositions: Array<[number, number]> = [];
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const r = WORLD_RADIUS - 7;
    const tx = Math.cos(angle) * r;
    const tz = Math.sin(angle) * r;
    if (Math.abs(tx) > 9 && Math.abs(tz) > 9) {
      treePositions.push([tx, tz]);
    }
  }
  // Add park trees near plaza corners
  treePositions.push([-18, -18], [18, -18], [-18, 18], [18, 18], [-38, -14], [38, 14]);

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.36, 2.4, 7));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
  const canopyGeo = trackGeo(new THREE.ConeGeometry(1.7, 3.8, 7));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.8 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  treePositions.forEach(([tx, tz], idx) => {
    const s = 0.85 + ((idx * 17) % 30) * 0.01;
    dummy.position.set(tx, 1.2 * s, tz);
    dummy.scale.setScalar(s);
    dummy.rotation.y = idx * 0.7;
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 3.5 * s, tz);
    dummy.updateMatrix();
    canopies.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.38 + (idx % 5) * 0.015, 0.42, 0.32 + (idx % 3) * 0.05);
    canopies.setColorAt(idx, tint);
  });
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  // Perimeter Rock Cliffs (natural barrier framing world edge)
  const rockCount = 44;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(4.5, 0));
  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92, metalness: 0.05 }));
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2;
    const rad = WORLD_RADIUS + 3 + (i % 3) * 2.5;
    dummy.position.set(Math.cos(angle) * rad, 1.8, Math.sin(angle) * rad);
    dummy.scale.set(1.2 + (i % 4) * 0.25, 0.9 + (i % 3) * 0.45, 1.2 + (i % 5) * 0.2);
    dummy.rotation.set(i * 0.3, angle, i * 0.2);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.computeBoundingSphere();
  group.add(rocks);

  // 5. Weapon & Medkit Pickup Pedestals
  const pickups: PickupVisual[] = [];
  const ringGeo = trackGeo(new THREE.RingGeometry(0.62, 0.78, 20));
  ringGeo.rotateX(-Math.PI / 2);
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.65, 16));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );

  for (const sp of PICKUP_SPAWNS) {
    const pGroup = new THREE.Group();
    pGroup.position.set(sp.x, 0, sp.z);

    const sh = new THREE.Mesh(shadowGeo, shadowMat);
    sh.position.y = 0.07;
    pGroup.add(sh);

    const colorHex = sp.kind === 'medkit' ? 0x22c55e : 0x38bdf8;
    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.085;
    pGroup.add(ring);

    let itemMesh: THREE.Object3D;
    if (sp.kind === 'medkit') {
      const kit = new THREE.Group();
      const box = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.56, 0.36, 0.42)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })),
      );
      const crossMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x16a34a, emissiveIntensity: 0.4 }),
      );
      const c1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.08, 0.08)), crossMat);
      c1.position.y = 0.2;
      const c2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.26)), crossMat);
      c2.position.y = 0.2;
      kit.add(box, c1, c2);
      kit.position.y = 0.65;
      itemMesh = kit;
    } else {
      const gun = createWeaponMesh(sp.weaponId || 'tactical_smg');
      gun.scale.setScalar(1.35);
      gun.position.y = 0.72;
      itemMesh = gun;
    }

    pGroup.add(itemMesh);
    group.add(pGroup);
    pickups.push({
      spawn: sp,
      group: pGroup,
      itemMesh,
      ringMesh: ring,
      active: true,
      respawnTimer: 0,
    });
  }

  // 6. Active Waypoint Beacon
  const waypointBeacon = new THREE.Group();
  const beamGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.65, 26, 12, 1, true));
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 13;
  const beaconRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(1.1, 1.45, 24)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })),
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.09;
  waypointBeacon.add(beam, beaconRing);
  waypointBeacon.visible = false;
  group.add(waypointBeacon);

  return {
    group,
    collidableMeshes,
    pickups,
    waypointBeacon,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}
