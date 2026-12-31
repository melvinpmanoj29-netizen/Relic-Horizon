import { ENEMY_SPECS } from './config';
import { buildPBRWallMaterial, PBRWallMaterial } from './materials';
import {
  BotEntity,
  ElementMod,
  EnemyEntity,
  PickupEntity,
  QualityMode,
  RegionPalette,
  TileKind,
  WeaponId,
} from './types';

export interface RegionTextureSet {
  materials: Record<number, PBRWallMaterial>;
}

const textureCache = new Map<number, RegionTextureSet>();

export function getRegionTextures(regionIndex: number, palette: RegionPalette): RegionTextureSet {
  const cached = textureCache.get(regionIndex);
  if (cached) return cached;
  const materials: Record<number, PBRWallMaterial> = {};
  const kinds: TileKind[] = [1, 2, 3, 4, 5, 6];
  for (const k of kinds) {
    materials[k] = buildPBRWallMaterial(k, palette, regionIndex);
  }
  const set = { materials };
  textureCache.set(regionIndex, set);
  return set;
}

/**
 * Draws a soft directional contact + cast penumbra shadow grounded along the sun vector.
 */
function drawSoftDirectionalShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  radiusX: number,
  radiusY: number,
  sunOffsetX: number,
): void {
  // Primary ambient contact shadow right beneath feet
  const cg = ctx.createRadialGradient(cx, groundY + 1, 1, cx, groundY + 1, radiusX);
  cg.addColorStop(0, 'rgba(10, 6, 4, 0.56)');
  cg.addColorStop(0.55, 'rgba(10, 6, 4, 0.28)');
  cg.addColorStop(1, 'rgba(10, 6, 4, 0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 1, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft cast directional sun shadow tail
  const sx = cx + sunOffsetX * radiusX * 0.95;
  const sg = ctx.createRadialGradient(sx, groundY + radiusY * 0.3, 2, sx, groundY + radiusY * 0.3, radiusX * 1.45);
  sg.addColorStop(0, 'rgba(14, 9, 6, 0.32)');
  sg.addColorStop(1, 'rgba(14, 9, 6, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.ellipse(sx, groundY + radiusY * 0.3, radiusX * 1.45, radiusY * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawParallaxSkybox(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  yaw: number,
  palette: RegionPalette,
  regionIndex: number,
  timeSec: number,
  quality: QualityMode,
): { sunX: number; sunY: number; sunFacingFactor: number } {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 10);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.52, palette.skyMid);
  skyGrad.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 12);

  // Layered soft atmospheric cloud wisps
  ctx.save();
  const cloudShift = (yaw * 95) % w;
  for (let i = 0; i < 7; i++) {
    const cx = (((i * w * 0.22 - cloudShift + w * 2) % (w * 1.45)) - w * 0.22);
    const cy = horizonY * (0.18 + (i % 3) * 0.13);
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.15);
    cg.addColorStop(0, 'rgba(255, 244, 222, 0.18)');
    cg.addColorStop(1, 'rgba(255, 244, 222, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.16, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Sun disc positioned in sky
  const normYaw = ((yaw / (Math.PI * 2)) % 1 + 1) % 1;
  const sunX = ((0.64 - normYaw + 1) % 1) * w * 1.45 - w * 0.2;
  const sunY = horizonY * (regionIndex === 4 ? 0.36 : 0.32);
  const sunFacingFactor = Math.max(0, 1 - Math.abs(sunX - w * 0.5) / (w * 0.72));

  // Mie atmospheric forward-scattering halo
  const mie = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, w * 0.38);
  mie.addColorStop(0, palette.horizonGlow);
  mie.addColorStop(0.2, 'rgba(255, 228, 168, 0.44)');
  mie.addColorStop(0.55, 'rgba(255, 198, 128, 0.12)');
  mie.addColorStop(1, 'rgba(255, 180, 110, 0)');
  ctx.fillStyle = mie;
  ctx.fillRect(0, 0, w, horizonY + 40);

  ctx.fillStyle = regionIndex === 4 ? '#120E10' : '#FFFEF4';
  ctx.beginPath();
  ctx.arc(sunX, sunY, regionIndex === 4 ? 34 : 24, 0, Math.PI * 2);
  ctx.fill();
  if (regionIndex === 4) {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Far red-rock mesa cliffs
  const scrollFar = yaw * 115;
  ctx.fillStyle = palette.horizonMesaFar;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 6);
  for (let i = 0; i <= 26; i++) {
    const px = (i / 26) * w;
    const wa = (px + scrollFar) * 0.009;
    let peak = Math.sin(wa * 1.2 + regionIndex) * 0.5 + 0.5;
    peak = Math.min(0.85, Math.floor(peak * 4) / 3.2) * horizonY * 0.42 + horizonY * 0.08;
    ctx.lineTo(px, horizonY - peak);
  }
  ctx.lineTo(w, horizonY + 6);
  ctx.closePath();
  ctx.fill();

  // Mid-distance canyon ruins & watchtowers
  const scrollMid = yaw * 210;
  ctx.fillStyle = palette.horizonMountain;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 6);
  for (let i = 0; i <= 32; i++) {
    const px = (i / 32) * w;
    const wa = (px + scrollMid) * 0.015;
    let peak =
      Math.abs(Math.sin(wa * 1.1 + regionIndex)) * horizonY * 0.24 +
      Math.abs(Math.cos(wa * 2.8)) * horizonY * 0.08;
    if (i % 7 === 0) peak += horizonY * 0.16;
    if (regionIndex === 3) peak = Math.pow(Math.abs(Math.sin(wa * 2.0)), 3) * horizonY * 0.48 + 10;
    ctx.lineTo(px, horizonY - peak);
  }
  ctx.lineTo(w, horizonY + 6);
  ctx.closePath();
  ctx.fill();

  // Volumetric sun shafts (god rays) in Ultra mode
  if (quality === 'ULTRA') {
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const rayX = sunX + (i - 2) * w * 0.11 + Math.sin(timeSec * 0.28 + i) * 20;
      ctx.fillStyle = palette.sunShaftColor;
      ctx.beginPath();
      ctx.moveTo(sunX - 18, sunY);
      ctx.lineTo(sunX + 26, sunY);
      ctx.lineTo(rayX + w * 0.14, h * 0.88);
      ctx.lineTo(rayX - w * 0.06, h * 0.88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  return { sunX, sunY, sunFacingFactor };
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  screenX: number,
  groundY: number,
  spriteHeight: number,
  fogAlpha: number,
  fogColor: string,
  timeSec: number,
  isFocusedTarget: boolean,
  sunOffsetX = -0.6,
): void {
  const spec = ENEMY_SPECS[enemy.species];
  const h = spriteHeight * spec.heightScale;
  const w = h * (spec.isMelee ? 0.72 : spec.isBoss ? 0.92 : 0.64);
  const bob = Math.sin(enemy.animPhase * 6.5) * h * 0.025;
  const floatZ = spec.species === 'archon' ? Math.sin(timeSec * 2.5) * h * 0.045 : 0;
  const topY = groundY - h - floatZ + bob;
  const isTelegraph = enemy.state === 'TELEGRAPH';
  const tpulse = isTelegraph ? 0.6 + Math.sin(timeSec * 30) * 0.4 : 0;
  const cx = screenX;

  ctx.save();

  // Soft directional contact + cast penumbra shadow
  drawSoftDirectionalShadow(ctx, cx, groundY, w * 0.44, Math.max(4, h * 0.075), sunOffsetX);

  const baseAlpha = spec.stealth ? enemy.stealthAlpha : 1;
  ctx.globalAlpha = baseAlpha;

  // Subsurface Scattering (SSS) inner translucency glow for bio-organic species!
  const isOrganicSSS = spec.surfaceHit === 'chitin';
  if (isOrganicSSS) {
    const sssCol =
      enemy.species === 'spitter'
        ? 'rgba(163, 230, 53, 0.38)'
        : enemy.species === 'stalker'
          ? 'rgba(192, 132, 252, 0.36)'
          : 'rgba(45, 212, 191, 0.36)';
    const sg = ctx.createRadialGradient(cx, topY + h * 0.44, w * 0.05, cx, topY + h * 0.44, w * 0.56);
    sg.addColorStop(0, sssCol);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.44, w * 0.56, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dual-tone Fresnel rim light wrapping the silhouette
  const rimCol =
    enemy.armorBreakFlash > 0
      ? '#38BDF8'
      : isTelegraph
        ? '#FEF08A'
        : enemy.burnTimer > 0
          ? '#F97316'
          : enemy.cryoTimer > 0
            ? '#38BDF8'
            : spec.rimColor;
  ctx.shadowColor = rimCol;
  ctx.shadowBlur = isTelegraph ? 20 : spec.isBoss ? 18 : 9;

  if (enemy.species === 'hound' || enemy.species === 'hive') {
    ctx.fillStyle = enemy.hitFlash > 0 ? '#FFFFFF' : spec.bodyColor;
    ctx.beginPath();
    ctx.ellipse(cx, topY + h * 0.56, w * 0.42, h * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    // Fresnel upper rim curve
    ctx.strokeStyle = rimCol;
    ctx.globalAlpha = baseAlpha * 0.65;
    ctx.lineWidth = Math.max(1.2, w * 0.045);
    ctx.beginPath();
    ctx.ellipse(cx, topY + h * 0.56, w * 0.42, h * 0.25, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;

    ctx.fillStyle = spec.accentColor;
    ctx.fillRect(cx - w * 0.22, topY + h * 0.42, w * 0.44, h * 0.08);
    const stride = Math.sin(enemy.animPhase * 11) * w * 0.16;
    ctx.strokeStyle = spec.bodyColor;
    ctx.lineWidth = Math.max(2, w * 0.11);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.24, topY + h * 0.64);
    ctx.lineTo(cx - w * 0.34 + stride, groundY);
    ctx.moveTo(cx + w * 0.24, topY + h * 0.64);
    ctx.lineTo(cx + w * 0.34 - stride, groundY);
    ctx.stroke();

    ctx.fillStyle = isTelegraph ? '#FFFFFF' : spec.accentColor;
    ctx.beginPath();
    ctx.arc(cx - w * 0.12, topY + h * 0.45, Math.max(2, w * 0.085), 0, Math.PI * 2);
    ctx.arc(cx + w * 0.12, topY + h * 0.45, Math.max(2, w * 0.085), 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.species === 'archon') {
    const aura = ctx.createRadialGradient(cx, topY + h * 0.42, w * 0.08, cx, topY + h * 0.42, w * 0.68);
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.62)');
    aura.addColorStop(0.5, 'rgba(245, 158, 11, 0.22)');
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.42, w * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = enemy.bossPhase >= 3 ? '#F43F5E' : '#FBBF24';
    ctx.lineWidth = Math.max(2.5, w * 0.05);
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.32, w * 0.42, timeSec * 1.5, timeSec * 1.5 + Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.32, w * 0.31, -timeSec * 2.1, -timeSec * 2.1 + Math.PI * 1.15);
    ctx.stroke();

    ctx.fillStyle = enemy.hitFlash > 0 ? '#FFFFFF' : spec.bodyColor;
    ctx.beginPath();
    ctx.moveTo(cx, topY + h * 0.08);
    ctx.lineTo(cx + w * 0.35, topY + h * 0.44);
    ctx.lineTo(cx + w * 0.18, topY + h * 0.94);
    ctx.lineTo(cx - w * 0.18, topY + h * 0.94);
    ctx.lineTo(cx - w * 0.35, topY + h * 0.44);
    ctx.closePath();
    ctx.fill();

    // Fresnel gold edge highlight on Archon monolith
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = Math.max(1.5, w * 0.032);
    ctx.stroke();

    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.2, topY + h * 0.12);
    ctx.lineTo(cx - w * 0.1, topY - h * 0.05);
    ctx.lineTo(cx, topY + h * 0.06);
    ctx.lineTo(cx + w * 0.1, topY - h * 0.05);
    ctx.lineTo(cx + w * 0.2, topY + h * 0.12);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isTelegraph ? '#FFFFFF' : enemy.bossPhase >= 2 ? '#FB7185' : '#F59E0B';
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.42, w * (isTelegraph ? 0.16 : 0.125), 0, Math.PI * 2);
    ctx.fill();
  } else {
    const stride = Math.sin(enemy.animPhase * 7) * w * 0.09;
    ctx.fillStyle = enemy.hitFlash > 0 ? '#FFFFFF' : '#26211D';
    ctx.fillRect(cx - w * 0.22, topY + h * 0.62, w * 0.16, h * 0.38 - Math.max(0, stride));
    ctx.fillRect(cx + w * 0.06, topY + h * 0.62, w * 0.16, h * 0.38 + Math.min(0, stride));
    ctx.fillStyle = '#57534E';
    ctx.fillRect(cx - w * 0.22, topY + h * 0.74, w * 0.16, h * 0.06);
    ctx.fillRect(cx + w * 0.06, topY + h * 0.74, w * 0.16, h * 0.06);

    // Normal-shaded armor torso
    const tg = ctx.createLinearGradient(cx - w * 0.28, 0, cx + w * 0.28, 0);
    tg.addColorStop(0, enemy.hitFlash > 0 ? '#FFFFFF' : spec.bodyColor);
    tg.addColorStop(0.75, enemy.hitFlash > 0 ? '#FFFFFF' : '#211B18');
    tg.addColorStop(1, enemy.hitFlash > 0 ? '#FFFFFF' : rimCol);
    ctx.fillStyle = tg;
    ctx.fillRect(cx - w * 0.28, topY + h * 0.27, w * 0.56, h * 0.38);
    // Rig straps & pouch belt
    ctx.fillStyle = '#181614';
    ctx.fillRect(cx - w * 0.28, topY + h * 0.56, w * 0.56, h * 0.06);
    ctx.fillRect(cx - w * 0.06, topY + h * 0.27, w * 0.12, h * 0.3);

    // Shoulder pads
    ctx.fillStyle = enemy.hitFlash > 0 ? '#FFFFFF' : spec.accentColor;
    ctx.fillRect(cx - w * 0.37, topY + h * 0.26, w * 0.15, h * 0.15);
    ctx.fillRect(cx + w * 0.22, topY + h * 0.26, w * 0.15, h * 0.15);

    // Helmet & weak-point head
    ctx.fillStyle =
      enemy.hitFlash > 0
        ? '#FFFFFF'
        : isOrganicSSS
          ? '#365314'
          : '#3F3A34';
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.16, w * 0.155, 0, Math.PI * 2);
    ctx.fill();
    // Fresnel helmet edge arc
    ctx.strokeStyle = rimCol;
    ctx.globalAlpha = baseAlpha * 0.72;
    ctx.lineWidth = Math.max(1.2, w * 0.032);
    ctx.beginPath();
    ctx.arc(cx, topY + h * 0.16, w * 0.155, -Math.PI * 0.9, -Math.PI * 0.1);
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;

    ctx.fillStyle = isTelegraph ? '#FFFFFF' : spec.accentColor;
    ctx.fillRect(cx - w * 0.1, topY + h * 0.135, w * 0.2, Math.max(2, h * 0.04));

    ctx.fillStyle = '#18181B';
    ctx.fillRect(cx + w * 0.1, topY + h * 0.4, w * 0.38, Math.max(3, h * 0.075));

    if (isTelegraph) {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(cx + w * 0.48, topY + h * 0.44, w * (0.09 + tpulse * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.45 + tpulse * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + w * 0.48, topY + h * 0.44);
      ctx.lineTo(cx, topY + h * 0.32);
      ctx.stroke();
    }

    // Translucent SSS energy shield barrier
    if (spec.hasFrontShield && enemy.shield > 0) {
      const shg = ctx.createRadialGradient(cx, topY + h * 0.5, w * 0.06, cx, topY + h * 0.5, w * 0.52);
      shg.addColorStop(0, 'rgba(125, 211, 252, 0.34)');
      shg.addColorStop(0.7, 'rgba(56, 189, 248, 0.16)');
      shg.addColorStop(1, 'rgba(56, 189, 248, 0.5)');
      ctx.fillStyle = shg;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.92)';
      ctx.lineWidth = Math.max(2, w * 0.048);
      ctx.beginPath();
      ctx.roundRect(cx - w * 0.42, topY + h * 0.24, w * 0.84, h * 0.56, 6);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.shadowBlur = 0;

  if (fogAlpha > 0.04) {
    ctx.globalAlpha = Math.min(0.65, fogAlpha * 0.65) * baseAlpha;
    ctx.fillStyle = fogColor;
    ctx.fillRect(cx - w * 0.42, topY, w * 0.84, h);
  }
  ctx.globalAlpha = 1;

  if (isFocusedTarget) {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2;
    const my = topY - 14;
    ctx.beginPath();
    ctx.moveTo(cx, my - 7);
    ctx.lineTo(cx + 7, my);
    ctx.lineTo(cx, my + 7);
    ctx.lineTo(cx - 7, my);
    ctx.closePath();
    ctx.stroke();
  }

  if (!spec.isBoss && (enemy.hp < enemy.maxHp || enemy.shield < enemy.maxShield || h > 54)) {
    const bw = Math.max(28, w * 0.84);
    const bx = cx - bw / 2;
    const by = topY - 10;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, enemy.maxShield > 0 ? 8 : 5);
    if (enemy.maxShield > 0) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(bx, by, bw * Math.max(0, enemy.shield / enemy.maxShield), 3);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(bx, by + 3.5, bw * Math.max(0, enemy.hp / enemy.maxHp), 3);
    } else {
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(bx, by, bw * Math.max(0, enemy.hp / enemy.maxHp), 3.5);
    }
  }

  ctx.restore();
}

export function drawBotSprite(
  ctx: CanvasRenderingContext2D,
  bot: BotEntity,
  screenX: number,
  groundY: number,
  spriteHeight: number,
  sunOffsetX = -0.6,
): void {
  const h = spriteHeight * 0.98;
  const w = h * 0.58;
  const bob = Math.sin(bot.animPhase * 6.5) * h * 0.025;
  const drop = bot.downedTimer > 0 ? h * 0.26 : 0;
  const topY = groundY - h + bob + drop;

  ctx.save();

  // Soft directional contact + cast penumbra shadow
  drawSoftDirectionalShadow(ctx, screenX, groundY, w * 0.44, Math.max(4, h * 0.07), sunOffsetX);

  ctx.shadowColor = bot.downedTimer > 0 ? '#F59E0B' : bot.accentColor;
  ctx.shadowBlur = 10;

  if (bot.isAndroid) {
    // VEX — Tactical Android with brushed titanium normal shading & Fresnel cyan rim!
    ctx.fillStyle = '#334155';
    ctx.fillRect(screenX - w * 0.22, topY + h * 0.62, w * 0.16, h * 0.38 - drop);
    ctx.fillRect(screenX + w * 0.06, topY + h * 0.62, w * 0.16, h * 0.38 - drop);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(screenX - w * 0.2, topY + h * 0.72, w * 0.12, h * 0.05);
    ctx.fillRect(screenX + w * 0.08, topY + h * 0.72, w * 0.12, h * 0.05);

    const tg = ctx.createLinearGradient(screenX - w * 0.28, 0, screenX + w * 0.28, 0);
    tg.addColorStop(0, bot.hitFlash > 0 ? '#FFFFFF' : '#94A3B8');
    tg.addColorStop(0.55, bot.hitFlash > 0 ? '#FFFFFF' : '#334155');
    tg.addColorStop(1, bot.hitFlash > 0 ? '#FFFFFF' : '#38BDF8');
    ctx.fillStyle = tg;
    ctx.fillRect(screenX - w * 0.28, topY + h * 0.26, w * 0.56, h * 0.38);

    // Emissive cyan power cores
    ctx.fillStyle = '#7DD3FC';
    ctx.beginPath();
    ctx.arc(screenX - w * 0.14, topY + h * 0.38, Math.max(2, w * 0.065), 0, Math.PI * 2);
    ctx.arc(screenX + w * 0.14, topY + h * 0.38, Math.max(2, w * 0.065), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(screenX - w * 0.16, topY + h * 0.05, w * 0.32, h * 0.19, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = Math.max(1.2, w * 0.025);
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(screenX - w * 0.12, topY + h * 0.12, w * 0.24, Math.max(2, h * 0.045));
  } else {
    // KORA — Human Vanguard with normal-shaded armor & sunlit Fresnel rim!
    ctx.fillStyle = '#3F3A32';
    ctx.fillRect(screenX - w * 0.22, topY + h * 0.62, w * 0.16, h * 0.38 - drop);
    ctx.fillRect(screenX + w * 0.06, topY + h * 0.62, w * 0.16, h * 0.38 - drop);
    const tg = ctx.createLinearGradient(screenX - w * 0.28, 0, screenX + w * 0.28, 0);
    tg.addColorStop(0, bot.hitFlash > 0 ? '#FFFFFF' : '#9B8F74');
    tg.addColorStop(0.65, bot.hitFlash > 0 ? '#FFFFFF' : '#40392E');
    tg.addColorStop(1, bot.hitFlash > 0 ? '#FFFFFF' : '#FDE68A');
    ctx.fillStyle = tg;
    ctx.fillRect(screenX - w * 0.28, topY + h * 0.26, w * 0.56, h * 0.38);
    ctx.fillStyle = '#556B2F';
    ctx.fillRect(screenX - w * 0.36, topY + h * 0.26, w * 0.14, h * 0.16);
    ctx.fillRect(screenX + w * 0.22, topY + h * 0.26, w * 0.14, h * 0.16);
    ctx.fillStyle = '#D2A679';
    ctx.beginPath();
    ctx.arc(screenX, topY + h * 0.16, w * 0.135, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4A4E3B';
    ctx.beginPath();
    ctx.arc(screenX, topY + h * 0.13, w * 0.16, Math.PI, Math.PI * 2);
    ctx.fill();
    // Sunlit rim arc on helmet
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.78)';
    ctx.lineWidth = Math.max(1.2, w * 0.025);
    ctx.stroke();
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(screenX - w * 0.08, topY + h * 0.14, w * 0.16, Math.max(2, h * 0.032));
  }

  ctx.fillStyle = '#18181B';
  ctx.fillRect(screenX + w * 0.08, topY + h * 0.4, w * 0.4, Math.max(3, h * 0.075));
  if (bot.muzzleFlash > 0) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(screenX + w * 0.5, topY + h * 0.43, w * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowBlur = 0;

  if (h > 20) {
    ctx.font = '700 11px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    const label =
      bot.downedTimer > 0
        ? `${bot.name} [REVIVE E]`
        : bot.reloadTimer > 0
          ? `${bot.name} · RELOAD`
          : bot.name;
    const tw = Math.max(46, ctx.measureText(label).width + 12);
    ctx.fillStyle = 'rgba(14, 12, 10, 0.72)';
    ctx.fillRect(screenX - tw / 2, topY - 22, tw, 15);
    ctx.fillStyle = bot.downedTimer > 0 ? '#F59E0B' : bot.accentColor;
    ctx.fillText(label, screenX, topY - 11);

    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(screenX - tw / 2, topY - 6, tw, 3.5);
    ctx.fillStyle = bot.downedTimer > 0 ? '#F59E0B' : bot.isAndroid ? '#38BDF8' : '#22C55E';
    ctx.fillRect(screenX - tw / 2, topY - 6, tw * Math.max(0, bot.hp / bot.maxHp), 3.5);
  }
  ctx.restore();
}

export function drawPickupSprite(
  ctx: CanvasRenderingContext2D,
  p: PickupEntity,
  screenX: number,
  groundY: number,
  spriteHeight: number,
  timeSec: number,
  isCrown: boolean,
  sunOffsetX = -0.6,
): void {
  const bob = Math.sin(timeSec * 3.0 + p.bobPhase) * spriteHeight * (p.kind === 'relic' ? 0.065 : 0.015);
  const s = spriteHeight * (p.kind === 'relic' ? 0.34 : p.kind === 'cache' ? 0.3 : 0.2);

  ctx.save();
  drawSoftDirectionalShadow(ctx, screenX, groundY, s * 1.05, Math.max(3, s * 0.25), sunOffsetX);

  if (p.kind === 'relic') {
    const cy = groundY - spriteHeight * 0.4 + bob;
    // Translucent Subsurface Scattering crystalline halo
    const glow = ctx.createRadialGradient(screenX, cy, s * 0.08, screenX, cy, s * 2.6);
    glow.addColorStop(0, isCrown ? 'rgba(255, 251, 200, 0.95)' : 'rgba(255, 232, 160, 0.86)');
    glow.addColorStop(0.32, isCrown ? 'rgba(251, 191, 36, 0.45)' : 'rgba(245, 158, 11, 0.38)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(screenX, cy, s * 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Carved stone pedestal
    ctx.fillStyle = '#57534E';
    ctx.fillRect(screenX - s * 0.55, groundY - s * 0.75, s * 1.1, s * 0.75);
    ctx.fillStyle = 'rgba(255,244,218,0.28)';
    ctx.fillRect(screenX - s * 0.62, groundY - s * 0.85, s * 1.24, s * 0.14);

    // Light shaft
    ctx.fillStyle = isCrown ? 'rgba(253, 224, 71, 0.2)' : 'rgba(251, 191, 36, 0.16)';
    ctx.fillRect(screenX - s * 0.42, groundY - spriteHeight * 1.5, s * 0.84, spriteHeight * 1.5);

    if (isCrown) {
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(screenX - s * 0.85, cy + s * 0.45);
      ctx.lineTo(screenX - s * 0.95, cy - s * 0.3);
      ctx.lineTo(screenX - s * 0.35, cy + s * 0.05);
      ctx.lineTo(screenX, cy - s * 0.75);
      ctx.lineTo(screenX + s * 0.35, cy + s * 0.05);
      ctx.lineTo(screenX + s * 0.95, cy - s * 0.3);
      ctx.lineTo(screenX + s * 0.85, cy + s * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Translucent crystal facets simulating SSS inner refraction
      const cg = ctx.createLinearGradient(screenX - s * 0.5, cy - s, screenX + s * 0.5, cy + s);
      cg.addColorStop(0, '#FFFBEB');
      cg.addColorStop(0.45, '#FBBF24');
      cg.addColorStop(1, '#B45309');
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#FFFDF0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(screenX, cy - s);
      ctx.lineTo(screenX + s * 0.65, cy);
      ctx.lineTo(screenX, cy + s);
      ctx.lineTo(screenX - s * 0.65, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (p.kind === 'cache' || p.kind === 'lore') {
    const boxY = groundY - s * 1.25;
    ctx.shadowColor = p.kind === 'lore' ? '#38BDF8' : '#F59E0B';
    ctx.shadowBlur = 11;
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = p.kind === 'lore' ? '#7DD3FC' : '#FBBF24';
    ctx.lineWidth = 2;
    ctx.fillRect(screenX - s, boxY, s * 2, s * 1.25);
    ctx.strokeRect(screenX - s, boxY, s * 2, s * 1.25);
    ctx.fillStyle = p.modReward === 'VOLT' ? '#38BDF8' : p.modReward === 'CRYO' ? '#67E8F9' : '#F59E0B';
    ctx.fillRect(screenX - s * 0.32, boxY + s * 0.4, s * 0.64, s * 0.38);
  } else if (p.kind === 'medkit') {
    const bw = s * 1.65;
    const bh = s * 1.05;
    const by = groundY - bh;
    ctx.shadowColor = 'rgba(220, 38, 38, 0.55)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#4A5240';
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 1.5;
    ctx.fillRect(screenX - bw / 2, by, bw, bh);
    ctx.strokeRect(screenX - bw / 2, by, bw, bh);
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(screenX - bw * 0.46, by - bh * 0.72, bw * 0.92, bh * 0.7);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(screenX - s * 0.14, by - bh * 0.62, s * 0.28, bh * 0.5);
    ctx.fillRect(screenX - s * 0.36, by - bh * 0.46, s * 0.72, bh * 0.18);
  } else if (p.kind === 'ammo') {
    const bw = s * 1.5;
    const bh = s * 0.95;
    ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#3F3F46';
    ctx.fillRect(screenX - bw / 2, groundY - bh, bw, bh);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(screenX - bw * 0.38, groundY - bh * 0.6, bw * 0.76, bh * 0.28);
  } else {
    ctx.shadowColor = '#FBBF24';
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.arc(screenX, groundY - s * 0.8 + bob, s * 0.58, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawFirstPersonWeapon(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  weapon: WeaponId,
  element: ElementMod,
  mag: number,
  reserve: number,
  bobX: number,
  bobY: number,
  recoil: number,
  reloadPct: number,
  muzzleFlash: number,
  sliding: boolean,
  crouching: boolean,
  adsZoom: number,
  damageFlash: number,
  empReady: boolean,
): void {
  const scale = Math.min(w / 1040, h / 670) * (1.14 + adsZoom * 0.08);
  const targetX = w * (0.64 - adsZoom * 0.14) + bobX * (16 - adsZoom * 10) + (sliding ? -38 * scale : 0);
  const targetY =
    h +
    bobY * (13 - adsZoom * 8) +
    recoil * 46 * scale +
    (reloadPct > 0 ? Math.sin(reloadPct * Math.PI) * 145 * scale : 0) +
    (sliding ? 26 * scale : crouching ? 16 * scale : 0) -
    adsZoom * 26 * scale;

  const elementColor =
    element === 'INCENDIARY'
      ? '#F97316'
      : element === 'CRYO'
        ? '#38BDF8'
        : element === 'VOLT'
          ? '#FDE047'
          : '#38BDF8';

  ctx.save();
  ctx.translate(targetX, targetY);
  ctx.scale(scale, scale);
  ctx.rotate((sliding ? -0.14 : 0) - recoil * 0.08 + bobX * (0.024 * (1 - adsZoom)));

  if (muzzleFlash > 0) {
    ctx.save();
    const mx = weapon === 'railpistol' ? -156 : weapon === 'launcher' ? -188 : -154;
    const my = weapon === 'railpistol' ? -174 : -188;
    const r = (58 + muzzleFlash * 60) * (weapon === 'launcher' ? 1.42 : 1);
    const fg = ctx.createRadialGradient(mx, my, 4, mx, my, r);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(0.28, '#FDE047');
    fg.addColorStop(0.68, weapon === 'railpistol' ? 'rgba(56,189,248,0.68)' : 'rgba(249,115,22,0.72)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Left forearm & tactical sleeve + wrist watch telemetry gauge
  ctx.fillStyle = '#4B4333';
  ctx.beginPath();
  ctx.moveTo(-210, 20);
  ctx.lineTo(-42, -96);
  ctx.lineTo(-10, -48);
  ctx.lineTo(-162, 54);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.translate(-74, -56);
  ctx.rotate(-0.55);
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.roundRect(-18, -14, 36, 28, 6);
  ctx.fill();
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.45);
  ctx.stroke();
  ctx.restore();

  // Left gloved support hand (matte suede roughness)
  ctx.fillStyle = damageFlash > 0.2 ? '#5B4036' : '#3E382E';
  ctx.beginPath();
  ctx.roundRect(-48, -104, 62, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#27272A';
  ctx.fillRect(-38, -98, 42, 12);

  if (weapon === 'railpistol') {
    // Low-roughness brushed steel Arc Rail-Pistol with Fresnel specular gleam!
    ctx.fillStyle = '#27272A';
    ctx.beginPath();
    ctx.moveTo(-148, -124);
    ctx.lineTo(36, -98);
    ctx.lineTo(66, 0);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-18, -82);
    ctx.lineTo(-142, -98);
    ctx.closePath();
    ctx.fill();

    const sg = ctx.createLinearGradient(0, -172, 0, -102);
    sg.addColorStop(0, '#E4E4E7');
    sg.addColorStop(0.18, '#A1A1AA');
    sg.addColorStop(0.45, '#52525B');
    sg.addColorStop(1, '#18181B');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(-166, -172);
    ctx.lineTo(26, -150);
    ctx.lineTo(32, -98);
    ctx.lineTo(-154, -120);
    ctx.closePath();
    ctx.fill();

    // Fresnel specular rim along upper slide edge
    ctx.strokeStyle = muzzleFlash > 0.05 ? '#FFFBEB' : 'rgba(255, 240, 200, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-164, -171);
    ctx.lineTo(24, -149);
    ctx.stroke();

    // Glowing electric-blue plasma chamber
    ctx.save();
    ctx.shadowColor = elementColor;
    ctx.shadowBlur = empReady || muzzleFlash > 0 ? 18 : 10;
    ctx.fillStyle = '#0C4A6E';
    ctx.fillRect(-132, -144, 72, 20);
    ctx.fillStyle = elementColor;
    ctx.fillRect(-128, -140, 64, 12);
    ctx.fillStyle = '#E0F2FE';
    for (let x = -124; x < -68; x += 12) {
      ctx.fillRect(x, -142, 4, 16);
    }
    ctx.restore();

    // Live holographic ammo screen
    ctx.save();
    ctx.fillStyle = '#0C1C26';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-24, -144, 52, 40, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = mag === 0 ? '#EF4444' : '#7DD3FC';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(mag).padStart(2, '0'), 2, -122);
    ctx.fillStyle = '#38BDF8';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(String(reserve), 2, -109);
    ctx.restore();

    ctx.fillStyle = '#A855F7';
    ctx.fillRect(-134, -178, 8, 6);
  } else if (weapon === 'carbine') {
    ctx.fillStyle = '#27272A';
    ctx.beginPath();
    ctx.moveTo(-162, -184);
    ctx.lineTo(52, -134);
    ctx.lineTo(62, -56);
    ctx.lineTo(-136, -110);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#A1A1AA';
    ctx.fillRect(-156, -174, 174, 16);
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.moveTo(-102, -126);
    ctx.lineTo(22, -96);
    ctx.lineTo(14, -68);
    ctx.lineTo(-108, -98);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = element === 'NONE' ? '#F59E0B' : elementColor;
    ctx.fillRect(-146, -154, 52, 6);
  } else if (weapon === 'rifle') {
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(-172, -168);
    ctx.lineTo(62, -116);
    ctx.lineTo(70, -52);
    ctx.lineTo(-142, -108);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(-164, -166);
    ctx.lineTo(44, -120);
    ctx.lineTo(44, -108);
    ctx.lineTo(-162, -154);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-48, -186, 58, 26);
    ctx.fillStyle = element === 'NONE' ? '#38BDF8' : elementColor;
    ctx.fillRect(-44, -178, 50, 5);
  } else {
    ctx.fillStyle = '#3F3F46';
    ctx.beginPath();
    ctx.moveTo(-194, -208);
    ctx.lineTo(78, -138);
    ctx.lineTo(90, -46);
    ctx.lineTo(-168, -126);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(-132, -168, 44, 50);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-182, -198, 22, 64);
    ctx.fillStyle = element === 'NONE' ? '#F97316' : elementColor;
    ctx.fillRect(-84, -156, 72, 8);
  }

  // Right articulated gloved trigger hand
  ctx.fillStyle = '#4B4333';
  ctx.beginPath();
  ctx.moveTo(22, -62);
  ctx.lineTo(158, 12);
  ctx.lineTo(110, 62);
  ctx.lineTo(2, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#27272A';
  ctx.beginPath();
  ctx.roundRect(0, -90, 58, 72, 12);
  ctx.fill();
  ctx.fillStyle = '#57534E';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.roundRect(-2 + i * 2, -66 + i * 16, 40, 12, 5);
    ctx.fill();
  }

  ctx.restore();
}
