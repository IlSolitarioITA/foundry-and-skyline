import * as THREE from 'three';

export type ProceduralMaterialKind = 'grass' | 'dirt' | 'rock' | 'sand' | 'asphalt';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const TEX_SIZE = 512;
const textureCache = new Map<ProceduralMaterialKind, PBRTextureSet>();
let cachedWaterNormal: THREE.CanvasTexture | null = null;

// --- Tileable Periodic Value Noise (100% seamless on 512x512) ---

function hashPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let n = Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hashPeriodic(ix, iy, period, seed);
  const b = hashPeriodic(ix + 1, iy, period, seed);
  const c = hashPeriodic(ix, iy + 1, period, seed);
  const d = hashPeriodic(ix + 1, iy + 1, period, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let val = 0;
  let amp = 0.5;
  let period = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * periodicNoise(u, v, period, seed + i * 97);
    norm += amp;
    period *= 2;
    amp *= 0.5;
  }
  return val / norm;
}

function periodicRidged(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let val = 0;
  let amp = 0.5;
  let period = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = periodicNoise(u, v, period, seed + i * 131);
    const r = 1 - Math.abs(n * 2 - 1);
    val += amp * r * r;
    norm += amp;
    period *= 2;
    amp *= 0.5;
  }
  return val / norm;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeat = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converte un heightfield tileable Float32Array (TEX_SIZE x TEX_SIZE) in una
 * normal map tangente nitida tramite filtro Sobel con wrapping periodico.
 */
function buildNormalCanvasFromHeight(heightField: Float32Array, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  const data = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
    const wy = ((y % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
    return heightField[wy * TEX_SIZE + wx];
  };

  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      const idx = (y * TEX_SIZE + x) * 4;
      data[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function generatePBRMaterial(kind: ProceduralMaterialKind): PBRTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = TEX_SIZE;
  colorCanvas.height = TEX_SIZE;
  const colorCtx = colorCanvas.getContext('2d')!;
  const colorImg = colorCtx.createImageData(TEX_SIZE, TEX_SIZE);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = TEX_SIZE;
  roughCanvas.height = TEX_SIZE;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(TEX_SIZE, TEX_SIZE);

  const heightField = new Float32Array(TEX_SIZE * TEX_SIZE);
  let normalStrength = 2.4;

  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const pIdx = y * TEX_SIZE + x;
      const idx = pIdx * 4;

      let r = 128;
      let g = 128;
      let b = 128;
      let rough = 0.85;
      let h = 0.5;

      if (kind === 'grass') {
        const macro = periodicFbm(u, v, 6, 4, 11);
        const blades = periodicFbm(u, v, 48, 3, 29);
        const micro = periodicNoise(u, v, 128, 53);
        const dryPatch = Math.max(0, macro - 0.58) * 1.4;

        r = 66 + macro * 28 + blades * 18 + dryPatch * 34;
        g = 104 + macro * 36 + blades * 24 - dryPatch * 10;
        b = 46 + macro * 16 + micro * 12;

        h = macro * 0.35 + blades * 0.45 + micro * 0.2;
        rough = 0.8 + (1 - blades) * 0.14 + dryPatch * 0.06;
        normalStrength = 2.6;
      } else if (kind === 'dirt') {
        const macro = periodicFbm(u, v, 8, 4, 101);
        const clods = periodicFbm(u, v, 32, 3, 137);
        const grit = periodicNoise(u, v, 128, 173);

        r = 106 + macro * 34 + clods * 18 - (1 - grit) * 10;
        g = 82 + macro * 26 + clods * 14 - (1 - grit) * 8;
        b = 60 + macro * 18 + clods * 10;

        h = macro * 0.4 + clods * 0.4 + grit * 0.2;
        rough = 0.86 + (1 - clods) * 0.12;
        normalStrength = 3.2;
      } else if (kind === 'rock') {
        const strata = periodicFbm(u * 0.6, v * 1.4, 8, 4, 211);
        const cracks = periodicRidged(u, v, 10, 4, 241);
        const grain = periodicNoise(u, v, 96, 277);

        const base = 86 + strata * 42 + cracks * 28 + (grain - 0.5) * 16;
        r = base * 1.01;
        g = base * 0.99;
        b = base * 0.96;

        h = strata * 0.35 + cracks * 0.52 + grain * 0.13;
        rough = 0.72 + (1 - cracks) * 0.24;
        normalStrength = 4.6;
      } else if (kind === 'sand') {
        const ripple = Math.sin((u * 10 + periodicFbm(u, v, 6, 3, 311) * 1.6) * Math.PI * 2) * 0.5 + 0.5;
        const drift = periodicFbm(u, v, 8, 3, 349);
        const grain = periodicNoise(u, v, 128, 383);

        r = 178 + drift * 22 + ripple * 10 + (grain - 0.5) * 14;
        g = 158 + drift * 20 + ripple * 9 + (grain - 0.5) * 12;
        b = 122 + drift * 16 + ripple * 6 + (grain - 0.5) * 10;

        h = ripple * 0.45 + drift * 0.3 + grain * 0.25;
        rough = 0.82 + grain * 0.14;
        normalStrength = 2.0;
      } else {
        // asphalt
        const wear = periodicFbm(u, v, 6, 4, 409);
        const aggregate = periodicNoise(u, v, 128, 439);
        const fine = periodicNoise(u, v, 256, 463);

        const tone = 44 + wear * 18 + (aggregate - 0.5) * 22 + (fine - 0.5) * 12;
        r = tone;
        g = tone * 1.01;
        b = tone * 1.04;

        h = wear * 0.25 + aggregate * 0.5 + fine * 0.25;
        rough = 0.66 + (1 - wear) * 0.2 + aggregate * 0.08;
        normalStrength = 2.8;
      }

      colorImg.data[idx] = clampByte(r);
      colorImg.data[idx + 1] = clampByte(g);
      colorImg.data[idx + 2] = clampByte(b);
      colorImg.data[idx + 3] = 255;

      const roughByte = clampByte(rough * 255);
      roughImg.data[idx] = roughByte;
      roughImg.data[idx + 1] = roughByte;
      roughImg.data[idx + 2] = roughByte;
      roughImg.data[idx + 3] = 255;

      heightField[pIdx] = h;
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normalCanvas = buildNormalCanvasFromHeight(heightField, normalStrength);

  return {
    map: configureTexture(colorCanvas, true),
    normalMap: configureTexture(normalCanvas, false),
    roughnessMap: configureTexture(roughCanvas, false),
  };
}

/** Restituisce (con caching in memoria) il set PBR tileable 512x512 richiesto. */
export function getProceduralPBR(kind: ProceduralMaterialKind): PBRTextureSet {
  const existing = textureCache.get(kind);
  if (existing) return existing;

  const created = generatePBRMaterial(kind);
  textureCache.set(kind, created);
  return created;
}

/** Normal map 512x512 tileable dedicata alle onde morbide dell'acqua. */
export function getWaterNormalMap(): THREE.CanvasTexture {
  if (cachedWaterNormal) return cachedWaterNormal;

  const heightField = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const w1 = periodicFbm(u, v, 8, 4, 701);
      const w2 = periodicFbm(u + 0.37, v + 0.19, 16, 3, 739);
      const ripple = Math.sin((u * 6 + v * 3 + w1 * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      heightField[y * TEX_SIZE + x] = w1 * 0.45 + w2 * 0.35 + ripple * 0.2;
    }
  }

  const normalCanvas = buildNormalCanvasFromHeight(heightField, 2.2);
  cachedWaterNormal = configureTexture(normalCanvas, false, 10);
  return cachedWaterNormal;
}
