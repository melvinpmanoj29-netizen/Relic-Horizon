export type GamePhase =
  | 'TITLE'
  | 'BRIEFING'
  | 'PLAYING'
  | 'PAUSED'
  | 'ARMORY'
  | 'UPGRADE'
  | 'VICTORY'
  | 'DEFEAT';

export type DifficultyPreset = 'EXPLORER' | 'STANDARD' | 'VETERAN' | 'APEX';

export type QualityMode = 'BALANCED' | 'ULTRA';

export type StanceType = 'FOLLOW' | 'HOLD' | 'FOCUS' | 'REGROUP';

export type WeaponId = 'carbine' | 'rifle' | 'railpistol' | 'launcher';

export type ElementMod = 'NONE' | 'INCENDIARY' | 'CRYO' | 'VOLT';

export type SurfaceType = 'sand' | 'water' | 'basalt' | 'metal' | 'obsidian';

export type EnemySpecies =
  | 'scavenger'
  | 'mercenary'
  | 'mutant'
  | 'hive'
  | 'gunner'
  | 'hound'
  | 'spitter'
  | 'stalker'
  | 'shieldbearer'
  | 'construct'
  | 'warden'
  | 'archon';

export type TileKind =
  | 0 // open floor
  | 1 // solid wall primary (sandstone / biome masonry)
  | 2 // solid wall secondary / pillar (reinforced tower)
  | 3 // ruin arch / concrete barrier with hazard stripe
  | 4 // vault gate (opens when relic claimed)
  | 5 // destructible wooden/steel crate barricade (waist-high, mantleable!)
  | 6 // extraction portal frame
  | 7; // elevated reinforced block

export type HazardKind = 'none' | 'water' | 'ember' | 'acid' | 'shock';

export interface DifficultyConfig {
  label: string;
  description: string;
  enemyHpMultiplier: number;
  enemySpeedMultiplier: number;
  enemyDamageMultiplier: number;
  accuracySpreadRad: number;
  spawnPacingMultiplier: number;
  reactionDelayMultiplier: number;
  flankProbability: number;
  hazardDensityMultiplier: number;
  botAssistScaling: number;
  relicCarrySpeedFactor: number;
  pursuerCountBonus: number;
}

export interface WeaponDef {
  id: WeaponId;
  slot: number;
  name: string;
  shortName: string;
  role: string;
  damage: number;
  weakPointMult: number;
  pellets: number;
  spreadRad: number;
  fireRateSec: number;
  reloadSec: number;
  magSize: number;
  reserveMax: number;
  range: number;
  recoilKick: number;
  shakeAmount: number;
  splashRadius: number;
  piercing: boolean;
  burstCount: number;
  burstIntervalSec: number;
  altName: string;
  altAmmoCost: number;
  altCooldownSec: number;
  projectileSpeed: number;
  color: string;
}

export interface UpgradeCardDef {
  id: string;
  name: string;
  category: 'SURVIVAL' | 'COMBAT' | 'SQUAD' | 'UTILITY';
  effectText: string;
  statDelta: string;
}

export interface ArmoryItemDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  category: 'MOD' | 'SUPPLY' | 'TACTICAL';
  effectTag: string;
  modReward?: ElementMod;
}

export interface RegionPalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonMesaFar: string;
  horizonMountain: string;
  horizonGlow: string;
  sunShaftColor: string;
  floorNear: string;
  floorMid: string;
  floorFar: string;
  ceilingColor: string;
  fogColor: string;
  wallPrimary: string;
  wallPrimaryAlt: string;
  wallSecondary: string;
  concreteColor: string;
  accentTrim: string;
  coverColor: string;
  dustColor: string;
}

export interface RegionDef {
  index: number;
  id: string;
  name: string;
  difficultyLabel: string;
  surface: SurfaceType;
  briefing: string;
  hazardNote: string;
  relicName: string;
  isFinalVault: boolean;
  enemyRoster: { species: EnemySpecies; label: string; trait: string }[];
  baseHpMult: number;
  baseSpeedMult: number;
  baseFlankChance: number;
  baseReactionSec: number;
  pursuerSpecies: EnemySpecies[];
  palette: RegionPalette;
}

export interface EnemySpec {
  species: EnemySpecies;
  name: string;
  baseHp: number;
  baseShield: number;
  speed: number;
  radius: number;
  heightScale: number;
  attackRange: number;
  preferredRange: number;
  damage: number;
  attackCooldown: number;
  telegraphSec: number;
  projectileSpeed: number;
  projectileColor: string;
  isMelee: boolean;
  isBoss?: boolean;
  scoreValue: number;
  rimColor: string;
  bodyColor: string;
  accentColor: string;
  surfaceHit: 'flesh' | 'chitin' | 'metal';
  stealth?: boolean;
  hasFrontShield?: boolean;
  leavesAcid?: boolean;
}

export interface EnemyEntity {
  id: number;
  species: EnemySpecies;
  x: number;
  y: number;
  vx: number;
  vy: number;
  zOffset: number;
  angle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  radius: number;
  state: 'PATROL' | 'ALERT' | 'ADVANCE' | 'FLANK' | 'COVER' | 'TELEGRAPH' | 'ATTACK' | 'STUNNED';
  stateTimer: number;
  attackCooldown: number;
  telegraphTimer: number;
  telegraphMax: number;
  hitFlash: number;
  armorBreakFlash: number;
  animPhase: number;
  flankDir: number;
  patrolOriginX: number;
  patrolOriginY: number;
  stunTimer: number;
  burnTimer: number;
  cryoTimer: number;
  voltTimer: number;
  bossPhase: number;
  bossSubTimer: number;
  isPursuer: boolean;
  seenPlayer: boolean;
  calloutDone: boolean;
  stealthAlpha: number;
  coverPeekOffset: number;
  lastStepSign: number;
}

export type BotRoleState = 'FOLLOW' | 'FLANK' | 'COVER' | 'HOLD' | 'RELOAD' | 'DOWNED' | 'REGROUP';

export interface BotEntity {
  id: number;
  name: string;
  role: string;
  isAndroid: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  mag: number;
  maxMag: number;
  reloadTimer: number;
  fireCooldown: number;
  assistCooldown: number;
  animPhase: number;
  hitFlash: number;
  muzzleFlash: number;
  color: string;
  accentColor: string;
  holdX: number;
  holdY: number;
  coverX: number;
  coverY: number;
  targetEnemyId: number | null;
  roleState: BotRoleState;
  downedTimer: number;
  speakingTimer: number;
  calloutCooldown: number;
}

export interface PickupEntity {
  id: number;
  kind: 'relic' | 'cache' | 'medkit' | 'ammo' | 'credits' | 'lore';
  x: number;
  y: number;
  collected: boolean;
  bobPhase: number;
  label: string;
  subLabel?: string;
  value?: number;
  modReward?: ElementMod;
}

export interface ProjectileEntity {
  id: number;
  owner: 'player' | 'enemy' | 'bot';
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  weakPointMult: number;
  radius: number;
  life: number;
  color: string;
  splashRadius: number;
  piercing: boolean;
  hitIds: Set<number>;
  element: ElementMod;
  isCluster?: boolean;
  isEmp?: boolean;
  isAcid?: boolean;
  isHighAim?: boolean;
  heightOffset: number;
}

export interface TracerArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  z1: number;
  z2: number;
  color: string;
  life: number;
  maxLife: number;
  jagged?: boolean;
}

export interface ShellCasing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  life: number;
  color: string;
}

export interface DustMote {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
  phase: number;
}

export interface SmokePlume {
  wx: number;
  wy: number;
  phase: number;
  scale: number;
}

export interface HazardZone {
  x: number;
  y: number;
  radius: number;
  kind: Exclude<HazardKind, 'none'>;
  dps: number;
  temporary?: boolean;
  life?: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  isSmoke?: boolean;
}

export interface RadarBlip {
  dx: number;
  dy: number;
  bearingDeg: number;
  dist: number;
  kind: 'relic' | 'gate' | 'cache' | 'enemy' | 'bot' | 'boss';
  label?: string;
}

export interface CalloutMsg {
  id: number;
  speaker: string;
  text: string;
  tone: 'info' | 'warn' | 'loot' | 'squad';
  expiresAt: number;
}

export interface PlayerUpgrades {
  maxHpBonus: number;
  maxShieldBonus: number;
  shieldDelayMult: number;
  reloadSpeedMult: number;
  damageMult: number;
  elementalBonus: number;
  empRadiusMult: number;
  scannerRangeMult: number;
  botSynergyMult: number;
  botReviveSpeedMult: number;
  dashCooldownMult: number;
  ammoCapMult: number;
  siphonOnKill: number;
  shardStabilizer: boolean;
  hasThirdBot: boolean;
  unlockedMods: ElementMod[];
  appliedIds: string[];
}

export interface PlayerWeaponState {
  mag: number;
  reserve: number;
  altCooldown: number;
  element: ElementMod;
}

export interface HUDState {
  phase: GamePhase;
  qualityMode: QualityMode;
  regionIndex: number;
  regionName: string;
  difficultyPreset: DifficultyPreset;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  stamina: number; // 0..1
  dashCharge: number; // 0..1
  sprinting: boolean;
  sliding: boolean;
  crouching: boolean;
  adsZoom: number; // 0..1
  carryingRelic: boolean;
  relicName: string;
  relicDistMeters: number;
  gateDistMeters: number;
  relicClaimed: boolean;
  gateOpen: boolean;
  enemiesRemaining: number;
  totalEnemiesSpawned: number;
  cachesFound: number;
  cachesTotal: number;
  loreFound: number;
  score: number;
  credits: number;
  runTimeSec: number;
  regionTimeSec: number;
  kills: number;
  bossHpPct: number | null;
  bossName: string | null;
  bossPhase: number;
  activeWeapon: WeaponDef;
  activeWeaponState: PlayerWeaponState;
  allWeapons: { def: WeaponDef; state: PlayerWeaponState }[];
  reloadingPct: number;
  spreadPct: number;
  hitMarker: { kind: 'hit' | 'crit' | 'armor' | 'kill'; seq: number } | null;
  damageFlash: number;
  damageAngleRad: number | null;
  muzzleFlash: number;
  portraitPulse: number;
  interactPrompt: string | null;
  stance: StanceType;
  bots: {
    id: number;
    name: string;
    role: string;
    isAndroid: boolean;
    hp: number;
    maxHp: number;
    downed: boolean;
    reloading: boolean;
    roleState: BotRoleState;
    color: string;
  }[];
  radarBlips: RadarBlip[];
  callouts: CalloutMsg[];
  surfaceHazard: HazardKind;
  pointerLocked: boolean;
  telegraphWarning: boolean;
  lowHpWarning: boolean;
  shieldWarning: boolean;
  hazardWarning: boolean;
  canReviveBot: string | null;
  canMantle: boolean;
}

export interface BestRunStats {
  highestRegionCleared: number;
  bestScore: number;
  totalCreditsBanked: number;
  fastestExtractionSec: number | null;
  totalRuns: number;
  totalRelicsRecovered: number;
  preferredDifficulty: DifficultyPreset;
  qualityMode: QualityMode;
  mouseSensitivity: number;
  soundEnabled: boolean;
}

export interface RunSummary {
  victory: boolean;
  regionReached: number;
  score: number;
  credits: number;
  kills: number;
  loreFound: number;
  relicsClaimed: number;
  totalTimeSec: number;
  isNewBestScore: boolean;
  isNewBestTime: boolean;
  isNewHighestRegion: boolean;
}
