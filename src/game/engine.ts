import { audio } from './audio';
import {
  ARMORY_ITEMS,
  DIFFICULTY_CONFIG,
  ENEMY_SPECS,
  ENGINE_TUNING,
  REGIONS,
  UPGRADE_POOL,
  WEAPON_ORDER,
  WEAPONS,
} from './config';
import { buildRegionMap, RegionMapData } from './maps';
import { getWaterCausticsSheet } from './materials';
import { loadBestStats, saveBestStats } from './storage';
import {
  drawBotSprite,
  drawEnemySprite,
  drawFirstPersonWeapon,
  drawParallaxSkybox,
  drawPickupSprite,
  getRegionTextures,
} from './textures';
import {
  BestRunStats,
  BotEntity,
  CalloutMsg,
  DifficultyPreset,
  DustMote,
  ElementMod,
  EnemyEntity,
  EnemySpecies,
  GamePhase,
  HazardKind,
  HazardZone,
  HUDState,
  ParticleEntity,
  PickupEntity,
  PlayerUpgrades,
  PlayerWeaponState,
  ProjectileEntity,
  QualityMode,
  RadarBlip,
  RunSummary,
  ShellCasing,
  SmokePlume,
  StanceType,
  TracerArc,
  UpgradeCardDef,
  WeaponId,
} from './types';

interface EngineCallbacks {
  onHudUpdate: (hud: HUDState) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onUpgradeChoices: (cards: UpgradeCardDef[]) => void;
  onRunEnd: (summary: RunSummary) => void;
  onStatsChange: (stats: BestRunStats) => void;
}

export class RelicHorizonEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bloomCanvas: HTMLCanvasElement;
  private bloomCtx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;
  private hudEmitAccum = 0;
  private zBuffer: Float32Array = new Float32Array(800);

  private phase: GamePhase = 'TITLE';
  private stats: BestRunStats;
  private difficulty: DifficultyPreset;
  private qualityMode: QualityMode;
  private regionIndex = 0;
  private map!: RegionMapData;

  // Player state
  private px = 10;
  private py = 16;
  private pvx = 0;
  private pvy = 0;
  private pAngle = -Math.PI / 2;
  private eyeElevation = 0;
  private mantleElev = 0;
  private crouchLerp = 0; // 0 standing, 1 crouched
  private adsZoom = 0; // 0 hip, 1 ADS
  private stamina = 1;
  private hp = ENGINE_TUNING.baseHp;
  private maxHp = ENGINE_TUNING.baseHp;
  private shield = ENGINE_TUNING.baseShield;
  private maxShield = ENGINE_TUNING.baseShield;
  private shieldRegenTimer = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirY = 0;
  private carryingRelic = false;
  private gateOpen = false;
  private bobPhase = 0;
  private stepAccum = 0;
  private screenShake = 0;
  private flinchTilt = 0;
  private hitstopTimer = 0;
  private damageFlash = 0;
  private damageAngleRad: number | null = null;
  private muzzleFlash = 0;
  private recoil = 0;
  private portraitPulse = 0;
  private fovPunch = 0;
  private hazardTickAccum = 0;

  // Weapon state
  private activeWeaponId: WeaponId = 'railpistol';
  private weaponStates!: Record<WeaponId, PlayerWeaponState>;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private reloadDuration = 0;
  private burstRemaining = 0;
  private burstTimer = 0;
  private hitMarker: { kind: 'hit' | 'crit' | 'armor' | 'kill'; seq: number } | null = null;
  private hitMarkerSeq = 0;

  // Progression state
  private score = 0;
  private credits = 240; // Starting tactical allowance so players can sample the Armory!
  private kills = 0;
  private loreFound = 0;
  private relicsClaimed = 0;
  private runTimeSec = 0;
  private regionTimeSec = 0;
  private totalEnemiesSpawned = 0;
  private cachesFound = 0;
  private cachesTotal = 0;
  private upgrades!: PlayerUpgrades;
  private stance: StanceType = 'FOLLOW';
  private focusedEnemyId: number | null = null;
  private reviveCooldown = 0;

  // Entities & Atmospheric FX
  private nextId = 1;
  private enemies: EnemyEntity[] = [];
  private bots: BotEntity[] = [];
  private pickups: PickupEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private tracers: TracerArc[] = [];
  private casings: ShellCasing[] = [];
  private dustMotes: DustMote[] = [];
  private smokePlumes: SmokePlume[] = [];
  private tempHazards: HazardZone[] = [];
  private particles: ParticleEntity[] = [];
  private callouts: CalloutMsg[] = [];
  private calloutId = 1;
  private pursuerWaveTriggered = false;
  private shockPhaseTimer = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private middleMouseDown = false;
  private pointerLocked = false;
  private dragAiming = false;
  private lastDragX = 0;
  private globalTime = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.bloomCanvas = document.createElement('canvas');
    this.bloomCtx = this.bloomCanvas.getContext('2d')!;
    this.callbacks = callbacks;
    this.stats = loadBestStats();
    this.difficulty = this.stats.preferredDifficulty;
    this.qualityMode = this.stats.qualityMode;
    audio.setEnabled(this.stats.soundEnabled);
    this.initDustMotes();
    this.resetUpgrades();
    this.initWeaponStates();
    this.loadRegion(0);
    this.bindEvents();
    this.handleResize();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private initDustMotes(): void {
    this.dustMotes = [];
    for (let i = 0; i < 42; i++) {
      this.dustMotes.push({
        x: Math.random(),
        y: Math.random(),
        size: 1 + Math.random() * 2.2,
        speed: 0.015 + Math.random() * 0.032,
        alpha: 0.18 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private resetUpgrades(): void {
    this.upgrades = {
      maxHpBonus: 0,
      maxShieldBonus: 0,
      shieldDelayMult: 1,
      reloadSpeedMult: 1,
      damageMult: 1,
      elementalBonus: 1,
      empRadiusMult: 1,
      scannerRangeMult: 1,
      botSynergyMult: 1,
      botReviveSpeedMult: 1,
      dashCooldownMult: 1,
      ammoCapMult: 1,
      siphonOnKill: 0,
      shardStabilizer: false,
      hasThirdBot: false,
      unlockedMods: [],
      appliedIds: [],
    };
  }

  private initWeaponStates(): void {
    this.weaponStates = {
      railpistol: {
        mag: WEAPONS.railpistol.magSize,
        reserve: WEAPONS.railpistol.reserveMax,
        altCooldown: 0,
        element: 'NONE',
      },
      carbine: {
        mag: WEAPONS.carbine.magSize,
        reserve: WEAPONS.carbine.reserveMax,
        altCooldown: 0,
        element: 'NONE',
      },
      rifle: {
        mag: WEAPONS.rifle.magSize,
        reserve: WEAPONS.rifle.reserveMax,
        altCooldown: 0,
        element: 'NONE',
      },
      launcher: {
        mag: WEAPONS.launcher.magSize,
        reserve: WEAPONS.launcher.reserveMax,
        altCooldown: 0,
        element: 'NONE',
      },
    };
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    audio.setMutedForPause(true);
  }

  private handleResize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, this.qualityMode === 'ULTRA' ? 1.5 : 1.0);
    const w = Math.max(320, Math.floor(window.innerWidth * dpr));
    const h = Math.max(200, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.bloomCanvas.width = Math.max(96, Math.floor(w / 4));
      this.bloomCanvas.height = Math.max(60, Math.floor(h / 4));
      this.zBuffer = new Float32Array(Math.ceil(w / 2) + 4);
    }
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.emitHud();
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'PLAYING') e.preventDefault();
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'PLAYING') return;
    audio.unlock();
    if (!this.pointerLocked) {
      this.tryRequestPointerLock();
      this.dragAiming = true;
      this.lastDragX = e.clientX;
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.tryFirePrimary();
    } else if (e.button === 1) {
      e.preventDefault();
      this.middleMouseDown = true;
    } else if (e.button === 2) {
      this.tryFireAlt();
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 1) this.middleMouseDown = false;
    this.dragAiming = false;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'PLAYING') return;
    const adsScale = 1 - this.adsZoom * 0.42;
    const sens = 0.0023 * this.stats.mouseSensitivity * adsScale;
    if (this.pointerLocked) {
      this.pAngle += e.movementX * sens;
    } else if (this.dragAiming) {
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.pAngle += dx * sens * 1.45;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.phase !== 'PLAYING') return;
    const idx = WEAPON_ORDER.indexOf(this.activeWeaponId);
    const dir = e.deltaY > 0 ? 1 : -1;
    const nextIdx = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(WEAPON_ORDER[nextIdx]);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'AltLeft'].includes(code)
    ) {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') e.preventDefault();
    }
    this.keys.add(code);

    if (this.phase === 'PLAYING') {
      audio.unlock();
      if (code === 'Escape' || code === 'KeyP') {
        this.togglePause();
        return;
      }
      if (code === 'KeyB' || code === 'Tab') {
        this.openArmory();
        return;
      }
      if (code === 'KeyR') this.startReload();
      if (code === 'Space') this.triggerDashOrMantle();
      if (code === 'KeyE') this.tryInteract();
      if (code === 'KeyQ' || code === 'KeyF') this.tryFireAlt();
      if (code === 'Digit1') this.switchWeapon('railpistol');
      if (code === 'Digit2') this.switchWeapon('carbine');
      if (code === 'Digit3') this.switchWeapon('rifle');
      if (code === 'Digit4') this.switchWeapon('launcher');
      if (code === 'KeyZ') this.setStance('FOLLOW');
      if (code === 'KeyX') this.setStance('HOLD');
      if (code === 'KeyC') this.setStance('FOCUS');
      if (code === 'KeyV') this.setStance('REGROUP');
      if (code === 'KeyK' || code === 'Enter') this.tryFirePrimary();
    } else if (this.phase === 'PAUSED') {
      if (code === 'Escape' || code === 'KeyP') this.togglePause();
    } else if (this.phase === 'ARMORY') {
      if (code === 'Escape' || code === 'KeyB' || code === 'Tab') this.closeArmory();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  public tryRequestPointerLock(): void {
    try {
      if (this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // Fallback drag/arrow aim handles iframes smoothly
    }
  }

  private releasePointerLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  // --- Public UI API ---

  public startNewCampaign(startRegion = 0, difficulty?: DifficultyPreset): void {
    audio.unlock();
    if (difficulty) {
      this.difficulty = difficulty;
      this.stats.preferredDifficulty = difficulty;
      saveBestStats(this.stats);
      this.callbacks.onStatsChange({ ...this.stats });
    }
    this.resetUpgrades();
    this.initWeaponStates();
    this.score = 0;
    this.credits = 240;
    this.kills = 0;
    this.loreFound = 0;
    this.relicsClaimed = 0;
    this.runTimeSec = 0;
    this.activeWeaponId = 'railpistol';
    this.loadRegion(startRegion);
    this.setPhase('BRIEFING');
  }

  public enterActiveRegion(): void {
    audio.unlock();
    this.setPhase('PLAYING');
    this.tryRequestPointerLock();
    this.addCallout('VEX', `Squad online. Tracking ${REGIONS[this.regionIndex].relicName}.`, 'squad');
  }

  public retryCurrentRegion(): void {
    audio.unlock();
    this.loadRegion(this.regionIndex);
    this.setPhase('PLAYING');
    this.tryRequestPointerLock();
  }

  public returnToTitle(): void {
    this.releasePointerLock();
    this.keys.clear();
    this.mouseDownLeft = false;
    this.loadRegion(0);
    this.setPhase('TITLE');
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.releasePointerLock();
      this.keys.clear();
      this.mouseDownLeft = false;
      audio.setMutedForPause(true);
      this.setPhase('PAUSED');
    } else if (this.phase === 'PAUSED') {
      audio.setMutedForPause(false);
      this.setPhase('PLAYING');
      this.tryRequestPointerLock();
    }
  }

  public openArmory(): void {
    if (this.phase !== 'PLAYING' && this.phase !== 'PAUSED') return;
    this.releasePointerLock();
    this.keys.clear();
    this.mouseDownLeft = false;
    audio.setMutedForPause(true);
    this.setPhase('ARMORY');
  }

  public closeArmory(): void {
    if (this.phase !== 'ARMORY') return;
    audio.setMutedForPause(false);
    this.setPhase('PLAYING');
    this.tryRequestPointerLock();
  }

  public purchaseArmoryItem(itemId: string): boolean {
    const item = ARMORY_ITEMS.find((i) => i.id === itemId);
    if (!item || this.credits < item.cost) return false;
    this.credits -= item.cost;

    switch (item.id) {
      case 'armory_med_ammo':
        this.hp = this.maxHp;
        this.shield = this.maxShield;
        for (const wid of WEAPON_ORDER) {
          const def = WEAPONS[wid];
          this.weaponStates[wid].reserve = Math.round(def.reserveMax * this.upgrades.ammoCapMult);
          this.weaponStates[wid].mag = def.magSize;
        }
        this.addCallout('ARMORY', 'Health, shields, and ammo restored.', 'loot');
        break;
      case 'armory_volt':
      case 'armory_incendiary':
      case 'armory_cryo':
        if (item.modReward) this.applyElementalMod(item.modReward);
        this.addCallout('ARMORY', `${item.name} fitted to active weapon.`, 'loot');
        break;
      case 'armory_emp_boost':
        this.upgrades.empRadiusMult *= 1.3;
        this.weaponStates.railpistol.altCooldown = 0;
        this.addCallout('ARMORY', 'EMP Arc radius expanded by +30%.', 'loot');
        break;
      case 'armory_shield_cap':
        this.upgrades.maxShieldBonus += 25;
        this.upgrades.shieldDelayMult *= 0.82;
        this.maxShield = ENGINE_TUNING.baseShield + this.upgrades.maxShieldBonus;
        this.shield = this.maxShield;
        this.addCallout('ARMORY', 'Shield capacity & recharge upgraded.', 'loot');
        break;
      case 'armory_squad_rig':
        this.upgrades.botSynergyMult *= 1.22;
        this.bots.forEach((b) => {
          b.downedTimer = 0;
          b.hp = b.maxHp;
        });
        this.addCallout('ARMORY', 'VEX & KORA overclocked and repaired.', 'squad');
        break;
      case 'armory_stabilizer':
        this.upgrades.shardStabilizer = true;
        this.upgrades.scannerRangeMult *= 1.25;
        this.addCallout('ARMORY', 'Shard carry penalty removed.', 'loot');
        break;
    }
    audio.playRelicChime(false);
    this.emitHud();
    return true;
  }

  public setDifficulty(preset: DifficultyPreset): void {
    this.difficulty = preset;
    this.stats.preferredDifficulty = preset;
    saveBestStats(this.stats);
    this.callbacks.onStatsChange({ ...this.stats });
    this.emitHud();
  }

  public setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
    this.stats.qualityMode = mode;
    saveBestStats(this.stats);
    this.handleResize();
    this.callbacks.onStatsChange({ ...this.stats });
    this.emitHud();
  }

  public setSensitivity(sens: number): void {
    this.stats.mouseSensitivity = Math.min(2.2, Math.max(0.35, sens));
    saveBestStats(this.stats);
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public setSoundEnabled(enabled: boolean): void {
    this.stats.soundEnabled = enabled;
    audio.setEnabled(enabled);
    saveBestStats(this.stats);
    this.callbacks.onStatsChange({ ...this.stats });
  }

  public switchWeapon(id: WeaponId): void {
    if (id === this.activeWeaponId) return;
    this.activeWeaponId = id;
    this.reloadTimer = 0;
    this.reloadDuration = 0;
    this.burstRemaining = 0;
    this.recoil = 0.25;
    audio.playReload('start');
    this.emitHud();
  }

  public setStance(stance: StanceType): void {
    this.stance = stance;
    audio.playCommandPing();
    if (stance === 'HOLD') {
      this.bots.forEach((b) => {
        b.holdX = b.x;
        b.holdY = b.y;
        b.roleState = 'HOLD';
      });
      this.addCallout('VEX', 'Anchoring defensive perimeter at cover.', 'squad');
    } else if (stance === 'FOCUS') {
      const target = this.findEnemyUnderCrosshair();
      if (target) {
        this.focusedEnemyId = target.id;
        this.addCallout('KORA', `Locking fire on ${ENEMY_SPECS[target.species].name}!`, 'squad');
      } else {
        this.addCallout('KORA', 'Focusing closest hostile threat.', 'squad');
      }
    } else if (stance === 'REGROUP') {
      this.addCallout('KORA', 'Collapsing to your flank — med pulse active!', 'squad');
      this.bots.forEach((b) => {
        b.roleState = 'REGROUP';
        if (b.downedTimer <= 0 && b.assistCooldown <= 0) {
          this.hp = Math.min(this.maxHp, this.hp + 18 * this.upgrades.botSynergyMult);
          this.shield = Math.min(this.maxShield, this.shield + 22 * this.upgrades.botSynergyMult);
          b.assistCooldown = 14;
        }
      });
    } else {
      this.addCallout('VEX', 'Shifting to flank formation.', 'squad');
    }
    this.emitHud();
  }

  public applyUpgradeChoice(cardId: string): void {
    this.upgrades.appliedIds.push(cardId);
    switch (cardId) {
      case 'shield_delay':
        this.upgrades.shieldDelayMult *= 0.7;
        this.upgrades.maxShieldBonus += 25;
        break;
      case 'emp_chain':
        this.upgrades.empRadiusMult *= 1.45;
        this.upgrades.damageMult *= 1.1;
        break;
      case 'squad_synergy':
        this.upgrades.botSynergyMult *= 1.3;
        this.upgrades.botReviveSpeedMult *= 1.4;
        break;
      case 'relic_scanner':
        this.upgrades.scannerRangeMult *= 1.45;
        this.upgrades.shardStabilizer = true;
        break;
      case 'element_core':
        this.upgrades.damageMult *= 1.18;
        this.upgrades.elementalBonus *= 1.35;
        this.applyElementalMod(
          this.upgrades.unlockedMods.includes('VOLT') ? 'INCENDIARY' : 'VOLT',
        );
        break;
      case 'quick_loader':
        this.upgrades.reloadSpeedMult *= 1.25;
        break;
      case 'armor_weave':
        this.upgrades.maxHpBonus += 40;
        break;
      case 'thruster_boots':
        this.upgrades.dashCooldownMult *= 0.72;
        break;
    }

    for (const wid of WEAPON_ORDER) {
      const def = WEAPONS[wid];
      this.weaponStates[wid].reserve = Math.round(def.reserveMax * this.upgrades.ammoCapMult);
      this.weaponStates[wid].mag = def.magSize;
    }

    this.loadRegion(this.regionIndex + 1);
    this.setPhase('BRIEFING');
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.callbacks.onPhaseChange(phase);
    this.emitHud();
  }

  private loadRegion(index: number): void {
    this.regionIndex = Math.max(0, Math.min(REGIONS.length - 1, index));
    const region = REGIONS[this.regionIndex];
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    this.map = buildRegionMap(this.regionIndex);
    audio.setSurfaceEcho(region.surface);

    this.px = this.map.spawnX;
    this.py = this.map.spawnY;
    this.pvx = 0;
    this.pvy = 0;
    this.pAngle = this.map.spawnAngle;
    this.eyeElevation = 0;
    this.mantleElev = 0;
    this.stamina = 1;

    this.maxHp = ENGINE_TUNING.baseHp + this.upgrades.maxHpBonus;
    this.maxShield = ENGINE_TUNING.baseShield + this.upgrades.maxShieldBonus;
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.carryingRelic = false;
    this.gateOpen = false;
    this.pursuerWaveTriggered = false;
    this.regionTimeSec = 0;
    this.reloadTimer = 0;
    this.burstRemaining = 0;
    this.fireCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.focusedEnemyId = null;

    for (const wid of WEAPON_ORDER) {
      const def = WEAPONS[wid];
      const maxRes = Math.round(def.reserveMax * this.upgrades.ammoCapMult);
      this.weaponStates[wid].mag = def.magSize;
      this.weaponStates[wid].reserve = Math.max(this.weaponStates[wid].reserve, Math.round(maxRes * 0.85));
      this.weaponStates[wid].altCooldown = 0;
    }

    // Spawn Enemies
    this.enemies = [];
    for (const sp of this.map.enemySpawns) {
      this.enemies.push(this.createEnemy(sp.species, sp.x, sp.y, false));
    }
    this.totalEnemiesSpawned = this.enemies.length;

    // Spawn iconic VEX (tactical android) & KORA (human vanguard) in front-flank showcase slots!
    this.bots = [
      {
        id: this.nextId++,
        name: 'VEX',
        role: 'Tactical Android',
        isAndroid: true,
        x: this.clampOpen(this.px - 1.25, this.py - 1.55).x,
        y: this.clampOpen(this.px - 1.25, this.py - 1.55).y,
        vx: 0,
        vy: 0,
        angle: this.pAngle,
        hp: 110 + this.regionIndex * 18,
        maxHp: 110 + this.regionIndex * 18,
        mag: 18,
        maxMag: 18,
        reloadTimer: 0,
        fireCooldown: 0.4,
        assistCooldown: 4,
        animPhase: 0.4,
        hitFlash: 0,
        muzzleFlash: 0,
        color: '#475569',
        accentColor: '#38BDF8',
        holdX: this.px - 1.25,
        holdY: this.py - 1.55,
        coverX: this.px - 1.25,
        coverY: this.py - 1.55,
        targetEnemyId: null,
        roleState: 'FOLLOW',
        downedTimer: 0,
        speakingTimer: 0,
        calloutCooldown: 0,
      },
      {
        id: this.nextId++,
        name: 'KORA',
        role: 'Human Vanguard',
        isAndroid: false,
        x: this.clampOpen(this.px + 1.25, this.py - 1.35).x,
        y: this.clampOpen(this.px + 1.25, this.py - 1.35).y,
        vx: 0,
        vy: 0,
        angle: this.pAngle,
        hp: 110 + this.regionIndex * 18,
        maxHp: 110 + this.regionIndex * 18,
        mag: 24,
        maxMag: 24,
        reloadTimer: 0,
        fireCooldown: 0.55,
        assistCooldown: 5,
        animPhase: 1.8,
        hitFlash: 0,
        muzzleFlash: 0,
        color: '#6B624E',
        accentColor: '#FBBF24',
        holdX: this.px + 1.25,
        holdY: this.py - 1.35,
        coverX: this.px + 1.25,
        coverY: this.py - 1.35,
        targetEnemyId: null,
        roleState: 'FOLLOW',
        downedTimer: 0,
        speakingTimer: 0,
        calloutCooldown: 0,
      },
    ];

    // Distant environmental smoke plumes for dramatic depth
    this.smokePlumes = [
      { wx: 4.5, wy: 4.5, phase: 0, scale: 1.0 },
      { wx: 15.5, wy: 5.5, phase: 2.1, scale: 0.85 },
      { wx: 9.5, wy: 2.5, phase: 4.2, scale: 1.1 },
    ];

    // Pickups: Relic, Side Caches, Medkits/Ammo/Credits
    this.pickups = [];
    this.pickups.push({
      id: this.nextId++,
      kind: 'relic',
      x: this.map.relicX,
      y: this.map.relicY,
      collected: false,
      bobPhase: 0,
      label: region.relicName,
    });

    this.cachesTotal = this.map.caches.length;
    this.cachesFound = 0;
    for (const c of this.map.caches) {
      this.pickups.push({
        id: this.nextId++,
        kind: c.isLore ? 'lore' : 'cache',
        x: c.x,
        y: c.y,
        collected: false,
        bobPhase: Math.random() * 6,
        label: c.label,
        modReward: c.modReward,
        value: c.isLore ? 260 : 320,
      });
    }

    for (const p of this.map.pickups) {
      this.pickups.push({
        id: this.nextId++,
        kind: p.kind,
        x: p.x,
        y: p.y,
        collected: false,
        bobPhase: Math.random() * 6,
        label: p.kind === 'medkit' ? 'Med-Kit' : p.kind === 'ammo' ? 'Ammo Crate' : 'Credits',
        value: p.kind === 'credits' ? 140 + this.regionIndex * 40 : 45,
      });
    }

    this.projectiles = [];
    this.tracers = [];
    this.casings = [];
    this.tempHazards = [];
    this.particles = [];
    this.callouts = [];

    if (diff.hazardDensityMultiplier > 1.15 && region.index >= 2) {
      this.tempHazards.push({
        x: this.map.relicX + 2.2,
        y: this.map.relicY + 2.2,
        radius: 0.9,
        kind: region.index === 2 ? 'ember' : region.index === 3 ? 'acid' : 'shock',
        dps: 11,
      });
    }
  }

  private createEnemy(species: EnemySpecies, x: number, y: number, isPursuer: boolean): EnemyEntity {
    const spec = ENEMY_SPECS[species];
    const region = REGIONS[this.regionIndex];
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    const hpMult = region.baseHpMult * diff.enemyHpMultiplier * (isPursuer ? 0.92 : 1);
    const maxHp = Math.round(spec.baseHp * hpMult);
    const maxShield = Math.round(spec.baseShield * hpMult);

    return {
      id: this.nextId++,
      species,
      x,
      y,
      vx: 0,
      vy: 0,
      zOffset: 0,
      angle: Math.atan2(this.py - y, this.px - x),
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      radius: spec.radius,
      state: isPursuer ? 'ADVANCE' : 'PATROL',
      stateTimer: 1 + Math.random() * 1.4,
      attackCooldown: 0.7 + Math.random() * 0.7,
      telegraphTimer: 0,
      telegraphMax: spec.telegraphSec,
      hitFlash: 0,
      armorBreakFlash: 0,
      animPhase: Math.random() * 6,
      flankDir: Math.random() < 0.5 ? -1 : 1,
      patrolOriginX: x,
      patrolOriginY: y,
      stunTimer: 0,
      burnTimer: 0,
      cryoTimer: 0,
      voltTimer: 0,
      bossPhase: 1,
      bossSubTimer: 0,
      isPursuer,
      seenPlayer: isPursuer,
      calloutDone: isPursuer,
      stealthAlpha: spec.stealth ? 0.3 : 1,
      coverPeekOffset: 0,
      lastStepSign: 1,
    };
  }

  private clampOpen(x: number, y: number): { x: number; y: number } {
    const tx = Math.max(1, Math.min(this.map.width - 2, Math.floor(x)));
    const ty = Math.max(1, Math.min(this.map.height - 2, Math.floor(y)));
    if (this.isSolidTile(tx, ty)) {
      for (let r = 1; r <= 3; r++) {
        for (let oy = -r; oy <= r; oy++) {
          for (let ox = -r; ox <= r; ox++) {
            const nx = tx + ox;
            const ny = ty + oy;
            if (!this.isSolidTile(nx, ny)) return { x: nx + 0.5, y: ny + 0.5 };
          }
        }
      }
    }
    return { x, y };
  }

  private isSolidTile(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return true;
    return this.map.tiles[ty * this.map.width + tx] !== 0;
  }

  private getTileKind(tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return 1;
    return this.map.tiles[ty * this.map.width + tx];
  }

  private getElevationAt(x: number, y: number): number {
    const tx = Math.max(0, Math.min(this.map.width - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(this.map.height - 1, Math.floor(y)));
    return this.map.elevation[ty * this.map.width + tx];
  }

  private getHazardAt(x: number, y: number): HazardKind {
    const tx = Math.max(0, Math.min(this.map.width - 1, Math.floor(x)));
    const ty = Math.max(0, Math.min(this.map.height - 1, Math.floor(y)));
    const base = this.map.hazards[ty * this.map.width + tx];
    if (base !== 'none') return base;
    for (const h of this.tempHazards) {
      const dx = x - h.x;
      const dy = y - h.y;
      if (dx * dx + dy * dy <= h.radius * h.radius) return h.kind;
    }
    return 'none';
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist / 0.22);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tx = Math.floor(x1 + dx * t);
      const ty = Math.floor(y1 + dy * t);
      if (this.isSolidTile(tx, ty)) return false;
    }
    return true;
  }

  private addCallout(speaker: string, text: string, tone: CalloutMsg['tone']): void {
    const msg: CalloutMsg = {
      id: this.calloutId++,
      speaker,
      text,
      tone,
      expiresAt: this.globalTime + 4.4,
    };
    this.callouts.push(msg);
    if (this.callouts.length > 4) this.callouts.shift();
  }

  // --- Loop ---

  private loop = (ts: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.globalTime += rawDt;

    if (this.phase === 'PLAYING') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= rawDt;
      } else {
        this.update(rawDt);
      }
    } else if (this.phase === 'TITLE' || this.phase === 'BRIEFING') {
      // Iconic slow panoramic canyon gaze on title screen showcasing VEX & KORA!
      this.pAngle = -Math.PI / 2 + Math.sin(this.globalTime * 0.22) * 0.26;
      this.updateDustMotes(rawDt * 0.7);
      this.updateParticles(rawDt * 0.5);
    }

    this.render();

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.042) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.runTimeSec += dt;
    this.regionTimeSec += dt;
    this.shockPhaseTimer += dt;

    // Fade timers
    this.screenShake = Math.max(0, this.screenShake - dt * 2.8);
    this.flinchTilt *= Math.max(0, 1 - dt * 10);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 11);
    this.recoil = Math.max(0, this.recoil - dt * 5.2);
    this.portraitPulse = Math.max(0, this.portraitPulse - dt * 4.5);
    this.fovPunch = Math.max(0, this.fovPunch - dt * 4.0);
    this.mantleElev = Math.max(0, this.mantleElev - dt * 2.8);
    this.reviveCooldown = Math.max(0, this.reviveCooldown - dt);

    // Smooth ADS zoom (hold Alt / KeyT / Middle mouse)
    const wantAds = this.keys.has('AltLeft') || this.keys.has('KeyT') || this.middleMouseDown;
    this.adsZoom += ((wantAds ? 1 : 0) - this.adsZoom) * Math.min(1, dt * 12);

    // Smooth crouch/cover lean (hold Ctrl)
    const wantCrouch = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    this.crouchLerp += ((wantCrouch ? 1 : 0) - this.crouchLerp) * Math.min(1, dt * 11);

    this.callouts = this.callouts.filter((c) => c.expiresAt > this.globalTime);

    // Keyboard turn fallback
    const turnSpeed = 2.4 * (1 - this.adsZoom * 0.42);
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyJ')) this.pAngle -= turnSpeed * dt;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyL')) this.pAngle += turnSpeed * dt;

    this.updatePlayerMovement(dt);
    this.updateWeapons(dt);
    this.updateTracersAndCasings(dt);
    this.updateDustMotes(dt);

    // Shield regen with upgrade delay multiplier
    if (this.shieldRegenTimer > 0) {
      this.shieldRegenTimer -= dt;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + ENGINE_TUNING.shieldRegenPerSec * dt);
    }

    this.updateBots(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateTempHazards(dt);
    this.updateParticles(dt);
    this.checkPickupsAndGate(dt);

    const activeThreat = this.enemies.filter((e) => e.seenPlayer).length;
    audio.updateCombatIntensity(Math.min(1, activeThreat * 0.16 + (this.carryingRelic ? 0.3 : 0)));

    if (this.hp <= 0) {
      this.hp = 0;
      this.finishRun(false);
    }
  }

  private updatePlayerMovement(dt: number): void {
    const region = REGIONS[this.regionIndex];
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    const hazard = this.getHazardAt(this.px, this.py);

    this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    let inputF = 0;
    let inputS = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputF -= 1;
    if (this.keys.has('KeyD')) inputS += 1;
    if (this.keys.has('KeyA')) inputS -= 1;

    const len = Math.hypot(inputF, inputS);
    if (len > 0) {
      inputF /= len;
      inputS /= len;
    }

    const wantSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && inputF > 0 && this.crouchLerp < 0.3;
    const isSprinting = wantSprint && this.stamina > 0.08;
    if (isSprinting && len > 0) {
      this.stamina = Math.max(0, this.stamina - ENGINE_TUNING.staminaDrainPerSec * dt);
    } else {
      this.stamina = Math.min(1, this.stamina + ENGINE_TUNING.staminaRegenPerSec * dt);
    }

    const carryMult =
      this.carryingRelic && !this.upgrades.shardStabilizer ? diff.relicCarrySpeedFactor : 1.0;
    const crouchMult = 1 - this.crouchLerp * (1 - ENGINE_TUNING.crouchMultiplier);
    const adsMult = 1 - this.adsZoom * 0.25;
    const maxSpeed =
      ENGINE_TUNING.baseMoveSpeed *
      (isSprinting ? ENGINE_TUNING.sprintMultiplier : 1) *
      carryMult *
      crouchMult *
      adsMult;

    const cos = Math.cos(this.pAngle);
    const sin = Math.sin(this.pAngle);
    const wishX = cos * inputF - sin * inputS;
    const wishY = sin * inputF + cos * inputS;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashDirX * ENGINE_TUNING.dashSpeed;
      this.pvy = this.dashDirY * ENGINE_TUNING.dashSpeed;
      this.fovPunch = Math.max(this.fovPunch, 0.72);
    } else {
      const friction =
        hazard === 'water' ? ENGINE_TUNING.waterSlipFriction : ENGINE_TUNING.slideFriction;
      const targetVx = wishX * maxSpeed;
      const targetVy = wishY * maxSpeed;
      const blend = Math.min(1, friction * dt * 2.0);
      this.pvx += (targetVx - this.pvx) * blend;
      this.pvy += (targetVy - this.pvy) * blend;
    }

    const r = ENGINE_TUNING.playerRadius;
    const nextX = this.px + this.pvx * dt;
    if (!this.collidesCircle(nextX, this.py, r)) this.px = nextX;
    else this.pvx = 0;
    const nextY = this.py + this.pvy * dt;
    if (!this.collidesCircle(this.px, nextY, r)) this.py = nextY;
    else this.pvy = 0;

    // Smooth vertical eye elevation on ramps/steps + crouch drop + crate mantle
    const targetElev = this.getElevationAt(this.px, this.py) - this.crouchLerp * 0.24 + this.mantleElev;
    this.eyeElevation += (targetElev - this.eyeElevation) * Math.min(1, dt * 11);

    // Bob & surface-matched footsteps
    const speed = Math.hypot(this.pvx, this.pvy);
    if (speed > 0.6 && this.dashTimer <= 0) {
      this.bobPhase += dt * (isSprinting ? 13 : this.crouchLerp > 0.5 ? 7 : 9.6);
      this.stepAccum += speed * dt;
      if (this.stepAccum >= (isSprinting ? 2.1 : 1.75)) {
        this.stepAccum = 0;
        const surf = hazard === 'water' ? 'water' : region.surface;
        audio.playFootstep(surf, isSprinting, this.crouchLerp > 0.5);
      }
    }

    // Environmental hazard DPS
    this.hazardTickAccum += dt;
    if (this.hazardTickAccum >= 0.42) {
      this.hazardTickAccum = 0;
      if (hazard === 'ember') this.damagePlayer(5 * diff.hazardDensityMultiplier, this.px, this.py);
      else if (hazard === 'acid') this.damagePlayer(7 * diff.hazardDensityMultiplier, this.px, this.py);
      else if (hazard === 'shock' && Math.sin(this.shockPhaseTimer * 2.2) > 0.2) {
        this.damagePlayer(9 * diff.hazardDensityMultiplier, this.px, this.py);
      }
    }
  }

  private collidesCircle(x: number, y: number, r: number): boolean {
    const minTx = Math.floor(x - r);
    const maxTx = Math.floor(x + r);
    const minTy = Math.floor(y - r);
    const maxTy = Math.floor(y + r);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (this.isSolidTile(tx, ty)) {
          const cx = Math.max(tx, Math.min(x, tx + 1));
          const cy = Math.max(ty, Math.min(y, ty + 1));
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
    }
    return false;
  }

  private findMantleCrateAhead(): { tx: number; ty: number } | null {
    const tx = Math.floor(this.px + Math.cos(this.pAngle) * 0.9);
    const ty = Math.floor(this.py + Math.sin(this.pAngle) * 0.9);
    if (this.getTileKind(tx, ty) === 5) {
      const beyondTx = Math.floor(tx + 0.5 + Math.cos(this.pAngle) * 1.15);
      const beyondTy = Math.floor(ty + 0.5 + Math.sin(this.pAngle) * 1.15);
      if (!this.isSolidTile(beyondTx, beyondTy)) {
        return { tx: beyondTx, ty: beyondTy };
      }
    }
    return null;
  }

  private triggerDashOrMantle(): void {
    const mantle = this.findMantleCrateAhead();
    if (mantle && this.keys.has('KeyW')) {
      // Smooth vault/mantle over waist-high crate!
      this.px = mantle.tx + 0.5;
      this.py = mantle.ty + 0.5;
      this.mantleElev = 0.42;
      this.fovPunch = 0.35;
      audio.playMantle();
      this.spawnParticles(this.px, this.py, 0.1, '#B48A5A', 6, 2.0);
      return;
    }

    if (this.dashCooldown > 0 || this.dashTimer > 0) return;
    let fx = 0;
    let sx = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fx += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fx -= 1;
    if (this.keys.has('KeyD')) sx += 1;
    if (this.keys.has('KeyA')) sx -= 1;
    if (fx === 0 && sx === 0) fx = 1;

    const len = Math.hypot(fx, sx);
    const cos = Math.cos(this.pAngle);
    const sin = Math.sin(this.pAngle);
    this.dashDirX = (cos * fx - sin * sx) / len;
    this.dashDirY = (sin * fx + cos * sx) / len;
    this.dashTimer = ENGINE_TUNING.dashDurationSec;
    this.dashCooldown = ENGINE_TUNING.dashCooldownSec * this.upgrades.dashCooldownMult;
    audio.playDash();
  }

  private updateWeapons(dt: number): void {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    for (const wid of WEAPON_ORDER) {
      this.weaponStates[wid].altCooldown = Math.max(0, this.weaponStates[wid].altCooldown - dt);
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const def = WEAPONS[this.activeWeaponId];
        const st = this.weaponStates[this.activeWeaponId];
        const needed = def.magSize - st.mag;
        const take = Math.min(needed, st.reserve);
        st.mag += take;
        st.reserve -= take;
        this.reloadTimer = 0;
        this.reloadDuration = 0;
        audio.playReload('end');
      }
      return;
    }

    if (this.burstRemaining > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstRemaining--;
        this.burstTimer = WEAPONS[this.activeWeaponId].burstIntervalSec;
        this.spawnPlayerShot(false);
      }
    }

    if (this.mouseDownLeft && this.fireCooldown <= 0 && this.burstRemaining <= 0) {
      this.tryFirePrimary();
    }
  }

  private startReload(): void {
    if (this.reloadTimer > 0) return;
    const def = WEAPONS[this.activeWeaponId];
    const st = this.weaponStates[this.activeWeaponId];
    if (st.mag >= def.magSize || st.reserve <= 0) return;
    this.reloadDuration = def.reloadSec / this.upgrades.reloadSpeedMult;
    this.reloadTimer = this.reloadDuration;
    this.burstRemaining = 0;
    audio.playReload('start');
  }

  private tryFirePrimary(): void {
    if (this.phase !== 'PLAYING' || this.reloadTimer > 0 || this.fireCooldown > 0) return;
    const def = WEAPONS[this.activeWeaponId];
    const st = this.weaponStates[this.activeWeaponId];
    if (st.mag <= 0) {
      this.startReload();
      return;
    }
    this.fireCooldown = def.fireRateSec;
    if (def.burstCount > 1) {
      this.burstRemaining = def.burstCount - 1;
      this.burstTimer = def.burstIntervalSec;
    }
    this.spawnPlayerShot(false);
  }

  private tryFireAlt(): void {
    if (this.phase !== 'PLAYING' || this.reloadTimer > 0) return;
    const def = WEAPONS[this.activeWeaponId];
    const st = this.weaponStates[this.activeWeaponId];
    if (st.altCooldown > 0) return;
    if (st.mag < def.altAmmoCost) {
      this.startReload();
      return;
    }
    st.mag -= def.altAmmoCost;
    st.altCooldown = def.altCooldownSec;
    this.fireCooldown = Math.max(this.fireCooldown, def.fireRateSec * 0.85);
    this.spawnPlayerShot(true);
  }

  private spawnPlayerShot(isAlt: boolean): void {
    const def = WEAPONS[this.activeWeaponId];
    const st = this.weaponStates[this.activeWeaponId];
    if (!isAlt) {
      st.mag = Math.max(0, st.mag - 1);
      if (st.mag === 0 && st.reserve > 0 && def.burstCount === 1) {
        setTimeout(() => {
          if (this.phase === 'PLAYING' && this.weaponStates[def.id].mag === 0) this.startReload();
        }, 120);
      }
    }

    audio.playWeaponFire(def.id, isAlt);
    this.recoil = Math.min(1.4, this.recoil + def.recoilKick * (isAlt ? 1.32 : 1));
    this.muzzleFlash = 1.0;
    this.portraitPulse = 0.9;
    this.screenShake = Math.max(this.screenShake, def.shakeAmount * (isAlt ? 1.45 : 1));

    // Eject spinning brass shell casing!
    this.casings.push({
      x: 0.63 + (Math.random() - 0.5) * 0.03,
      y: 0.72,
      vx: 0.35 + Math.random() * 0.25,
      vy: -0.55 - Math.random() * 0.3,
      rot: Math.random() * Math.PI,
      vRot: 12 + Math.random() * 10,
      life: 0.75,
      color: def.id === 'carbine' ? '#DC2626' : '#EAB308',
    });
    if (this.qualityMode === 'ULTRA' && Math.random() < 0.65) {
      setTimeout(() => audio.playShellCasing(), 320 + Math.random() * 140);
    }

    const pellets = isAlt && def.id === 'carbine' ? 1 : def.pellets;
    const spreadBase = def.spreadRad * (1 - this.adsZoom * 0.52) * (1 - this.crouchLerp * 0.25);
    const spread = isAlt ? spreadBase * 0.3 : spreadBase;
    const baseDmg =
      def.damage * this.upgrades.damageMult * (isAlt ? (def.id === 'carbine' ? 5.2 : 1.75) : 1);
    const speed = def.projectileSpeed * (isAlt ? 1.2 : 1);

    const isEmp = isAlt && def.id === 'railpistol';
    const empSplash = isEmp ? 3.5 * this.upgrades.empRadiusMult : def.splashRadius;

    for (let i = 0; i < pellets; i++) {
      const ang = this.pAngle + (Math.random() - 0.5) * 2 * spread;
      const sx = this.px + Math.cos(this.pAngle) * 0.35;
      const sy = this.py + Math.sin(this.pAngle) * 0.35;
      this.projectiles.push({
        id: this.nextId++,
        owner: 'player',
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        damage: baseDmg,
        weakPointMult: def.weakPointMult,
        radius: isAlt && def.id === 'carbine' ? 0.16 : def.id === 'launcher' ? 0.19 : 0.11,
        life: def.range / speed,
        color: isEmp
          ? '#67E8F9'
          : st.element === 'INCENDIARY'
            ? '#F97316'
            : st.element === 'CRYO'
              ? '#38BDF8'
              : st.element === 'VOLT'
                ? '#FDE047'
                : def.color,
        splashRadius: empSplash,
        piercing: def.piercing || (isAlt && def.id === 'rifle'),
        hitIds: new Set(),
        element: st.element,
        isCluster: isAlt && def.id === 'launcher',
        isEmp,
        isHighAim: this.adsZoom > 0.35 || this.crouchLerp > 0.3,
        heightOffset: this.eyeElevation,
      });
    }
  }

  private tryInteract(): void {
    // 1. Revive downed squadmate with E!
    for (const b of this.bots) {
      if (b.downedTimer > 0 && Math.hypot(b.x - this.px, b.y - this.py) < 2.3) {
        b.downedTimer = 0;
        b.hp = b.maxHp * 0.85;
        this.addCallout(b.name, 'Stabilized — back on your wing!', 'squad');
        audio.playRelicChime(false);
        return;
      }
    }
    // 2. Claim nearby pickup / relic / cache
    for (const p of this.pickups) {
      if (!p.collected && Math.hypot(p.x - this.px, p.y - this.py) < 2.15) {
        this.collectPickup(p);
        return;
      }
    }
  }

  private findEnemyUnderCrosshair(): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestAngle = 0.24;
    for (const e of this.enemies) {
      const dx = e.x - this.px;
      const dy = e.y - this.py;
      const dist = Math.hypot(dx, dy);
      if (dist > 18) continue;
      const diff = Math.abs(this.normalizeAngle(Math.atan2(dy, dx) - this.pAngle));
      if (diff < bestAngle && this.hasLineOfSight(this.px, this.py, e.x, e.y)) {
        bestAngle = diff;
        best = e;
      }
    }
    return best;
  }

  private updateTracersAndCasings(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
    }
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 2.6 * dt;
      c.rot += c.vRot * dt;
      if (c.life <= 0 || c.y > 1.08) this.casings.splice(i, 1);
    }
  }

  private updateDustMotes(dt: number): void {
    for (const m of this.dustMotes) {
      m.x += m.speed * dt;
      m.y += Math.sin(this.globalTime * 0.6 + m.phase) * 0.008 * dt;
      if (m.x > 1.05) {
        m.x = -0.05;
        m.y = Math.random();
      }
    }
  }

  private updateBots(dt: number): void {
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
      b.muzzleFlash = Math.max(0, b.muzzleFlash - dt * 10);
      b.assistCooldown = Math.max(0, b.assistCooldown - dt);
      b.calloutCooldown = Math.max(0, b.calloutCooldown - dt);
      b.fireCooldown = Math.max(0, b.fireCooldown - dt);

      if (b.downedTimer > 0) {
        b.roleState = 'DOWNED';
        b.downedTimer -= dt * this.upgrades.botReviveSpeedMult;
        if (b.downedTimer <= 0) {
          b.hp = b.maxHp * 0.72;
          b.roleState = 'FOLLOW';
          this.addCallout(b.name, 'Armor stabilized — rejoining!', 'squad');
        }
        continue;
      }

      if (b.reloadTimer > 0) {
        b.roleState = 'RELOAD';
        b.reloadTimer -= dt;
        if (b.reloadTimer <= 0) {
          b.mag = b.maxMag;
          b.roleState = this.stance === 'HOLD' ? 'HOLD' : 'FOLLOW';
        }
      }

      // Formation anchors based on stance
      let tx = this.px;
      let ty = this.py;
      if (this.stance === 'HOLD') {
        tx = b.holdX;
        ty = b.holdY;
        b.roleState = b.reloadTimer > 0 ? 'RELOAD' : 'HOLD';
      } else if (this.stance === 'REGROUP') {
        const a = this.pAngle + Math.PI + (i === 0 ? -0.8 : 0.8);
        tx = this.px + Math.cos(a) * 1.25;
        ty = this.py + Math.sin(a) * 1.25;
        b.roleState = b.reloadTimer > 0 ? 'RELOAD' : 'REGROUP';
      } else if (this.stance === 'FOCUS') {
        // Flanking spread wings for crossfire!
        const side = i === 0 ? -1 : 1;
        const a = this.pAngle + side * 1.25;
        tx = this.px + Math.cos(a) * 2.3;
        ty = this.py + Math.sin(a) * 2.3;
        b.roleState = b.reloadTimer > 0 ? 'RELOAD' : 'FLANK';
      } else {
        // Iconic tactical flanking wingmen keeping central sightline clean
        const side = i === 0 ? -1 : 1;
        const a = this.pAngle + side * (i === 0 ? 1.48 : 1.72);
        tx = this.px + Math.cos(a) * 2.15;
        ty = this.py + Math.sin(a) * 2.15;
        b.roleState = b.reloadTimer > 0 ? 'RELOAD' : 'FOLLOW';
      }

      // Sightline avoidance: step out of player's direct aiming corridor
      const dxp = b.x - this.px;
      const dyp = b.y - this.py;
      const dp = Math.hypot(dxp, dyp);
      const relAng = this.normalizeAngle(Math.atan2(dyp, dxp) - this.pAngle);
      if (dp < 4.5 && Math.abs(relAng) < 0.34) {
        const side = relAng >= 0 ? 1 : -1;
        tx += Math.cos(this.pAngle + side * Math.PI * 0.5) * 1.7;
        ty += Math.sin(this.pAngle + side * Math.PI * 0.5) * 1.7;
      }

      const dtx = tx - b.x;
      const dty = ty - b.y;
      const dist = Math.hypot(dtx, dty);
      if (dist > 0.65) {
        const spd = Math.min(4.4, 2.6 + dist * 0.55);
        const nx = b.x + (dtx / dist) * spd * dt;
        const ny = b.y + (dty / dist) * spd * dt;
        if (!this.collidesCircle(nx, b.y, 0.26)) b.x = nx;
        if (!this.collidesCircle(b.x, ny, 0.26)) b.y = ny;
        b.animPhase += dt * 1.4;
      }

      if (dp > 14) {
        const spot = this.clampOpen(
          this.px - Math.cos(this.pAngle) * 1.5,
          this.py - Math.sin(this.pAngle) * 1.5,
        );
        b.x = spot.x;
        b.y = spot.y;
      }

      // Target acquisition with raycasted LOS
      let target: EnemyEntity | null = null;
      if (this.stance === 'FOCUS' && this.focusedEnemyId !== null) {
        target = this.enemies.find((e) => e.id === this.focusedEnemyId) || null;
      }
      if (!target || !this.hasLineOfSight(b.x, b.y, target.x, target.y)) {
        let bestDist = 12.5;
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestDist && this.hasLineOfSight(b.x, b.y, e.x, e.y)) {
            bestDist = d;
            target = e;
          }
        }
      }

      if (target && b.reloadTimer <= 0 && b.fireCooldown <= 0) {
        if (b.mag <= 0) {
          b.reloadTimer = 1.4 / this.upgrades.botSynergyMult;
          if (b.calloutCooldown <= 0) {
            b.calloutCooldown = 12;
            this.addCallout(b.name, 'Reloading — cover me!', 'squad');
          }
        } else {
          b.mag--;
          const ang = Math.atan2(target.y - b.y, target.x - b.x);
          b.angle = ang;
          b.fireCooldown = (b.isAndroid ? 0.56 : 0.68) / diff.botAssistScaling;
          b.muzzleFlash = 1.0;
          const dmg =
            (11.5 + this.regionIndex * 3) * this.upgrades.botSynergyMult * diff.botAssistScaling;
          this.projectiles.push({
            id: this.nextId++,
            owner: 'bot',
            x: b.x + Math.cos(ang) * 0.35,
            y: b.y + Math.sin(ang) * 0.35,
            prevX: b.x,
            prevY: b.y,
            vx: Math.cos(ang) * 20,
            vy: Math.sin(ang) * 20,
            damage: dmg,
            weakPointMult: 1.1,
            radius: 0.1,
            life: 1.0,
            color: b.accentColor,
            splashRadius: 0,
            piercing: false,
            hitIds: new Set(),
            element: 'NONE',
            heightOffset: this.getElevationAt(b.x, b.y),
          });
          this.tracers.push({
            x1: b.x,
            y1: b.y,
            x2: target.x,
            y2: target.y,
            z1: 0.45,
            z2: 0.45,
            color: b.accentColor,
            life: 0.08,
            maxLife: 0.08,
          });
        }
      }

      // Autonomous shield/ammo assist callouts
      if (
        b.assistCooldown <= 0 &&
        (this.hp < this.maxHp * 0.55 || this.weaponStates[this.activeWeaponId].reserve < 12)
      ) {
        b.assistCooldown = 17 / this.upgrades.botSynergyMult;
        if (this.hp < this.maxHp * 0.55) {
          this.hp = Math.min(this.maxHp, this.hp + 22 * this.upgrades.botSynergyMult);
          this.addCallout(b.name, 'Med-patch applied (+HP).', 'squad');
        } else {
          const st = this.weaponStates[this.activeWeaponId];
          const def = WEAPONS[this.activeWeaponId];
          st.reserve = Math.min(
            Math.round(def.reserveMax * this.upgrades.ammoCapMult),
            st.reserve + def.magSize * 2,
          );
          this.addCallout(b.name, 'Spare ammo tossed your way!', 'squad');
        }
        audio.playPickup();
      }
    }
  }

  private updateEnemies(dt: number): void {
    const region = REGIONS[this.regionIndex];
    const diff = DIFFICULTY_CONFIG[this.difficulty];

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const spec = ENEMY_SPECS[e.species];

      e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      e.armorBreakFlash = Math.max(0, e.armorBreakFlash - dt * 4);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.stateTimer -= dt;

      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= 12 * this.upgrades.elementalBonus * dt;
        if (Math.random() < dt * 8) this.spawnParticles(e.x, e.y, 0.35, '#F97316', 1, 1.4);
      }
      let slowMult = 1;
      if (e.cryoTimer > 0) {
        e.cryoTimer -= dt;
        slowMult = 0.55;
      }
      if (e.voltTimer > 0) e.voltTimer -= dt;
      if (e.hp <= 0) {
        this.killEnemy(e, i);
        continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.state = 'STUNNED';
        continue;
      }

      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const dist = Math.hypot(dx, dy);
      const canSee = dist < 17.5 && this.hasLineOfSight(e.x, e.y, this.px, this.py);

      if (spec.stealth) {
        const targetAlpha = e.state === 'TELEGRAPH' || dist < 4.5 || e.hitFlash > 0 ? 0.95 : 0.28;
        e.stealthAlpha += (targetAlpha - e.stealthAlpha) * dt * 6;
      }

      if (canSee && !e.seenPlayer) {
        e.seenPlayer = true;
        e.state = 'ADVANCE';
        if (!e.calloutDone) {
          e.calloutDone = true;
          if (spec.isBoss) {
            this.addCallout('WARNING', 'Astral Archon awakened! Use cover.', 'warn');
            audio.playEnemyTelegraph(e.species);
          }
        }
      }

      const spd = spec.speed * region.baseSpeedMult * diff.enemySpeedMultiplier * slowMult;
      const angToPlayer = Math.atan2(dy, dx);

      if (spec.isBoss) {
        const pct = e.hp / e.maxHp;
        const desiredPhase = pct < 0.35 ? 3 : pct < 0.68 ? 2 : 1;
        if (desiredPhase > e.bossPhase) {
          e.bossPhase = desiredPhase;
          this.addCallout('ARCHON', `Phase ${e.bossPhase} active — constructs inbound!`, 'warn');
          audio.playEnemyTelegraph('archon');
          this.screenShake = Math.max(this.screenShake, 0.72);
          const spot = this.clampOpen(e.x + (Math.random() - 0.5) * 4, e.y + 2);
          this.enemies.push(this.createEnemy('construct', spot.x, spot.y, false));
          this.totalEnemiesSpawned++;
        }
      }

      if (e.state === 'TELEGRAPH') {
        e.angle = angToPlayer;
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          this.executeEnemyAttack(e, angToPlayer);
          e.state = 'ADVANCE';
          e.attackCooldown =
            spec.attackCooldown * diff.reactionDelayMultiplier * (e.bossPhase === 3 ? 0.7 : 1);
        }
        continue;
      }

      if (!e.seenPlayer) {
        const pxT = e.patrolOriginX + Math.sin(this.globalTime * 0.6 + e.id) * 1.1;
        const pyT = e.patrolOriginY + Math.cos(this.globalTime * 0.6 + e.id) * 1.1;
        const pdx = pxT - e.x;
        const pdy = pyT - e.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd > 0.1) {
          const nx = e.x + (pdx / pd) * spd * 0.35 * dt;
          const ny = e.y + (pdy / pd) * spd * 0.35 * dt;
          if (!this.collidesCircle(nx, e.y, e.radius)) e.x = nx;
          if (!this.collidesCircle(e.x, ny, e.radius)) e.y = ny;
          e.animPhase += dt * 0.6;
        }
        continue;
      }

      e.angle = angToPlayer;
      let moveX = 0;
      let moveY = 0;
      const flankChance = Math.min(0.85, (region.baseFlankChance + diff.flankProbability) * 0.5);

      if (e.stateTimer <= 0) {
        e.stateTimer = 1.4 + Math.random() * 1.4;
        if (Math.random() < flankChance) {
          e.state = 'FLANK';
          e.flankDir = Math.random() < 0.5 ? -1 : 1;
        } else {
          e.state = 'ADVANCE';
        }
      }

      if (spec.isMelee) {
        moveX = Math.cos(angToPlayer);
        moveY = Math.sin(angToPlayer);
        if (e.state === 'FLANK' && dist > 2.8) {
          moveX += Math.cos(angToPlayer + e.flankDir * 1.1) * 0.55;
          moveY += Math.sin(angToPlayer + e.flankDir * 1.1) * 0.55;
        }
      } else {
        if (dist > spec.preferredRange + 1.5) {
          moveX = Math.cos(angToPlayer);
          moveY = Math.sin(angToPlayer);
        } else if (dist < spec.preferredRange - 1.5) {
          moveX = -Math.cos(angToPlayer) * 0.7;
          moveY = -Math.sin(angToPlayer) * 0.7;
        }
        if (e.state === 'FLANK' || Math.abs(dist - spec.preferredRange) <= 1.6) {
          moveX += Math.cos(angToPlayer + e.flankDir * Math.PI * 0.5) * 0.85;
          moveY += Math.sin(angToPlayer + e.flankDir * Math.PI * 0.5) * 0.85;
        }
      }

      const mLen = Math.hypot(moveX, moveY);
      if (mLen > 0.01) {
        moveX /= mLen;
        moveY /= mLen;
        const nx = e.x + moveX * spd * dt;
        const ny = e.y + moveY * spd * dt;
        if (!this.collidesCircle(nx, e.y, e.radius)) e.x = nx;
        if (!this.collidesCircle(e.x, ny, e.radius)) e.y = ny;
        e.animPhase += dt * (spd / 2.2);
      }

      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        const sdx = e.x - o.x;
        const sdy = e.y - o.y;
        const sd = Math.hypot(sdx, sdy);
        const minD = e.radius + o.radius;
        if (sd > 0.01 && sd < minD) {
          const push = (minD - sd) * 0.5;
          const pxPush = (sdx / sd) * push;
          const pyPush = (sdy / sd) * push;
          if (!this.collidesCircle(e.x + pxPush, e.y + pyPush, e.radius)) {
            e.x += pxPush;
            e.y += pyPush;
          }
        }
      }

      if (canSee && dist <= spec.attackRange && e.attackCooldown <= 0) {
        e.state = 'TELEGRAPH';
        e.telegraphMax = spec.telegraphSec * Math.max(0.75, diff.reactionDelayMultiplier);
        e.telegraphTimer = e.telegraphMax;
        audio.playEnemyTelegraph(e.species);
      }
    }
  }

  private executeEnemyAttack(e: EnemyEntity, angToPlayer: number): void {
    const spec = ENEMY_SPECS[e.species];
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    const dmg = spec.damage * diff.enemyDamageMultiplier;

    if (spec.isMelee) {
      const dist = Math.hypot(this.px - e.x, this.py - e.y);
      if (dist <= spec.attackRange + 0.65) {
        this.damagePlayer(dmg, e.x, e.y);
      }
      return;
    }

    const shots = spec.isBoss
      ? e.bossPhase === 3
        ? 5
        : e.bossPhase === 2
          ? 3
          : 2
      : spec.species === 'gunner'
        ? 2
        : 1;

    for (let s = 0; s < shots; s++) {
      const fan = shots > 1 ? (s / (shots - 1) - 0.5) * (spec.isBoss ? 0.55 : 0.16) : 0;
      const spread = (Math.random() - 0.5) * 2 * diff.accuracySpreadRad;
      const a = angToPlayer + fan + spread;
      const sx = e.x + Math.cos(a) * 0.4;
      const sy = e.y + Math.sin(a) * 0.4;
      this.projectiles.push({
        id: this.nextId++,
        owner: 'enemy',
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: Math.cos(a) * spec.projectileSpeed,
        vy: Math.sin(a) * spec.projectileSpeed,
        damage: dmg,
        weakPointMult: 1,
        radius: spec.isBoss ? 0.18 : 0.13,
        life: 2.2,
        color: spec.projectileColor,
        splashRadius: spec.isBoss ? 1.0 : 0,
        piercing: false,
        hitIds: new Set(),
        element: 'NONE',
        isAcid: spec.leavesAcid,
        heightOffset: this.getElevationAt(e.x, e.y),
      });
    }
  }

  private damagePlayer(amount: number, fromX: number, fromY: number): void {
    if (this.phase !== 'PLAYING') return;
    const dmg = this.dashTimer > 0 ? amount * 0.35 : amount; // Dash i-frame reduction!
    this.shieldRegenTimer = ENGINE_TUNING.shieldRegenDelaySec * this.upgrades.shieldDelayMult;
    this.damageFlash = Math.min(1, this.damageFlash + 0.65);
    this.portraitPulse = 1.0;
    this.screenShake = Math.max(this.screenShake, 0.38);
    this.damageAngleRad = Math.atan2(fromY - this.py, fromX - this.px) - this.pAngle;
    // Tactile flinch tilt away from incoming impact!
    this.flinchTilt = (Math.sin(this.damageAngleRad) >= 0 ? -1 : 1) * 0.055;
    audio.playPlayerHurt();

    let rem = dmg;
    if (this.shield > 0) {
      const absorb = Math.min(this.shield, rem);
      this.shield -= absorb;
      rem -= absorb;
      if (this.shield <= 0 && rem >= 0) audio.playArmorBreak();
    }
    this.hp = Math.max(0, this.hp - rem);

    if (
      this.hp > 0 &&
      this.hp < this.maxHp * 0.25 &&
      this.reviveCooldown <= 0 &&
      this.bots.some((b) => b.downedTimer <= 0)
    ) {
      this.reviveCooldown = 28;
      this.shield = Math.min(this.maxShield, this.shield + this.maxShield * 0.65);
      this.addCallout('KORA', 'Emergency barrier deployed — duck behind cover!', 'squad');
      audio.playPickup();
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      p.prevX = p.x;
      p.prevY = p.y;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const tx = Math.floor(nx);
      const ty = Math.floor(ny);

      if (this.isSolidTile(tx, ty)) {
        const idx = ty * this.map.width + tx;
        const tk = this.map.tiles[idx];
        // Surface-specific ricochet sparks & suppression dust clouds!
        if (tk === 5 && (p.owner === 'player' || p.owner === 'bot')) {
          this.map.coverHp[idx] -= p.damage * (this.activeWeaponId === 'carbine' ? 1.55 : 1);
          this.spawnParticles(nx, ny, 0.3, '#C28A52', 7, 3.6);
          this.spawnSmoke(nx, ny, 0.3, 2);
          audio.playRicochet('stone');
          if (this.map.coverHp[idx] <= 0) {
            this.map.tiles[idx] = 0;
            this.spawnParticles(tx + 0.5, ty + 0.5, 0.42, '#D97706', 22, 5.2);
            this.spawnSmoke(tx + 0.5, ty + 0.5, 0.4, 5);
            audio.playCoverBreak();
          }
        } else {
          const isMetal = tk === 4 || tk === 6 || this.regionIndex === 3;
          this.spawnParticles(nx, ny, 0.35, isMetal ? '#FDE047' : '#D6C0A0', 5, isMetal ? 4.2 : 2.6);
          this.spawnSmoke(nx, ny, 0.32, 1);
          if (p.owner === 'player') audio.playRicochet(isMetal ? 'metal' : 'stone');
        }
        if (p.splashRadius > 0) this.triggerSplash(nx, ny, p);
        if (p.isAcid) this.spawnAcidPool(nx, ny);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.x = nx;
      p.y = ny;

      if (p.owner === 'player' || p.owner === 'bot') {
        let hit = false;
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (p.hitIds.has(e.id)) continue;
          const dist = Math.hypot(p.x - e.x, p.y - e.y);
          if (dist <= e.radius + p.radius) {
            p.hitIds.add(e.id);
            hit = true;
            this.hitEnemy(e, ei, p);
            if (p.splashRadius > 0) {
              this.triggerSplash(p.x, p.y, p);
              break;
            }
            if (!p.piercing) break;
          }
        }
        if (hit && !p.piercing) {
          this.projectiles.splice(i, 1);
        }
      } else {
        if (Math.hypot(p.x - this.px, p.y - this.py) <= ENGINE_TUNING.playerRadius + p.radius) {
          this.damagePlayer(p.damage, p.x - p.vx * 0.1, p.y - p.vy * 0.1);
          if (p.isAcid) this.spawnAcidPool(p.x, p.y);
          this.projectiles.splice(i, 1);
          continue;
        }
        for (const b of this.bots) {
          if (b.downedTimer <= 0 && Math.hypot(p.x - b.x, p.y - b.y) <= 0.34 + p.radius) {
            b.hp -= p.damage * 0.52;
            b.hitFlash = 1;
            if (b.hp <= 0) {
              b.hp = 0;
              b.downedTimer = 11;
              b.roleState = 'DOWNED';
              this.addCallout(b.name, 'Downed! Press [E] nearby to stabilize!', 'warn');
            }
            this.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private hitEnemy(e: EnemyEntity, index: number, p: ProjectileEntity): void {
    const spec = ENEMY_SPECS[e.species];
    let dmg = p.damage;
    let isCrit = false;
    let hitArmor = false;

    // Localized weak-point multiplier when centered / ADS
    if (p.owner === 'player' && (p.isHighAim || Math.random() < 0.28)) {
      dmg *= p.weakPointMult;
      isCrit = true;
    }

    if (spec.hasFrontShield && e.shield > 0) {
      hitArmor = true;
      if (p.isEmp || p.element === 'VOLT') {
        dmg *= 1.85;
        isCrit = true;
      } else {
        const hitAng = Math.atan2(p.y - e.y, p.x - e.x);
        const frontDiff = Math.abs(this.normalizeAngle(hitAng - e.angle));
        if (frontDiff < 1.05) {
          dmg *= 0.62;
          isCrit = false;
        } else {
          dmg *= 1.35;
          isCrit = true;
        }
      }
    }

    if (p.element === 'INCENDIARY') e.burnTimer = Math.max(e.burnTimer, 3.2);
    if (p.element === 'CRYO') e.cryoTimer = Math.max(e.cryoTimer, 3.2);
    if (p.element === 'VOLT' || p.isEmp) {
      e.voltTimer = 2.0;
      e.stunTimer = Math.max(e.stunTimer, p.isEmp ? 2.6 : 0.35);
    }

    e.hitFlash = 1.0;
    e.seenPlayer = true;
    const hitCol =
      e.shield > 0
        ? '#38BDF8'
        : spec.surfaceHit === 'metal'
          ? '#FDE047'
          : spec.surfaceHit === 'chitin'
            ? '#A3E635'
            : '#EF4444';
    this.spawnParticles(p.x, p.y, 0.36, hitCol, 7, 3.8);

    const hadShield = e.shield > 0;
    let rem = dmg;
    if (e.shield > 0) {
      hitArmor = true;
      const sAbs = Math.min(e.shield, rem);
      e.shield -= sAbs;
      rem -= sAbs;
    }
    if (hadShield && e.shield <= 0) {
      e.armorBreakFlash = 1;
      audio.playArmorBreak();
      this.spawnParticles(e.x, e.y, 0.45, '#38BDF8', 14, 5.2);
    }
    e.hp -= rem;

    if (p.owner === 'player') {
      this.tracers.push({
        x1: this.px + Math.cos(this.pAngle) * 0.4,
        y1: this.py + Math.sin(this.pAngle) * 0.4,
        x2: e.x,
        y2: e.y,
        z1: 0.4,
        z2: 0.45,
        color: p.color,
        life: 0.08,
        maxLife: 0.08,
        jagged: p.element === 'VOLT' || p.isEmp,
      });
    }

    if (e.hp <= 0) {
      this.killEnemy(e, index);
      if (p.owner === 'player') {
        this.hitMarker = { kind: 'kill', seq: ++this.hitMarkerSeq };
        audio.playHitMarker('kill');
        if (spec.isBoss || isCrit || p.isEmp) {
          this.hitstopTimer = ENGINE_TUNING.hitstopHeavyKillSec;
        }
      }
    } else if (p.owner === 'player') {
      const kind = isCrit ? 'crit' : hitArmor ? 'armor' : 'hit';
      this.hitMarker = { kind, seq: ++this.hitMarkerSeq };
      audio.playHitMarker(kind);
    }
  }

  private triggerSplash(x: number, y: number, p: ProjectileEntity): void {
    audio.playExplosion();
    this.screenShake = Math.max(this.screenShake, p.isEmp ? 0.58 : 0.76);
    this.spawnParticles(x, y, 0.35, p.isEmp ? '#38BDF8' : '#F97316', 24, 5.6);
    this.spawnSmoke(x, y, 0.4, 4);

    if (p.isCluster) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.random() * 0.4;
        this.projectiles.push({
          id: this.nextId++,
          owner: 'player',
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(a) * 8,
          vy: Math.sin(a) * 8,
          damage: p.damage * 0.5,
          weakPointMult: 1,
          radius: 0.14,
          life: 0.26,
          color: '#FBBF24',
          splashRadius: 1.6,
          piercing: false,
          hitIds: new Set(),
          element: p.element,
          heightOffset: 0.2,
        });
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= p.splashRadius) {
        const falloff = Math.max(0.38, 1 - d / p.splashRadius);
        if (p.isEmp) {
          e.shield = 0;
          e.armorBreakFlash = 1;
          e.stunTimer = Math.max(e.stunTimer, 2.7);
          // Reactive chain EMP lightning arc!
          this.tracers.push({
            x1: x,
            y1: y,
            x2: e.x,
            y2: e.y,
            z1: 0.45,
            z2: 0.45,
            color: '#67E8F9',
            life: 0.24,
            maxLife: 0.24,
            jagged: true,
          });
        }
        e.hp -= p.damage * falloff * (p.isEmp ? 0.92 : 0.85);
        e.hitFlash = 1;
        if (e.hp <= 0) this.killEnemy(e, i);
      }
    }
  }

  private spawnAcidPool(x: number, y: number): void {
    this.tempHazards.push({
      x,
      y,
      radius: 1.05,
      kind: 'acid',
      dps: 8,
      temporary: true,
      life: 6.5,
    });
  }

  private killEnemy(e: EnemyEntity, index: number): void {
    const spec = ENEMY_SPECS[e.species];
    this.enemies.splice(index, 1);
    this.kills++;
    this.score += spec.scoreValue;
    this.credits += Math.round(spec.scoreValue * 0.28);
    this.spawnParticles(e.x, e.y, 0.35, spec.rimColor, 18, 4.6);
    this.spawnSmoke(e.x, e.y, 0.35, 3);
    if (this.focusedEnemyId === e.id) this.focusedEnemyId = null;
    if (this.upgrades.siphonOnKill > 0) {
      this.shield = Math.min(this.maxShield, this.shield + this.upgrades.siphonOnKill);
    }
    if (Math.random() < 0.35 && !spec.isBoss) {
      this.pickups.push({
        id: this.nextId++,
        kind: Math.random() < 0.5 ? 'ammo' : 'medkit',
        x: e.x,
        y: e.y,
        collected: false,
        bobPhase: Math.random() * 6,
        label: 'Field Drop',
        value: 28,
      });
    }
  }

  private updateTempHazards(dt: number): void {
    for (let i = this.tempHazards.length - 1; i >= 0; i--) {
      const h = this.tempHazards[i];
      if (h.temporary && h.life !== undefined) {
        h.life -= dt;
        if (h.life <= 0) this.tempHazards.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.isSmoke) {
        pt.z += pt.vz * dt;
        pt.size += dt * 0.22;
      } else {
        pt.vz -= pt.gravity * dt;
        pt.z = Math.max(0, pt.z + pt.vz * dt);
      }
    }
  }

  private spawnParticles(x: number, y: number, z: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 1.5 + Math.random() * 2.5,
        color,
        size: 0.06 + Math.random() * 0.07,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        gravity: 9.5,
      });
    }
  }

  private spawnSmoke(x: number, y: number, z: number, count: number): void {
    if (this.qualityMode !== 'ULTRA') return;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.35,
        y: y + (Math.random() - 0.5) * 0.35,
        z,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        vz: 0.45 + Math.random() * 0.35,
        color: this.regionIndex === 0 ? '#D6B892' : '#78716C',
        size: 0.16,
        life: 0.65 + Math.random() * 0.4,
        maxLife: 1.05,
        gravity: 0,
        isSmoke: true,
      });
    }
  }

  private checkPickupsAndGate(dt: number): void {
    const magnetOn = this.enemies.length <= 2;
    for (const p of this.pickups) {
      if (p.collected) continue;
      const dx = this.px - p.x;
      const dy = this.py - p.y;
      const dist = Math.hypot(dx, dy);

      // Gentle loot magnet on clear for ammo & credits
      if (magnetOn && (p.kind === 'ammo' || p.kind === 'credits') && dist < ENGINE_TUNING.lootMagnetRadius * 2 && dist > 0.2) {
        p.x += (dx / dist) * 5.2 * dt;
        p.y += (dy / dist) * 5.2 * dt;
      }

      if (dist < (p.kind === 'relic' ? 1.2 : 0.98)) {
        this.collectPickup(p);
      }
    }

    if (this.gateOpen) {
      const gx = this.map.gateTileX + 0.5;
      const gy = this.map.gateTileY + 0.5;
      if (Math.hypot(this.px - gx, this.py - gy) < 1.38) {
        audio.playRelicChime(REGIONS[this.regionIndex].isFinalVault);
        if (this.regionIndex >= REGIONS.length - 1) {
          this.finishRun(true);
        } else {
          this.updateBestStatsProgress(this.regionIndex + 1);
          this.releasePointerLock();
          this.keys.clear();
          this.mouseDownLeft = false;
          this.offerUpgradeDraft();
        }
      }
    }
  }

  private collectPickup(p: PickupEntity): void {
    p.collected = true;
    const region = REGIONS[this.regionIndex];

    if (p.kind === 'relic') {
      this.carryingRelic = true;
      this.relicsClaimed++;
      this.score += region.isFinalVault ? 3500 : 1200;
      this.credits += region.isFinalVault ? 1000 : 420;
      audio.playRelicChime(region.isFinalVault);
      this.openVaultGate();
      this.spawnPursuerWave();
      this.addCallout(
        'OBJECTIVE',
        `${region.relicName} secured! Extraction Gate open — hunter wave inbound!`,
        'loot',
      );
    } else if (p.kind === 'cache') {
      this.cachesFound++;
      this.score += 360;
      this.credits += p.value || 320;
      this.hp = Math.min(this.maxHp, this.hp + 30);
      for (const wid of WEAPON_ORDER) {
        const def = WEAPONS[wid];
        const maxRes = Math.round(def.reserveMax * this.upgrades.ammoCapMult);
        this.weaponStates[wid].reserve = Math.min(maxRes, this.weaponStates[wid].reserve + def.magSize);
      }
      if (p.modReward) {
        this.applyElementalMod(p.modReward);
        this.addCallout('CACHE', `${p.label}: ${p.modReward} mod installed!`, 'loot');
      } else {
        this.addCallout('CACHE', `${p.label}: +${p.value || 320} credits & supplies!`, 'loot');
      }
      audio.playRelicChime(false);
    } else if (p.kind === 'lore') {
      this.cachesFound++;
      this.loreFound++;
      this.score += 420;
      this.credits += 190;
      this.addCallout('LORE', `${p.label} recovered (+420 score).`, 'loot');
      audio.playPickup();
    } else if (p.kind === 'medkit') {
      this.hp = Math.min(this.maxHp, this.hp + (p.value || 45));
      this.shield = Math.min(this.maxShield, this.shield + 20);
      audio.playPickup();
    } else if (p.kind === 'ammo') {
      for (const wid of WEAPON_ORDER) {
        const def = WEAPONS[wid];
        const maxRes = Math.round(def.reserveMax * this.upgrades.ammoCapMult);
        this.weaponStates[wid].reserve = Math.min(maxRes, this.weaponStates[wid].reserve + def.magSize * 2);
      }
      audio.playPickup();
    } else if (p.kind === 'credits') {
      this.credits += p.value || 140;
      this.score += p.value || 140;
      audio.playPickup();
    }
  }

  private applyElementalMod(mod: ElementMod): void {
    if (!this.upgrades.unlockedMods.includes(mod)) this.upgrades.unlockedMods.push(mod);
    this.weaponStates[this.activeWeaponId].element = mod;
    if (mod === 'VOLT') this.weaponStates.railpistol.element = 'VOLT';
    if (mod === 'INCENDIARY') this.weaponStates.carbine.element = 'INCENDIARY';
    if (mod === 'CRYO') this.weaponStates.rifle.element = 'CRYO';
  }

  private openVaultGate(): void {
    this.gateOpen = true;
    const idx = this.map.gateTileY * this.map.width + this.map.gateTileX;
    this.map.tiles[idx] = 0;
    audio.playGateOpen();
  }

  private spawnPursuerWave(): void {
    if (this.pursuerWaveTriggered) return;
    this.pursuerWaveTriggered = true;
    const region = REGIONS[this.regionIndex];
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    const count = Math.min(this.map.pursuerSpawns.length, 2 + diff.pursuerCountBonus);
    for (let i = 0; i < count; i++) {
      const sp = this.map.pursuerSpawns[i];
      const species = region.pursuerSpecies[i % region.pursuerSpecies.length];
      this.enemies.push(this.createEnemy(species, sp.x, sp.y, true));
      this.totalEnemiesSpawned++;
    }
  }

  private offerUpgradeDraft(): void {
    const shuffled = [...UPGRADE_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
    this.callbacks.onUpgradeChoices(shuffled);
    this.setPhase('UPGRADE');
  }

  private updateBestStatsProgress(clearedRegionCount: number): void {
    if (clearedRegionCount > this.stats.highestRegionCleared) {
      this.stats.highestRegionCleared = clearedRegionCount;
    }
    if (this.score > this.stats.bestScore) this.stats.bestScore = this.score;
    saveBestStats(this.stats);
    this.callbacks.onStatsChange({ ...this.stats });
  }

  private finishRun(victory: boolean): void {
    this.releasePointerLock();
    this.keys.clear();
    this.mouseDownLeft = false;
    audio.setMutedForPause(true);

    const isNewBestScore = this.score > this.stats.bestScore;
    const regionReached = this.regionIndex + 1;
    const cleared = victory ? REGIONS.length : this.regionIndex;
    const isNewHighestRegion = cleared > this.stats.highestRegionCleared;
    const isNewBestTime =
      victory &&
      (this.stats.fastestExtractionSec === null || this.runTimeSec < this.stats.fastestExtractionSec);

    this.stats.totalRuns++;
    this.stats.totalRelicsRecovered += this.relicsClaimed;
    this.stats.totalCreditsBanked += this.credits;
    if (isNewBestScore) this.stats.bestScore = this.score;
    if (isNewHighestRegion) this.stats.highestRegionCleared = cleared;
    if (isNewBestTime) this.stats.fastestExtractionSec = this.runTimeSec;
    saveBestStats(this.stats);
    this.callbacks.onStatsChange({ ...this.stats });

    this.callbacks.onRunEnd({
      victory,
      regionReached,
      score: this.score,
      credits: this.credits,
      kills: this.kills,
      loreFound: this.loreFound,
      relicsClaimed: this.relicsClaimed,
      totalTimeSec: this.runTimeSec,
      isNewBestScore,
      isNewBestTime,
      isNewHighestRegion,
    });
    this.setPhase(victory ? 'VICTORY' : 'DEFEAT');
  }

  private normalizeAngle(a: number): number {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // --- 2.5D PBR-STYLE RAYCASTED RENDERER ---

  private render(): void {
    const ctx = this.ctx;
    const bctx = this.bloomCtx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const bw = this.bloomCanvas.width;
    const bh = this.bloomCanvas.height;
    const bsx = bw / Math.max(1, w);
    const bsy = bh / Math.max(1, h);
    const isUltra = this.qualityMode === 'ULTRA';

    const region = REGIONS[this.regionIndex];
    const pal = region.palette;
    const texSet = getRegionTextures(this.regionIndex, pal);
    const isWaterFloor = this.regionIndex === 1;
    const isReflectiveObsidian = this.regionIndex === 4;
    const hasReflectiveFloor = isWaterFloor || isReflectiveObsidian;

    if (isUltra) {
      bctx.clearRect(0, 0, bw, bh);
    }

    const fov = ENGINE_TUNING.fovRad + this.fovPunch * 0.14 - this.adsZoom * ENGINE_TUNING.adsFovDelta;
    const shakeX = (Math.random() - 0.5) * this.screenShake * 18;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 14;
    const moveSpd = Math.hypot(this.pvx, this.pvy);
    const bobY = Math.sin(this.bobPhase) * (moveSpd > 0.6 ? 6.5 : 0.8);
    const bobX = Math.cos(this.bobPhase * 0.5) * (moveSpd > 0.6 ? 4.2 : 0);
    const horizonY = h * 0.5 + this.eyeElevation * h * 0.18 + bobY + shakeY;

    ctx.save();
    if (Math.abs(this.flinchTilt) > 0.002) {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(this.flinchTilt);
      ctx.translate(-w / 2, -h / 2);
    }

    // 1. Parallax Desert / Biome Skybox with Mie Forward-Scatter & Volumetric Sun Shafts
    const { sunX, sunY, sunFacingFactor } = drawParallaxSkybox(
      ctx,
      w,
      h,
      horizonY,
      this.pAngle,
      pal,
      this.regionIndex,
      this.globalTime,
      this.qualityMode,
    );
    const sunOffsetX = Math.max(-1.2, Math.min(1.2, ((sunX - w * 0.5) / Math.max(1, w)) * -1.4));

    if (isUltra && sunFacingFactor > 0.05) {
      const sg = bctx.createRadialGradient(
        sunX * bsx,
        sunY * bsy,
        1,
        sunX * bsx,
        sunY * bsy,
        Math.max(24, bw * 0.22),
      );
      sg.addColorStop(0, this.regionIndex === 4 ? 'rgba(245, 158, 11, 0.72)' : 'rgba(255, 246, 214, 0.85)');
      sg.addColorStop(0.35, 'rgba(255, 204, 128, 0.28)');
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bctx.fillStyle = sg;
      bctx.fillRect(0, 0, bw, bh);
    }

    // 2. Ground Plane with warm desert/biome depth gradient
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, pal.fogColor);
    floorGrad.addColorStop(0.28, pal.floorFar);
    floorGrad.addColorStop(0.68, pal.floorMid);
    floorGrad.addColorStop(1, pal.floorNear);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY + 2);

    // Animated Water Caustics (Sunken Aqueducts) & Subtle Obsidian Shimmer (Astral Vault)
    if (isUltra && hasReflectiveFloor) {
      const caustics = getWaterCausticsSheet();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizonY, w, h - horizonY + 2);
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      const floorH = Math.max(1, h - horizonY);
      const scrollA = (this.globalTime * (isWaterFloor ? 26 : 9) - this.pAngle * 140) % caustics.width;
      const scrollB = (-this.globalTime * (isWaterFloor ? 18 : 6) - this.pAngle * 95) % caustics.width;
      const tileW = Math.max(140, w * 0.26);

      ctx.globalAlpha = isWaterFloor ? 0.22 : 0.085;
      for (let x = -tileW * 2; x < w + tileW * 2; x += tileW) {
        const dx1 = x + scrollA * 1.4;
        ctx.drawImage(caustics, dx1, horizonY + floorH * 0.16, tileW, floorH * 0.9);
      }
      ctx.globalAlpha = isWaterFloor ? 0.15 : 0.055;
      for (let x = -tileW * 2; x < w + tileW * 2; x += tileW * 1.15) {
        const dx2 = x + scrollB * 1.8;
        ctx.drawImage(caustics, dx2, horizonY + floorH * 0.08, tileW * 1.15, floorH * 0.96);
      }
      ctx.restore();
    }

    // Tactile perspective terrain striations & pebbles
    ctx.strokeStyle =
      this.regionIndex === 1
        ? 'rgba(94, 234, 212, 0.14)'
        : this.regionIndex === 0
          ? 'rgba(62, 42, 22, 0.12)'
          : 'rgba(0, 0, 0, 0.11)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 16; i++) {
      const t = (i / 16) * (i / 16);
      const fy = horizonY + t * (h - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.lineTo(w, fy);
      ctx.stroke();
    }

    // 3. DDA Wall Raycasting (128x128 PBR materials + normal lighting + AO + planar reflections)
    const stepPx = isUltra ? ENGINE_TUNING.rayResolutionUltra : ENGINE_TUNING.rayResolutionBalanced;
    const cols = Math.ceil(w / stepPx);
    const dirX = Math.cos(this.pAngle);
    const dirY = Math.sin(this.pAngle);
    const planeLen = Math.tan(fov / 2);
    const planeX = -dirY * planeLen;
    const planeY = dirX * planeLen;
    const isSolidTile = (tx: number, ty: number): boolean => {
      if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return true;
      return this.map.tiles[ty * this.map.width + tx] !== 0;
    };

    ctx.imageSmoothingEnabled = isUltra;

    for (let col = 0; col < cols; col++) {
      const cameraX = (2 * col) / cols - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;

      let mapX = Math.floor(this.px);
      let mapY = Math.floor(this.py);
      const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

      let stepX = 0;
      let stepY = 0;
      let sideDistX = 0;
      let sideDistY = 0;

      if (rayDirX < 0) {
        stepX = -1;
        sideDistX = (this.px - mapX) * deltaDistX;
      } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - this.px) * deltaDistX;
      }
      if (rayDirY < 0) {
        stepY = -1;
        sideDistY = (this.py - mapY) * deltaDistY;
      } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - this.py) * deltaDistY;
      }

      let hit = 0;
      let side = 0;
      let tileKind = 1;
      let distSteps = 0;

      while (hit === 0 && distSteps < 36) {
        distSteps++;
        if (sideDistX < sideDistY) {
          sideDistX += deltaDistX;
          mapX += stepX;
          side = 0;
        } else {
          sideDistY += deltaDistY;
          mapY += stepY;
          side = 1;
        }
        if (mapX < 0 || mapY < 0 || mapX >= this.map.width || mapY >= this.map.height) {
          hit = 1;
          tileKind = 1;
          break;
        }
        const tk = this.map.tiles[mapY * this.map.width + mapX];
        if (tk !== 0) {
          hit = 1;
          tileKind = tk;
        }
      }

      const perpDist = Math.max(0.08, side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY);
      this.zBuffer[col] = perpDist;

      // Crates are waist-high (0.58) and tactical barriers are slightly lower (0.86)
      const heightFactor = tileKind === 5 ? 0.58 : tileKind === 3 ? 0.86 : 1.0;
      const lineH = (h / perpDist) * heightFactor;
      const elevOffset = (this.eyeElevation * h) / perpDist;
      const drawEnd = horizonY + h / (2 * perpDist) + elevOffset;
      const drawStart = drawEnd - lineH;

      let wallX = side === 0 ? this.py + perpDist * rayDirY : this.px + perpDist * rayDirX;
      wallX -= Math.floor(wallX);

      const mat = texSet.materials[tileKind] || texSet.materials[1];
      const tex = side === 0 ? mat.albedoSun : mat.albedoShade;
      const texX = Math.min(tex.width - 1, Math.max(0, Math.floor(wallX * tex.width)));
      const sx = col * stepPx + shakeX;
      const fogAlpha = Math.min(0.78, Math.pow(perpDist / ENGINE_TUNING.maxRenderDist, 1.3));

      // Planar floor reflection for reflective water (Aqueducts) & polished obsidian (Vault Core)
      if (isUltra && hasReflectiveFloor && drawEnd < h) {
        const reflH = Math.min(h - drawEnd, lineH * (isWaterFloor ? 0.58 : 0.48));
        if (reflH > 2) {
          const ripple = isWaterFloor
            ? Math.sin(drawEnd * 0.08 + this.globalTime * 4.2 + col * 0.12) * 3.2
            : 0;
          ctx.save();
          ctx.globalAlpha = (isWaterFloor ? 0.24 : 0.16) * (1 - fogAlpha * 0.85);
          ctx.translate(sx + ripple, drawEnd + reflH);
          ctx.scale(1, -1);
          ctx.drawImage(tex, texX, tex.height * 0.32, 1, tex.height * 0.68, 0, 0, stepPx, reflH);
          ctx.restore();
        }
      }

      // Main PBR column blit (normal-lit + baked crevice AO)
      ctx.drawImage(tex, texX, 0, 1, tex.height, sx, drawStart, stepPx, lineH);

      // Roughness-gated Fresnel grazing sheen on glossy/metallic/wet surfaces
      const colRough = mat.roughness[Math.min(tex.height - 1, 64) * tex.width + texX];
      if (isUltra && colRough < 0.48 && fogAlpha < 0.65) {
        const gloss = 1 - colRough / 0.48;
        const fresnel = Math.pow(Math.min(1, Math.abs(cameraX)), 1.6);
        const sheenAlpha = gloss * (0.04 + fresnel * 0.14 + sunFacingFactor * 0.05) * (1 - fogAlpha);
        if (sheenAlpha > 0.012) {
          ctx.fillStyle = this.regionIndex === 1 ? 'rgba(186, 230, 253, 1)' : 'rgba(255, 240, 200, 1)';
          ctx.globalAlpha = sheenAlpha;
          ctx.fillRect(sx, drawStart, stepPx, lineH);
          ctx.globalAlpha = 1;
        }
      }

      // Dynamic corner & ground-crevice ambient occlusion
      if (isUltra && fogAlpha < 0.7) {
        let edgeAo = 0;
        if (wallX < 0.15) {
          const adjX = side === 0 ? mapX - stepX : mapX - 1;
          const adjY = side === 0 ? mapY - 1 : mapY - stepY;
          if (isSolidTile(adjX, adjY)) {
            const t = 1 - wallX / 0.15;
            edgeAo = Math.max(edgeAo, t * t * 0.36);
          }
        } else if (wallX > 0.85) {
          const adjX = side === 0 ? mapX - stepX : mapX + 1;
          const adjY = side === 0 ? mapY + 1 : mapY - stepY;
          if (isSolidTile(adjX, adjY)) {
            const t = (wallX - 0.85) / 0.15;
            edgeAo = Math.max(edgeAo, t * t * 0.36);
          }
        }
        if (edgeAo > 0.02) {
          ctx.fillStyle = `rgba(10, 7, 5, ${edgeAo * (1 - fogAlpha * 0.65)})`;
          ctx.fillRect(sx, drawStart, stepPx, lineH);
        }
        // Soft ground contact AO strip where wall meets floor
        const baseAoH = Math.min(lineH * 0.16, 18);
        ctx.fillStyle = `rgba(8, 5, 4, ${0.28 * (1 - fogAlpha * 0.6)})`;
        ctx.fillRect(sx, drawEnd - baseAoH, stepPx, baseAoH);
      }

      // Atmospheric depth fog
      if (fogAlpha > 0.03) {
        ctx.fillStyle = pal.fogColor;
        ctx.globalAlpha = fogAlpha;
        ctx.fillRect(sx, drawStart, stepPx, lineH);
        ctx.globalAlpha = 1;
      }

      // Stamp wall emissive strips (glowing runes, vents, conduits) into offscreen bloom buffer
      if (isUltra && mat.emissive && fogAlpha < 0.72) {
        bctx.globalAlpha = 0.88 * (1 - fogAlpha * 0.8);
        bctx.drawImage(
          mat.emissive,
          texX,
          0,
          1,
          mat.emissive.height,
          sx * bsx,
          drawStart * bsy,
          Math.max(1, stepPx * bsx),
          Math.max(1, lineH * bsy),
        );
        bctx.globalAlpha = 1;
      }

      // Dynamic damage cracks on destructible crates
      if (tileKind === 5 && mapX >= 0 && mapY >= 0) {
        const chp = this.map.coverHp[mapY * this.map.width + mapX];
        if (chp < 65) {
          ctx.fillStyle = 'rgba(15,10,5,0.5)';
          ctx.fillRect(sx, drawStart + lineH * 0.24, stepPx, 4);
        }
      }
    }

    ctx.imageSmoothingEnabled = true;

    // 4. Floor Hazard Decals
    this.renderFloorHazards(ctx, w, h, horizonY, dirX, dirY, planeX, planeY, shakeX);

    // 5. Z-Sorted World Billboards
    const items: { dist: number; draw: () => void }[] = [];
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);

    const project = (wx: number, wy: number) => {
      const spX = wx - this.px;
      const spY = wy - this.py;
      const tx = invDet * (dirY * spX - dirX * spY);
      const ty = invDet * (-planeY * spX + planeX * spY);
      if (ty <= 0.12) return null;
      const screenX = (w / 2) * (1 + tx / ty) + shakeX;
      const spriteH = Math.abs(h / ty);
      const elev = this.getElevationAt(wx, wy);
      const groundY = horizonY + h / (2 * ty) + ((this.eyeElevation - elev) * h) / ty;
      return { screenX, spriteH, groundY, depth: ty };
    };

    const isOccluded = (screenX: number, depth: number): boolean => {
      const col = Math.floor((screenX - shakeX) / stepPx);
      if (col < 0 || col >= cols) return true;
      return depth > this.zBuffer[col] + 0.15;
    };

    // Distant battlefield smoke plumes
    if (isUltra) {
      for (const sm of this.smokePlumes) {
        const p = project(sm.wx, sm.wy);
        if (!p || p.depth > 22) continue;
        items.push({
          dist: p.depth + 0.4,
          draw: () => {
            ctx.save();
            for (let k = 0; k < 3; k++) {
              const rise = (this.globalTime * 0.25 + sm.phase + k * 0.33) % 1;
              const py = p.groundY - p.spriteH * (0.6 + rise * 1.4);
              const r = p.spriteH * (0.28 + rise * 0.45) * sm.scale;
              ctx.globalAlpha = (1 - rise) * 0.18;
              ctx.fillStyle = '#4A3F35';
              ctx.beginPath();
              ctx.arc(p.screenX + Math.sin(rise * 5 + k) * 18, py, r, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          },
        });
      }
    }

    for (const e of this.enemies) {
      const p = project(e.x, e.y);
      if (!p || p.screenX < -200 || p.screenX > w + 200 || isOccluded(p.screenX, p.depth)) continue;
      const fogAlpha = Math.min(0.75, Math.pow(p.depth / ENGINE_TUNING.maxRenderDist, 1.35));
      items.push({
        dist: p.depth,
        draw: () => {
          drawEnemySprite(
            ctx,
            e,
            p.screenX,
            p.groundY,
            p.spriteH,
            fogAlpha,
            pal.fogColor,
            this.globalTime,
            e.id === this.focusedEnemyId,
            sunOffsetX,
          );
          if (isUltra && (ENEMY_SPECS[e.species].isBoss || e.state === 'TELEGRAPH')) {
            const br = Math.max(4, p.spriteH * 0.32 * bsy);
            const g = bctx.createRadialGradient(
              p.screenX * bsx,
              (p.groundY - p.spriteH * 0.5) * bsy,
              1,
              p.screenX * bsx,
              (p.groundY - p.spriteH * 0.5) * bsy,
              br,
            );
            g.addColorStop(0, ENEMY_SPECS[e.species].isBoss ? 'rgba(253, 224, 71, 0.72)' : 'rgba(254, 240, 138, 0.65)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            bctx.fillStyle = g;
            bctx.beginPath();
            bctx.arc(p.screenX * bsx, (p.groundY - p.spriteH * 0.5) * bsy, br, 0, Math.PI * 2);
            bctx.fill();
          }
        },
      });
    }

    for (const b of this.bots) {
      const p = project(b.x, b.y);
      if (!p || p.screenX < -140 || p.screenX > w + 140 || isOccluded(p.screenX, p.depth)) continue;
      items.push({
        dist: p.depth,
        draw: () => drawBotSprite(ctx, b, p.screenX, p.groundY, p.spriteH, sunOffsetX),
      });
    }

    for (const pk of this.pickups) {
      if (pk.collected) continue;
      const p = project(pk.x, pk.y);
      if (!p || p.screenX < -140 || p.screenX > w + 140 || isOccluded(p.screenX, p.depth)) continue;
      items.push({
        dist: p.depth,
        draw: () => {
          drawPickupSprite(
            ctx,
            pk,
            p.screenX,
            p.groundY,
            p.spriteH,
            this.globalTime,
            region.isFinalVault,
            sunOffsetX,
          );
          if (isUltra && (pk.kind === 'relic' || pk.kind === 'cache' || pk.kind === 'lore')) {
            const cy = (p.groundY - p.spriteH * (pk.kind === 'relic' ? 0.4 : 0.25)) * bsy;
            const br = Math.max(5, p.spriteH * (pk.kind === 'relic' ? 0.52 : 0.26) * bsy);
            const g = bctx.createRadialGradient(p.screenX * bsx, cy, 1, p.screenX * bsx, cy, br);
            g.addColorStop(0, pk.kind === 'lore' ? 'rgba(56, 189, 248, 0.72)' : 'rgba(253, 224, 71, 0.85)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            bctx.fillStyle = g;
            bctx.beginPath();
            bctx.arc(p.screenX * bsx, cy, br, 0, Math.PI * 2);
            bctx.fill();
          }
        },
      });
    }

    for (const pr of this.projectiles) {
      const p = project(pr.x, pr.y);
      if (!p || p.screenX < -60 || p.screenX > w + 60 || isOccluded(p.screenX, p.depth)) continue;
      items.push({
        dist: p.depth,
        draw: () => {
          const r = Math.max(3, p.spriteH * (pr.radius * 0.56));
          const cy = p.groundY - p.spriteH * 0.44;
          ctx.save();
          ctx.fillStyle = pr.color;
          ctx.shadowColor = pr.color;
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(p.screenX, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(p.screenX, cy, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (isUltra) {
            bctx.fillStyle = pr.color;
            bctx.beginPath();
            bctx.arc(p.screenX * bsx, cy * bsy, Math.max(2.5, r * bsx * 2.1), 0, Math.PI * 2);
            bctx.fill();
          }
        },
      });
    }

    for (const pt of this.particles) {
      const p = project(pt.x, pt.y);
      if (!p || p.screenX < -40 || p.screenX > w + 40 || isOccluded(p.screenX, p.depth)) continue;
      items.push({
        dist: p.depth,
        draw: () => {
          const s = Math.max(2, p.spriteH * pt.size);
          const py = p.groundY - pt.z * p.spriteH * 0.85;
          ctx.save();
          ctx.globalAlpha = Math.max(0, (pt.life / pt.maxLife) * (pt.isSmoke ? 0.35 : 1));
          ctx.fillStyle = pt.color;
          if (pt.isSmoke) {
            ctx.beginPath();
            ctx.arc(p.screenX, py, s, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(p.screenX - s / 2, py - s / 2, s, s);
          }
          ctx.restore();
        },
      });
    }

    items.sort((a, b) => b.dist - a.dist);
    for (const it of items) it.draw();

    // 6. Ballistic Tracer Arcs & Chain EMP Lightning!
    for (const tr of this.tracers) {
      const p1 = project(tr.x1, tr.y1);
      const p2 = project(tr.x2, tr.y2);
      if (!p1 || !p2) continue;
      const y1 = p1.groundY - p1.spriteH * tr.z1;
      const y2 = p2.groundY - p2.spriteH * tr.z2;
      const alpha = Math.max(0, tr.life / tr.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = tr.color;
      ctx.shadowColor = tr.color;
      ctx.shadowBlur = tr.jagged ? 14 : 6;
      ctx.lineWidth = tr.jagged ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.moveTo(p1.screenX, y1);
      if (tr.jagged) {
        for (let s = 1; s < 5; s++) {
          const t = s / 5;
          ctx.lineTo(
            p1.screenX + (p2.screenX - p1.screenX) * t + (Math.random() - 0.5) * 28,
            y1 + (y2 - y1) * t + (Math.random() - 0.5) * 24,
          );
        }
      }
      ctx.lineTo(p2.screenX, y2);
      ctx.stroke();
      ctx.restore();

      if (isUltra && (tr.jagged || alpha > 0.45)) {
        bctx.save();
        bctx.globalAlpha = alpha * (tr.jagged ? 0.9 : 0.45);
        bctx.strokeStyle = tr.color;
        bctx.lineWidth = tr.jagged ? 2.8 : 1.2;
        bctx.beginPath();
        bctx.moveTo(p1.screenX * bsx, y1 * bsy);
        bctx.lineTo(p2.screenX * bsx, y2 * bsy);
        bctx.stroke();
        bctx.restore();
      }
    }

    // 7. Open Extraction Gate Beacon Glow
    if (this.gateOpen) {
      const gp = project(this.map.gateTileX + 0.5, this.map.gateTileY + 0.5);
      if (gp && gp.screenX > -120 && gp.screenX < w + 120) {
        const gw = Math.max(18, gp.spriteH * 0.5);
        const cy = gp.groundY - gp.spriteH * 0.5;
        const grad = ctx.createRadialGradient(gp.screenX, cy, 4, gp.screenX, cy, gw * 1.9);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.78)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(gp.screenX - gw * 1.9, gp.groundY - gp.spriteH * 1.4, gw * 3.8, gp.spriteH * 1.7);

        if (isUltra) {
          const bg = bctx.createRadialGradient(
            gp.screenX * bsx,
            cy * bsy,
            2,
            gp.screenX * bsx,
            cy * bsy,
            Math.max(10, gw * 2.1 * bsx),
          );
          bg.addColorStop(0, 'rgba(125, 211, 252, 0.92)');
          bg.addColorStop(1, 'rgba(0,0,0,0)');
          bctx.fillStyle = bg;
          bctx.beginPath();
          bctx.arc(gp.screenX * bsx, cy * bsy, Math.max(10, gw * 2.1 * bsx), 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }

    // 8. Volumetric Atmospheric Fog (Mie Horizon Band + Low-Lying Ground Mist)
    if (isUltra) {
      const hFog = ctx.createLinearGradient(0, horizonY - h * 0.14, 0, horizonY + h * 0.24);
      hFog.addColorStop(0, 'rgba(0,0,0,0)');
      hFog.addColorStop(0.5, pal.horizonGlow);
      hFog.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = 0.08 + sunFacingFactor * 0.16;
      ctx.fillStyle = hFog;
      ctx.fillRect(0, horizonY - h * 0.14, w, h * 0.38);

      const gMist = ctx.createLinearGradient(0, horizonY + (h - horizonY) * 0.22, 0, h);
      gMist.addColorStop(0, pal.fogColor);
      gMist.addColorStop(0.35, 'rgba(0,0,0,0)');
      ctx.globalAlpha = isWaterFloor ? 0.22 : 0.12;
      ctx.fillStyle = gMist;
      ctx.fillRect(0, horizonY + (h - horizonY) * 0.22, w, h - horizonY);
      ctx.restore();

      // Atmospheric floating dust motes catching sunlight
      ctx.save();
      ctx.fillStyle = pal.dustColor;
      for (const m of this.dustMotes) {
        ctx.globalAlpha = m.alpha;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 9. Spinning brass shell casings ejecting across foreground
    for (const c of this.casings) {
      ctx.save();
      ctx.translate(c.x * w, c.y * h);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-5, -2.5, 10, 5);
      ctx.restore();
    }

    // 10. Articulated First-Person Weapon Viewmodel with Gloved Hands & Live Ammo Readout
    if (this.phase === 'PLAYING' || this.phase === 'PAUSED' || this.phase === 'ARMORY') {
      const reloadPct = this.reloadDuration > 0 ? 1 - this.reloadTimer / this.reloadDuration : 0;
      const ws = this.weaponStates[this.activeWeaponId];
      drawFirstPersonWeapon(
        ctx,
        w,
        h,
        this.activeWeaponId,
        ws.element,
        ws.mag,
        ws.reserve,
        bobX / 12,
        bobY / 12,
        this.recoil,
        reloadPct,
        this.muzzleFlash,
        this.dashTimer > 0,
        this.crouchLerp > 0.4,
        this.adsZoom,
        this.damageFlash,
        this.weaponStates.railpistol.altCooldown <= 0,
      );

      // Muzzle flash bloom contribution
      if (isUltra && this.muzzleFlash > 0.04) {
        const mx = w * (0.56 - this.adsZoom * 0.06) * bsx;
        const my = h * 0.72 * bsy;
        const mr = Math.max(12, bw * (0.12 + this.muzzleFlash * 0.1));
        const mg = bctx.createRadialGradient(mx, my, 1, mx, my, mr);
        mg.addColorStop(0, this.activeWeaponId === 'railpistol' ? 'rgba(125, 211, 252, 0.9)' : 'rgba(253, 224, 71, 0.92)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        bctx.fillStyle = mg;
        bctx.beginPath();
        bctx.arc(mx, my, mr, 0, Math.PI * 2);
        bctx.fill();
      }
    }

    // 11. Additive Emissive Bloom Compositing Pass
    if (isUltra) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.54;
      ctx.filter = 'blur(8px)';
      ctx.drawImage(this.bloomCanvas, 0, 0, w, h);
      ctx.filter = 'none';
      ctx.restore();
    }

    // Warm cinematic edge vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.7);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(12,9,6,0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  private renderFloorHazards(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    dirX: number,
    dirY: number,
    planeX: number,
    planeY: number,
    shakeX: number,
  ): void {
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);
    const shockActive = Math.sin(this.shockPhaseTimer * 2.2) > 0.2;

    const drawPool = (wx: number, wy: number, rad: number, color: string, alpha: number) => {
      const spX = wx - this.px;
      const spY = wy - this.py;
      const tx = invDet * (dirY * spX - dirX * spY);
      const ty = invDet * (-planeY * spX + planeX * spY);
      if (ty <= 0.35 || ty > 16) return;
      const screenX = (w / 2) * (1 + tx / ty) + shakeX;
      const spriteH = Math.abs(h / ty);
      const groundY = horizonY + h / (2 * ty);
      if (groundY < horizonY || groundY > h + 40) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(screenX, groundY, spriteH * rad * 0.55, Math.max(3, spriteH * rad * 0.12), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    for (let y = 0; y < this.map.height; y++) {
      for (let x = 0; x < this.map.width; x++) {
        const hz = this.map.hazards[y * this.map.width + x];
        if (hz === 'ember') {
          drawPool(x + 0.5, y + 0.5, 0.75, '#F97316', 0.38 + Math.sin(this.globalTime * 4 + x) * 0.12);
        } else if (hz === 'acid') {
          drawPool(x + 0.5, y + 0.5, 0.78, '#84CC16', 0.42 + Math.sin(this.globalTime * 3 + y) * 0.1);
        } else if (hz === 'shock') {
          drawPool(x + 0.5, y + 0.5, 0.8, shockActive ? '#38BDF8' : '#1E3A8A', shockActive ? 0.48 : 0.18);
        }
      }
    }
    for (const th of this.tempHazards) {
      drawPool(th.x, th.y, th.radius * 1.1, th.kind === 'acid' ? '#A3E635' : '#F97316', 0.48);
    }
  }

  private emitHud(): void {
    const region = REGIONS[this.regionIndex];
    const boss = this.enemies.find((e) => ENEMY_SPECS[e.species].isBoss) || null;
    const scanRange = ENGINE_TUNING.baseScannerRange * this.upgrades.scannerRangeMult;

    const blips: RadarBlip[] = [];
    const addBlip = (wx: number, wy: number, kind: RadarBlip['kind'], force = false) => {
      const dx = wx - this.px;
      const dy = wy - this.py;
      const dist = Math.hypot(dx, dy);
      if (!force && dist > scanRange) return;
      const bearingDeg = (this.normalizeAngle(Math.atan2(dy, dx) - this.pAngle) * 180) / Math.PI;
      blips.push({ dx, dy, bearingDeg, dist, kind });
    };

    for (const pk of this.pickups) {
      if (pk.collected) continue;
      if (pk.kind === 'relic') addBlip(pk.x, pk.y, 'relic', true);
      else if (pk.kind === 'cache' || pk.kind === 'lore') addBlip(pk.x, pk.y, 'cache', false);
    }
    if (this.gateOpen) addBlip(this.map.gateTileX + 0.5, this.map.gateTileY + 0.5, 'gate', true);
    for (const e of this.enemies) {
      addBlip(e.x, e.y, ENEMY_SPECS[e.species].isBoss ? 'boss' : 'enemy', ENEMY_SPECS[e.species].isBoss);
    }
    for (const b of this.bots) addBlip(b.x, b.y, 'bot', true);

    let interactPrompt: string | null = null;
    let canReviveBot: string | null = null;
    for (const b of this.bots) {
      if (b.downedTimer > 0 && Math.hypot(b.x - this.px, b.y - this.py) < 2.3) {
        canReviveBot = b.name;
        interactPrompt = `[E] Stabilize ${b.name}`;
        break;
      }
    }
    if (!interactPrompt) {
      for (const pk of this.pickups) {
        if (!pk.collected && Math.hypot(pk.x - this.px, pk.y - this.py) < 2.2) {
          interactPrompt = `[E] Claim ${pk.label}`;
          break;
        }
      }
    }

    const canMantle = this.findMantleCrateAhead() !== null;
    if (!interactPrompt && canMantle) interactPrompt = '[Space + W] Mantle Crate';

    const relicDistMeters = Math.round(Math.hypot(this.map.relicX - this.px, this.map.relicY - this.py) * 4);
    const gateDistMeters = Math.round(
      Math.hypot(this.map.gateTileX + 0.5 - this.px, this.map.gateTileY + 0.5 - this.py) * 4,
    );

    const def = WEAPONS[this.activeWeaponId];
    const st = this.weaponStates[this.activeWeaponId];
    const hz = this.getHazardAt(this.px, this.py);

    this.callbacks.onHudUpdate({
      phase: this.phase,
      qualityMode: this.qualityMode,
      regionIndex: this.regionIndex,
      regionName: region.name,
      difficultyPreset: this.difficulty,
      hp: Math.ceil(this.hp),
      maxHp: Math.round(this.maxHp),
      shield: Math.ceil(this.shield),
      maxShield: Math.round(this.maxShield),
      stamina: this.stamina,
      dashCharge: Math.max(
        0,
        Math.min(1, 1 - this.dashCooldown / (ENGINE_TUNING.dashCooldownSec * this.upgrades.dashCooldownMult)),
      ),
      sprinting: (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.stamina > 0.08,
      sliding: this.dashTimer > 0,
      crouching: this.crouchLerp > 0.4,
      adsZoom: this.adsZoom,
      carryingRelic: this.carryingRelic,
      relicName: region.relicName,
      relicDistMeters,
      gateDistMeters,
      relicClaimed: this.carryingRelic,
      gateOpen: this.gateOpen,
      enemiesRemaining: this.enemies.length,
      totalEnemiesSpawned: this.totalEnemiesSpawned,
      cachesFound: this.cachesFound,
      cachesTotal: this.cachesTotal,
      loreFound: this.loreFound,
      score: this.score,
      credits: this.credits,
      runTimeSec: this.runTimeSec,
      regionTimeSec: this.regionTimeSec,
      kills: this.kills,
      bossHpPct: boss ? Math.max(0, (boss.hp + boss.shield) / (boss.maxHp + boss.maxShield)) : null,
      bossName: boss ? ENEMY_SPECS[boss.species].name : null,
      bossPhase: boss ? boss.bossPhase : 0,
      activeWeapon: def,
      activeWeaponState: { ...st },
      allWeapons: WEAPON_ORDER.map((id) => ({ def: WEAPONS[id], state: { ...this.weaponStates[id] } })),
      reloadingPct: this.reloadDuration > 0 ? 1 - this.reloadTimer / this.reloadDuration : 0,
      spreadPct: Math.min(
        1,
        this.recoil * 0.65 +
          (Math.hypot(this.pvx, this.pvy) > 3 ? 0.25 : 0) -
          this.adsZoom * 0.35 -
          this.crouchLerp * 0.15,
      ),
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      damageAngleRad: this.damageAngleRad,
      muzzleFlash: this.muzzleFlash,
      portraitPulse: this.portraitPulse,
      interactPrompt,
      stance: this.stance,
      bots: this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        role: b.role,
        isAndroid: b.isAndroid,
        hp: Math.ceil(b.hp),
        maxHp: b.maxHp,
        downed: b.downedTimer > 0,
        reloading: b.reloadTimer > 0,
        roleState: b.roleState,
        color: b.accentColor,
      })),
      radarBlips: blips,
      callouts: [...this.callouts],
      surfaceHazard: hz,
      pointerLocked: this.pointerLocked,
      telegraphWarning: this.enemies.some(
        (e) => e.state === 'TELEGRAPH' && Math.hypot(e.x - this.px, e.y - this.py) < 12.5,
      ),
      lowHpWarning: this.hp > 0 && this.hp < this.maxHp * 0.28,
      shieldWarning: this.shield <= 1,
      hazardWarning: hz === 'ember' || hz === 'acid' || hz === 'shock',
      canReviveBot,
      canMantle,
    });
  }
}
