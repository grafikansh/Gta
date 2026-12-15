import type { MissionDef, PickupSpawn, WeaponDef, WeaponId, WorldBox, WorldLandmark } from '../types/game';

export const WORLD_RADIUS = 108;
export const PLAYER_SPAWN = { x: 0, y: 0, z: 18, yaw: Math.PI };

// Road grid axes (12m wide avenues at -54, 0, +54)
export const ROAD_COORDS = [-54, 0, 54] as const;
export const ROAD_HALF_WIDTH = 6;

export function isOnRoad(x: number, z: number): boolean {
  for (const r of ROAD_COORDS) {
    if (Math.abs(x - r) <= ROAD_HALF_WIDTH || Math.abs(z - r) <= ROAD_HALF_WIDTH) {
      return true;
    }
  }
  return false;
}

export function groundHeightAt(_x: number, _z: number): number {
  return 0;
}

export const WORLD_LANDMARKS: WorldLandmark[] = [
  { id: 'lm_plaza', name: 'Central Nexus Plaza', district: 'Downtown Core', x: 0, z: 0, kind: 'plaza' },
  { id: 'lm_combat', name: 'Ironworks Combat Yard', district: 'Industrial South', x: -54, z: 54, kind: 'combat' },
  { id: 'lm_res', name: 'Westwood Apartments', district: 'Residential West', x: -54, z: -54, kind: 'residential' },
  { id: 'lm_harbor', name: 'Eastgate Cargo Docks', district: 'Harbor East', x: 54, z: 54, kind: 'harbor' },
  { id: 'lm_outpost', name: 'Northwind Relay Outpost', district: 'Highland North', x: 54, z: -54, kind: 'outpost' },
];

export const WORLD_BUILDINGS: WorldBox[] = [
  // Central Plaza Landmark Spire base (north of spawn so spawn faces it cleanly!)
  { id: 'spire_base', x: 0, z: -26, w: 8, d: 8, h: 32, color: '#2b394e', district: 'Downtown Core', kind: 'landmark' },

  // Residential West block (-27, -27) & (-81, -27)
  { id: 'b_res_1', x: -28, z: -28, w: 16, d: 14, h: 11, color: '#475569', district: 'Residential West', kind: 'building' },
  { id: 'b_res_2', x: -28, z: -78, w: 14, d: 14, h: 15, color: '#64748b', district: 'Residential West', kind: 'building' },
  { id: 'b_res_3', x: -78, z: -28, w: 14, d: 16, h: 9, color: '#52525b', district: 'Residential West', kind: 'building' },
  { id: 'b_res_4', x: -78, z: -78, w: 15, d: 15, h: 13, color: '#4b5563', district: 'Residential West', kind: 'building' },

  // Highland North East block
  { id: 'b_north_1', x: 28, z: -28, w: 15, d: 15, h: 18, color: '#334155', district: 'Highland North', kind: 'building' },
  { id: 'b_north_2', x: 28, z: -78, w: 14, d: 14, h: 12, color: '#3f4c5e', district: 'Highland North', kind: 'building' },
  { id: 'b_north_3', x: 78, z: -28, w: 15, d: 14, h: 14, color: '#475569', district: 'Highland North', kind: 'building' },
  { id: 'b_north_4', x: 78, z: -78, w: 16, d: 16, h: 20, color: '#293548', district: 'Highland North', kind: 'building' },

  // Industrial South West (Combat Yard)
  { id: 'b_ind_1', x: -28, z: 28, w: 14, d: 14, h: 8, color: '#57534e', district: 'Industrial South', kind: 'building' },
  { id: 'b_ind_2', x: -78, z: 28, w: 16, d: 12, h: 10, color: '#44403c', district: 'Industrial South', kind: 'building' },
  { id: 'b_ind_3', x: -28, z: 78, w: 14, d: 14, h: 9, color: '#52525b', district: 'Industrial South', kind: 'building' },
  { id: 'b_ind_4', x: -78, z: 78, w: 15, d: 15, h: 12, color: '#3f3f46', district: 'Industrial South', kind: 'building' },

  // Harbor East (Containers & Warehouses)
  { id: 'b_har_1', x: 28, z: 28, w: 16, d: 12, h: 10, color: '#3b4a5e', district: 'Harbor East', kind: 'building' },
  { id: 'b_har_2', x: 78, z: 28, w: 15, d: 14, h: 12, color: '#475569', district: 'Harbor East', kind: 'building' },
  { id: 'b_har_3', x: 28, z: 78, w: 16, d: 14, h: 9, color: '#334155', district: 'Harbor East', kind: 'building' },
  { id: 'b_har_4', x: 78, z: 78, w: 14, d: 16, h: 11, color: '#475569', district: 'Harbor East', kind: 'building' },

  // Tactical Cover Crates / Low Barriers in Combat Zones
  { id: 'cov_1', x: -46, z: 46, w: 3.2, d: 1.8, h: 1.5, color: '#b45309', district: 'Industrial South', kind: 'cover' },
  { id: 'cov_2', x: -62, z: 62, w: 3.2, d: 1.8, h: 1.5, color: '#b45309', district: 'Industrial South', kind: 'cover' },
  { id: 'cov_3', x: 46, z: 46, w: 3.6, d: 2.0, h: 1.6, color: '#0e7490', district: 'Harbor East', kind: 'cover' },
  { id: 'cov_4', x: 62, z: -46, w: 3.2, d: 1.8, h: 1.5, color: '#b45309', district: 'Highland North', kind: 'cover' },
  { id: 'cov_5', x: -12, z: -8, w: 2.8, d: 1.6, h: 1.4, color: '#475569', district: 'Downtown Core', kind: 'cover' },
  { id: 'cov_6', x: 12, z: -8, w: 2.8, d: 1.6, h: 1.4, color: '#475569', district: 'Downtown Core', kind: 'cover' },
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse_pistol: {
    id: 'pulse_pistol',
    name: 'Viper-9 Pistol',
    role: 'Sidearm · Crisp Precision',
    damage: 28,
    fireRateMs: 240,
    magSize: 12,
    reloadTimeSec: 1.1,
    range: 55,
    spread: 0.012,
    pellets: 1,
    muzzleColor: '#f59e0b',
    auto: false,
  },
  tactical_smg: {
    id: 'tactical_smg',
    name: 'Kestrel SMG',
    role: 'Rapid · Close Quarters',
    damage: 18,
    fireRateMs: 105,
    magSize: 30,
    reloadTimeSec: 1.4,
    range: 45,
    spread: 0.036,
    pellets: 1,
    muzzleColor: '#38bdf8',
    auto: true,
  },
  plasma_rifle: {
    id: 'plasma_rifle',
    name: 'Aegis Carbine',
    role: 'Rifle · Mid-Long Range',
    damage: 34,
    fireRateMs: 165,
    magSize: 24,
    reloadTimeSec: 1.6,
    range: 75,
    spread: 0.014,
    pellets: 1,
    muzzleColor: '#34d399',
    auto: true,
  },
  heavy_shotgun: {
    id: 'heavy_shotgun',
    name: 'Breacher-12',
    role: 'Scatter · Heavy Impact',
    damage: 19,
    fireRateMs: 650,
    magSize: 6,
    reloadTimeSec: 1.8,
    range: 26,
    spread: 0.085,
    pellets: 5,
    muzzleColor: '#fb7185',
    auto: false,
  },
};

export const PICKUP_SPAWNS: PickupSpawn[] = [
  { id: 'pk_smg_plaza', kind: 'weapon', weaponId: 'tactical_smg', x: -10, z: 10, label: 'Kestrel SMG' },
  { id: 'pk_rifle_north', kind: 'weapon', weaponId: 'plasma_rifle', x: 54, z: -42, label: 'Aegis Carbine' },
  { id: 'pk_shotgun_ind', kind: 'weapon', weaponId: 'heavy_shotgun', x: -46, z: 58, label: 'Breacher-12' },
  { id: 'pk_rifle_harbor', kind: 'weapon', weaponId: 'plasma_rifle', x: 46, z: 54, label: 'Aegis Carbine' },
  { id: 'pk_med_1', kind: 'medkit', x: 10, z: 12, label: 'Medkit (+45 HP)' },
  { id: 'pk_med_2', kind: 'medkit', x: -54, z: 0, label: 'Medkit (+45 HP)' },
  { id: 'pk_med_3', kind: 'medkit', x: 54, z: 0, label: 'Medkit (+45 HP)' },
  { id: 'pk_med_4', kind: 'medkit', x: -54, z: -48, label: 'Medkit (+45 HP)' },
  { id: 'pk_med_5', kind: 'medkit', x: 0, z: -48, label: 'Medkit (+45 HP)' },
];

export const MISSIONS: MissionDef[] = [
  {
    id: 'm_supply_sweep',
    title: 'Armory & First Contact',
    district: 'Downtown Core',
    description: 'Pick up the Kestrel SMG near Central Plaza and neutralize hostile scouts roaming the avenue.',
    difficulty: 'Standard',
    rewardScore: 500,
    objectives: [
      { id: 'obj_smg', label: 'Collect the Kestrel SMG', type: 'collect_weapon', targetCount: 1, targetWeaponId: 'tactical_smg' },
      { id: 'obj_elim_1', label: 'Eliminate 3 Hostiles', type: 'eliminate', targetCount: 3 },
    ],
  },
  {
    id: 'm_ironworks_raid',
    title: 'Ironworks Yard Raid',
    district: 'Industrial South',
    description: 'Move into the Industrial South combat yard and clear out the entrenched squad.',
    difficulty: 'Standard',
    rewardScore: 800,
    objectives: [
      {
        id: 'obj_reach_ind',
        label: 'Reach Ironworks Combat Yard',
        type: 'reach_zone',
        targetCount: 1,
        targetZone: { x: -54, z: 54, radius: 14, label: 'Ironworks Yard' },
      },
      { id: 'obj_elim_ind', label: 'Neutralize 5 Combat Units', type: 'eliminate', targetCount: 5 },
    ],
  },
  {
    id: 'm_harbor_recon',
    title: 'Harbor Docks Recon',
    district: 'Harbor East',
    description: 'Secure the Eastgate Cargo Docks and acquire the Aegis Carbine.',
    difficulty: 'Hard',
    rewardScore: 1000,
    objectives: [
      {
        id: 'obj_reach_harbor',
        label: 'Infiltrate Eastgate Docks',
        type: 'reach_zone',
        targetCount: 1,
        targetZone: { x: 54, z: 54, radius: 14, label: 'Eastgate Docks' },
      },
      { id: 'obj_get_rifle', label: 'Collect the Aegis Carbine', type: 'collect_weapon', targetCount: 1, targetWeaponId: 'plasma_rifle' },
      { id: 'obj_elim_harbor', label: 'Clear 4 Dock Enforcers', type: 'eliminate', targetCount: 4 },
    ],
  },
  {
    id: 'm_plaza_defense',
    title: 'Defend Nexus Spire',
    district: 'Downtown Core',
    description: 'Hold the Central Nexus Plaza perimeter for 20 seconds against incoming waves.',
    difficulty: 'Elite',
    rewardScore: 1400,
    objectives: [
      {
        id: 'obj_defend_plaza',
        label: 'Hold Central Plaza (20s)',
        type: 'defend_zone',
        targetCount: 20,
        targetZone: { x: 0, z: 0, radius: 18, label: 'Nexus Plaza' },
      },
      { id: 'obj_elim_plaza', label: 'Defeat 4 Attackers', type: 'eliminate', targetCount: 4 },
    ],
  },
];

export const ENEMY_PATROL_ANCHORS = [
  { x: -54, z: 54 },
  { x: 54, z: 54 },
  { x: 54, z: -54 },
  { x: -54, z: -54 },
  { x: 0, z: -54 },
  { x: -54, z: 0 },
  { x: 54, z: 0 },
  { x: 0, z: 54 },
];
