import { RegionPalette, TileKind } from './types';

export const PBR_SIZE = 128;

export interface PBRWallMaterial {
  albedoSun: HTMLCanvasElement;     // Front/sun-facing normal-lit + roughness + AO baked
  albedoShade: HTMLCanvasElement;   // Perpendicular shadow-facing normal-lit + AO baked
  roughness: Float32Array;          // 0 = mirror shiny, 1 = chalk matte
  emissive: HTMLCanvasElement | null; // Optional emissive mask for bloom pass
}

// Fast deterministic 2D hash
function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Smooth bilinear value noise
export function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Fractal Brownian Motion (multi-octave organic surface imperfections)
export function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, y * freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

// Ridged noise for sharp mineral cracks, stone fissures, and caustics
export function ridgeNoise2D(x: number, y: number, seed: number): number {
  const n = fbm2D(x, y, seed, 3);
  return 1 - Math.abs(n * 2 - 1);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp01(t);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

/**
 * Synthesizes a genuine PBR-style wall material containing:
 * - Procedural fBm noise imperfections (weathering, grit, streaks, cracks)
 * - Real height field -> Sobel tangent-space Normal Map
 * - Real Roughness Map distinguishing matte stone/wood from shiny metal/glass/water
 * - Real crevice & base/top Ambient Occlusion baked from height derivatives
 * - Optional emissive bloom mask canvas
 */
export function buildPBRWallMaterial(
  kind: TileKind,
  palette: RegionPalette,
  regionIndex: number,
): PBRWallMaterial {
  const N = PBR_SIZE;
  const baseR = new Float32Array(N * N);
  const baseG = new Float32Array(N * N);
  const baseB = new Float32Array(N * N);
  const height = new Float32Array(N * N);
  const roughness = new Float32Array(N * N);
  const emissiveMask = new Float32Array(N * N);

  const cPrim = hexToRgb(palette.wallPrimary);
  const cPrimAlt = hexToRgb(palette.wallPrimaryAlt);
  const cSec = hexToRgb(palette.wallSecondary);
  const cConc = hexToRgb(palette.concreteColor);
  const cAcc = hexToRgb(palette.accentTrim);
  const cCov = hexToRgb(palette.coverColor);
  const darkDirt: [number, number, number] = [38, 28, 20];
  const steelCol: [number, number, number] = [132, 138, 144];
  const darkSteel: [number, number, number] = [36, 38, 42];
  const warnYellow: [number, number, number] = [232, 180, 24];

  const seed = (regionIndex + 1) * 31 + kind * 7;

  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const idx = y * N + x;

      const micro = fbm2D(u * 14, v * 14, seed, 4);
      const macro = fbm2D(u * 3.5, v * 3.5, seed + 101, 3);
      const crack = ridgeNoise2D(u * 6.5, v * 6.5, seed + 211);
      const streak = fbm2D(u * 12, v * 2.2, seed + 307, 3); // vertical rainwater/dust streaks

      let col: [number, number, number] = [cPrim[0], cPrim[1], cPrim[2]];
      let h = 0.6 + (micro - 0.5) * 0.25 + (macro - 0.5) * 0.16;
      let rough = 0.85;
      let em = 0;

      if (kind === 1) {
        // Layered carved sandstone / biome masonry with real mortar grooves & cracks
        const rows = 5;
        const ry = v * rows;
        const rowIdx = Math.floor(ry);
        const rowF = ry - rowIdx;
        const cols = 3;
        const rx = u * cols + (rowIdx % 2 === 0 ? 0 : 0.5);
        const colIdx = Math.floor(rx);
        const colF = rx - colIdx;

        const blockHash = hash2(colIdx, rowIdx, regionIndex + 5);
        const isMortar = rowF < 0.055 || rowF > 0.945 || colF < 0.032 || colF > 0.968;
        const isBevel = !isMortar && (rowF < 0.12 || rowF > 0.88 || colF < 0.08 || colF > 0.92);

        col = mixRgb(cPrimAlt, cPrim, blockHash * 0.65 + macro * 0.35);
        // Natural mineral striations (horizontal desert bedding)
        const stria = Math.sin((v * 26 + macro * 2.4) * Math.PI) * 0.5 + 0.5;
        col = mixRgb(col, cSec, stria * 0.18 + (1 - micro) * 0.14);

        if (isMortar) {
          col = mixRgb(darkDirt, cSec, 0.28);
          h = 0.12 + micro * 0.08;
          rough = 0.96;
        } else {
          h = 0.68 + (micro - 0.5) * 0.22 + (blockHash - 0.5) * 0.12;
          if (isBevel) h -= 0.14;
          rough = regionIndex === 3 ? 0.36 + micro * 0.25 : regionIndex === 4 ? 0.22 + micro * 0.24 : 0.82 + micro * 0.14;
        }

        // Sharp ridge fissure cracks
        if (crack > 0.88 && !isMortar) {
          const cf = (crack - 0.88) / 0.12;
          col = mixRgb(col, darkDirt, cf * 0.62);
          h -= cf * 0.34;
          if (regionIndex === 2) {
            // Molten ashglass ember vein!
            col = mixRgb(col, [255, 118, 28], cf * 0.9);
            em = cf * 0.95;
            rough = 0.2;
          }
        }

        // Biome weathering overlays
        if (regionIndex === 1 && v > 0.68) {
          // Wet mossy aqueduct waterline (shiny low roughness!)
          const wet = clamp01((v - 0.68) / 0.32);
          col = mixRgb(col, [32, 92, 74], wet * 0.58 * (0.6 + streak * 0.5));
          rough = lerp(rough, 0.18, wet * 0.85);
          h += wet * 0.04;
        } else if (regionIndex === 3 && v > 0.72 && v < 0.85) {
          // Quarantine hazard chevron band on brushed metal
          const stripe = ((u * 8 + v * 6) % 1) < 0.5;
          col = stripe ? cAcc : darkSteel;
          rough = stripe ? 0.42 : 0.32;
          h = 0.78;
        } else if (regionIndex === 4) {
          // Obsidian & gold filigree inlay
          const border = Math.abs(u - 0.5) > 0.39 && Math.abs(u - 0.5) < 0.43;
          const diamond = Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.28) < 0.025;
          if (border || diamond) {
            col = [245, 194, 62];
            rough = 0.16;
            h = 0.88;
            em = diamond ? 0.75 : 0.22;
          }
        }

        // Soft vertical weathering dirt streaks
        col = mixRgb(col, darkDirt, clamp01(streak - 0.45) * 0.45);
      } else if (kind === 2) {
        // Fluted sandstone/reinforced pillar tower with carved glowing glyph slit
        const flute = Math.sin(u * Math.PI * 8);
        col = mixRgb(cSec, cPrimAlt, macro * 0.65 + (flute * 0.5 + 0.5) * 0.3);
        h = 0.62 + flute * 0.18 + (micro - 0.5) * 0.14;
        rough = regionIndex === 4 ? 0.25 : 0.78;

        // Capital & plinth bands
        if (v < 0.12 || v > 0.86) {
          col = mixRgb(cPrim, darkDirt, 0.2);
          h = 0.9;
          rough = 0.72;
        }
        // Recessed glowing relic slit
        if (Math.abs(u - 0.5) < 0.065 && v > 0.26 && v < 0.7) {
          col = mixRgb(cAcc, [255, 252, 232], 0.55);
          h = 0.15;
          rough = 0.1;
          em = 1.0;
        }
      } else if (kind === 3) {
        // Weathered Concrete Tactical Jersey Barrier with yellow/black hazard chevrons
        col = mixRgb(cConc, [146, 138, 126], macro * 0.4 + (micro - 0.5) * 0.25);
        h = 0.66 + (micro - 0.5) * 0.18;
        rough = 0.74 + micro * 0.18;

        // Formwork panel seams
        const seam = Math.abs(v - 0.18) < 0.015 || Math.abs(v - 0.6) < 0.015 || Math.abs(u - 0.5) < 0.012;
        if (seam) {
          col = mixRgb(col, darkDirt, 0.55);
          h = 0.22;
        }

        // Tie-rod bolt recesses (sharp normal depth!)
        for (const [bx, by] of [[0.18, 0.34], [0.82, 0.34], [0.18, 0.5], [0.82, 0.5]]) {
          const d = Math.hypot(u - bx, v - by);
          if (d < 0.032) {
            col = darkSteel;
            h = 0.14;
            rough = 0.3;
          } else if (d < 0.05) {
            col = mixRgb(col, darkDirt, 0.38);
            h = 0.5;
          }
        }

        // Diagonal hazard stripe band
        if (v > 0.63 && v < 0.79) {
          const stripe = ((u * 6.5 + v * 5.0) % 1) < 0.5;
          col = stripe ? warnYellow : [26, 24, 22];
          rough = stripe ? 0.38 : 0.64; // painted yellow slightly glossier
          h = 0.78;
        }

        // Scorch grime & dust splash near bottom
        col = mixRgb(col, darkDirt, clamp01(streak - 0.52) * 0.5);
      } else if (kind === 4) {
        // Armored Vault / Extraction Blast Door (shiny brushed steel + glowing seal)
        const seam = Math.abs(u - 0.5) < 0.024;
        const border = u < 0.06 || u > 0.94 || v < 0.06 || v > 0.94;
        col = border ? [82, 78, 72] : mixRgb([44, 42, 40], steelCol, 0.25 + streak * 0.22);
        h = border ? 0.92 : seam ? 0.08 : 0.68 + (micro - 0.5) * 0.08;
        rough = border ? 0.55 : 0.24 + micro * 0.14; // brushed steel shine!

        // Central glowing amber vault lock diamond
        const dd = Math.abs(u - 0.5) + Math.abs(v - 0.5);
        if (dd < 0.2 && dd > 0.06) {
          col = mixRgb(cAcc, [255, 248, 210], 0.35);
          rough = 0.08;
          em = 1.0;
          h = 0.85;
        } else if (dd <= 0.06) {
          col = darkSteel;
          h = 0.2;
        }
      } else if (kind === 5) {
        // Destructible waist-high military crate (wood planks + shiny bolted steel frame!)
        const frame = u < 0.1 || u > 0.9 || v < 0.1 || v > 0.9;
        const corner = (u < 0.19 || u > 0.81) && (v < 0.19 || v > 0.81);
        const cross = Math.abs(u - v) < 0.06 || Math.abs(u + v - 1) < 0.06;

        // Horizontal wood grain noise
        const grain = fbm2D(u * 4.5, v * 28, seed + 55, 3);
        const plankGap = Math.abs((v * 4) % 1 - 0.5) > 0.46;

        if (corner) {
          col = mixRgb(darkSteel, steelCol, 0.42 + micro * 0.2);
          h = 0.94;
          rough = 0.22 + micro * 0.12; // shiny metal brackets!
        } else if (frame || cross) {
          col = mixRgb(cCov, darkDirt, 0.35 + (grain - 0.5) * 0.2);
          h = 0.82 + (grain - 0.5) * 0.08;
          rough = 0.78 + micro * 0.12;
        } else {
          col = mixRgb(cCov, [168, 128, 86], grain * 0.42);
          h = plankGap ? 0.22 : 0.62 + (grain - 0.5) * 0.12;
          rough = 0.88 + micro * 0.08;
        }

        // Bright amber breach latch plate in center
        if (Math.abs(u - 0.5) < 0.15 && Math.abs(v - 0.5) < 0.09) {
          col = warnYellow;
          h = 0.9;
          rough = 0.28;
          em = 0.35;
        }
      } else if (kind === 6) {
        // Extraction Portal Beacon Frame
        const rail = Math.abs(u - 0.5) < 0.12;
        if (rail) {
          col = [110, 224, 255];
          rough = 0.06;
          h = 0.4;
          em = 1.0;
        } else {
          col = [34, 32, 30];
          rough = 0.26;
          h = 0.85;
          if ((u < 0.24 || u > 0.76) && ((v * 6) % 1) < 0.55) {
            col = warnYellow;
            em = 0.55;
            rough = 0.3;
          }
        }
      }

      // Baked top & bottom vertical Ambient Occlusion (grounding walls naturally)
      const baseAO = v > 0.74 ? lerp(1, 0.52, (v - 0.74) / 0.26) : 1;
      const topAO = v < 0.1 ? lerp(0.76, 1, v / 0.1) : 1;
      const vAO = baseAO * topAO;

      baseR[idx] = col[0] * vAO;
      baseG[idx] = col[1] * vAO;
      baseB[idx] = col[2] * vAO;
      height[idx] = clamp01(h);
      roughness[idx] = clamp01(rough);
      emissiveMask[idx] = clamp01(em);
    }
  }

  // Pass 2: Compute Tangent-Space Normal Map via central differences & bake sun/shade variants + crevice AO
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = N;
  sunCanvas.height = N;
  const sunCtx = sunCanvas.getContext('2d')!;
  const sunImg = sunCtx.createImageData(N, N);

  const shadeCanvas = document.createElement('canvas');
  shadeCanvas.width = N;
  shadeCanvas.height = N;
  const shadeCtx = shadeCanvas.getContext('2d')!;
  const shadeImg = shadeCtx.createImageData(N, N);

  let hasEmissive = false;
  const emCanvas = document.createElement('canvas');
  emCanvas.width = N;
  emCanvas.height = N;
  const emCtx = emCanvas.getContext('2d')!;
  const emImg = emCtx.createImageData(N, N);

  // Key sun light vector (diagonal warm upper-right sunlight)
  const lx1 = 0.56, ly1 = -0.62, lz1 = 0.55;
  // Shadow-side ambient sky bounce vector
  const lx2 = -0.45, ly2 = -0.48, lz2 = 0.75;
  const bumpStrength = 3.2;

  for (let y = 0; y < N; y++) {
    const ym = (y - 1 + N) % N;
    const yp = (y + 1) % N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N;
      const xp = (x + 1) % N;
      const idx = y * N + x;

      // Central difference height gradients -> Surface Normal
      const dhdx = (height[y * N + xp] - height[y * N + xm]) * bumpStrength;
      const dhdy = (height[yp * N + x] - height[ym * N + x]) * bumpStrength;
      let nx = -dhdx;
      let ny = -dhdy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      // Real Crevice Ambient Occlusion from local height depression
      const avgNeighbor =
        (height[y * N + xp] + height[y * N + xm] + height[yp * N + x] + height[ym * N + x]) * 0.25;
      const cavity = clamp01((height[idx] - avgNeighbor) * 2.5 + 0.85);
      const creviceAO = lerp(0.58, 1.0, cavity);

      const rough = roughness[idx];
      const em = emissiveMask[idx];
      const p4 = idx * 4;

      // Half-vector Blinn-Phong specular gated by roughness!
      const gloss = 1 - rough;
      const specPow = 6 + gloss * 48;

      // SUN-FACING VARIANT
      const ndl1 = Math.max(0.18, nx * lx1 + ny * ly1 + nz * lz1);
      const hx1 = lx1, hy1 = ly1, hz1 = lz1 + 1;
      const hl1 = 1 / Math.hypot(hx1, hy1, hz1);
      const ndh1 = Math.max(0, nx * hx1 * hl1 + ny * hy1 * hl1 + nz * hz1 * hl1);
      const spec1 = Math.pow(ndh1, specPow) * gloss * gloss * 140;

      const lit1 = (0.48 + ndl1 * 0.68) * creviceAO;
      sunImg.data[p4] = Math.min(255, baseR[idx] * lit1 + spec1 * 1.05 + em * 65);
      sunImg.data[p4 + 1] = Math.min(255, baseG[idx] * lit1 + spec1 * 0.98 + em * 50);
      sunImg.data[p4 + 2] = Math.min(255, baseB[idx] * lit1 + spec1 * 0.86 + em * 35);
      sunImg.data[p4 + 3] = 255;

      // SHADOW-SIDE VARIANT (cool sky bounce fill + crisp depth)
      const ndl2 = Math.max(0.14, nx * lx2 + ny * ly2 + nz * lz2);
      const spec2 = Math.pow(Math.max(0, ndl2), specPow * 0.7) * gloss * gloss * 55;
      const lit2 = (0.34 + ndl2 * 0.52) * creviceAO;
      shadeImg.data[p4] = Math.min(255, baseR[idx] * lit2 * 0.92 + spec2 * 0.82 + em * 60);
      shadeImg.data[p4 + 1] = Math.min(255, baseG[idx] * lit2 * 0.96 + spec2 * 0.92 + em * 48);
      shadeImg.data[p4 + 2] = Math.min(255, baseB[idx] * lit2 * 1.06 + spec2 * 1.08 + em * 38);
      shadeImg.data[p4 + 3] = 255;

      if (em > 0.08) {
        hasEmissive = true;
        emImg.data[p4] = Math.min(255, baseR[idx] * em * 1.35);
        emImg.data[p4 + 1] = Math.min(255, baseG[idx] * em * 1.35);
        emImg.data[p4 + 2] = Math.min(255, baseB[idx] * em * 1.35);
        emImg.data[p4 + 3] = Math.min(255, em * 255);
      }
    }
  }

  sunCtx.putImageData(sunImg, 0, 0);
  shadeCtx.putImageData(shadeImg, 0, 0);
  if (hasEmissive) emCtx.putImageData(emImg, 0, 0);

  return {
    albedoSun: sunCanvas,
    albedoShade: shadeCanvas,
    roughness,
    emissive: hasEmissive ? emCanvas : null,
  };
}

/**
 * Generates an animated seamless water caustics sheet used for Sunken Aqueducts
 * planar reflections and rippling light interference patterns.
 */
let causticsCanvas: HTMLCanvasElement | null = null;
export function getWaterCausticsSheet(): HTMLCanvasElement {
  if (causticsCanvas) return causticsCanvas;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const w1 = Math.sin(u * Math.PI * 6 + Math.cos(v * Math.PI * 4) * 1.4);
      const w2 = Math.cos(v * Math.PI * 6 + Math.sin(u * Math.PI * 4) * 1.4);
      const net = Math.pow(clamp01(1 - Math.abs(w1 + w2) * 0.65), 3.4);
      const p4 = (y * S + x) * 4;
      img.data[p4] = 175;
      img.data[p4 + 1] = 248;
      img.data[p4 + 2] = 240;
      img.data[p4 + 3] = Math.floor(net * 210);
    }
  }
  ctx.putImageData(img, 0, 0);
  causticsCanvas = c;
  return c;
}

/**
 * Precomputed ACES Filmic Tone Mapping LUT (Narkowicz approximation)
 * for smooth highlight rolloff and crisp cinematic contrast.
 */
let acesLut: Uint8ClampedArray | null = null;
export function getACESLut(): Uint8ClampedArray {
  if (acesLut) return acesLut;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    // Convert sRGB-ish input to linear-ish exposure curve
    const x = Math.pow(i / 255, 2.15) * 1.38;
    const mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
    const srgb = Math.pow(clamp01(mapped), 1 / 2.2);
    lut[i] = Math.min(255, Math.max(0, Math.round(srgb * 255)));
  }
  acesLut = lut;
  return lut;
}
