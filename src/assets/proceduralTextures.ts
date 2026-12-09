import * as THREE from 'three';

export type ProceduralMaterialKind =
  | 'grass'
  | 'dirt'
  | 'rock'
  | 'sand'
  | 'asphalt'
  | 'foliage'
  | 'corrugated_metal'
  | 'brushed_steel'
  | 'concrete'
  | 'solar_pv'
  | 'roof_tiles';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const TEX_SIZE = 512;
const textureCache = new Map<ProceduralMaterialKind, PBRTextureSet>();
let cachedWaterNormal: THREE.CanvasTexture | null = null;
let maxHardwareAnisotropy = 16;

/** Sincronizza l'anisotropia massima hardware dal renderer WebGL (fino a 16x). */
export function setTextureMaxAnisotropy(maxAniso: number): void {
  maxHardwareAnisotropy = Math.max(1, Math.min(16, Math.floor(maxAniso)));
  textureCache.forEach((set) => {
    set.map.anisotropy = maxHardwareAnisotropy;
    set.normalMap.anisotropy = maxHardwareAnisotropy;
    set.roughnessMap.anisotropy = maxHardwareAnisotropy;
  });
  if (cachedWaterNormal) {
    cachedWaterNormal.anisotropy = maxHardwareAnisotropy;
  }
}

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
    amp *= 0.48;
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
  tex.anisotropy = maxHardwareAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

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
  let normalStrength = 1.4;

  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const pIdx = y * TEX_SIZE + x;
      const idx = pIdx * 4;

      let r = 128;
      let g = 128;
      let b = 128;
      let rough = 0.9;
      let h = 0.5;

      if (kind === 'grass') {
        const macro = periodicFbm(u, v, 6, 4, 11);
        const blades = periodicFbm(u, v, 64, 3, 29);
        const micro = periodicNoise(u, v, 192, 53);
        const dryPatch = Math.max(0, macro - 0.6) * 1.25;

        r = 68 + macro * 24 + blades * 16 + dryPatch * 28;
        g = 108 + macro * 32 + blades * 22 - dryPatch * 10;
        b = 48 + macro * 14 + micro * 10;

        h = macro * 0.25 + blades * 0.45 + micro * 0.3;
        rough = 0.9 + (1 - blades) * 0.08;
        normalStrength = 1.45;
      } else if (kind === 'foliage') {
        // Aghi e foglie opache con variazione naturale (zero puntini speculari)
        const cluster = periodicFbm(u, v, 10, 4, 601);
        const needles = periodicFbm(u * 2, v, 32, 3, 631);
        const fine = periodicNoise(u, v, 96, 661);

        r = 165 + cluster * 38 + (needles - 0.5) * 24;
        g = 186 + cluster * 40 + (needles - 0.5) * 26;
        b = 158 + cluster * 28 + (fine - 0.5) * 16;

        h = cluster * 0.45 + needles * 0.4 + fine * 0.15;
        rough = 0.91 + (1 - cluster) * 0.07;
        normalStrength = 0.85;
      } else if (kind === 'dirt') {
        const macro = periodicFbm(u, v, 8, 4, 101);
        const clods = periodicFbm(u, v, 32, 3, 137);
        const grit = periodicNoise(u, v, 128, 173);

        r = 104 + macro * 30 + clods * 16 - (1 - grit) * 8;
        g = 80 + macro * 24 + clods * 12 - (1 - grit) * 7;
        b = 58 + macro * 16 + clods * 9;

        h = macro * 0.38 + clods * 0.42 + grit * 0.2;
        rough = 0.89 + (1 - clods) * 0.09;
        normalStrength = 2.0;
      } else if (kind === 'rock') {
        const strata = periodicFbm(u * 0.6, v * 1.4, 8, 4, 211);
        const cracks = periodicRidged(u, v, 10, 4, 241);
        const grain = periodicNoise(u, v, 96, 277);

        const base = 88 + strata * 38 + cracks * 24 + (grain - 0.5) * 14;
        r = base * 1.01;
        g = base * 0.99;
        b = base * 0.96;

        h = strata * 0.35 + cracks * 0.52 + grain * 0.13;
        rough = 0.78 + (1 - cracks) * 0.2;
        normalStrength = 3.2;
      } else if (kind === 'sand') {
        const ripple = Math.sin((u * 10 + periodicFbm(u, v, 6, 3, 311) * 1.5) * Math.PI * 2) * 0.5 + 0.5;
        const drift = periodicFbm(u, v, 8, 3, 349);
        const grain = periodicNoise(u, v, 128, 383);

        r = 178 + drift * 20 + ripple * 9 + (grain - 0.5) * 12;
        g = 158 + drift * 18 + ripple * 8 + (grain - 0.5) * 10;
        b = 124 + drift * 14 + ripple * 6 + (grain - 0.5) * 8;

        h = ripple * 0.42 + drift * 0.33 + grain * 0.25;
        rough = 0.86 + grain * 0.1;
        normalStrength = 1.4;
      } else if (kind === 'asphalt') {
        const wear = periodicFbm(u, v, 6, 3, 409);
        const aggregate = periodicNoise(u, v, 128, 439);
        const fine = periodicNoise(u, v, 256, 463);

        const tone = 50 + wear * 12 + (aggregate - 0.5) * 12 + (fine - 0.5) * 7;
        r = tone;
        g = tone * 1.01;
        b = tone * 1.03;

        h = wear * 0.2 + aggregate * 0.45 + fine * 0.35;
        rough = 0.86 + (1 - wear) * 0.08;
        normalStrength = 0.9;
      } else if (kind === 'solar_pv') {
        // Celle fotovoltaiche blu scuro/nero lucido con griglia argento-bianca netta
        const cellsX = 6;
        const cellsY = 6;
        const fx = (u * cellsX) % 1;
        const fy = (v * cellsY) % 1;
        const borderX = Math.min(fx, 1 - fx);
        const borderY = Math.min(fy, 1 - fy);
        const isGridLine = borderX < 0.032 || borderY < 0.032;
        const isSubFinger = Math.min((fx * 4) % 1, 1 - ((fx * 4) % 1)) < 0.02;

        if (isGridLine) {
          r = 218;
          g = 228;
          b = 240;
          h = 0.65;
          rough = 0.25;
        } else if (isSubFinger) {
          r = 48;
          g = 86;
          b = 142;
          h = 0.52;
          rough = 0.16;
        } else {
          const cellShade = periodicNoise(Math.floor(u * cellsX) / cellsX, Math.floor(v * cellsY) / cellsY, 8, 901);
          r = 12 + cellShade * 10;
          g = 32 + cellShade * 18;
          b = 72 + cellShade * 28;
          h = 0.48;
          rough = 0.14;
        }
        normalStrength = 0.35;
      } else if (kind === 'roof_tiles') {
        // Tegole in terracotta con filari orizzontali e ondulazioni curve
        const cols = 10;
        const rows = 8;
        const rowIdx = Math.floor(v * rows);
        const uOff = (u * cols + (rowIdx % 2) * 0.5) % 1;
        const vOff = (v * rows) % 1;
        const arch = Math.sin(uOff * Math.PI);
        const tileVar = periodicNoise(Math.floor(u * cols) / cols, rowIdx / rows, 16, 947);
        const shadowLip = vOff < 0.14 ? 0.72 : 1.0;

        r = (158 + tileVar * 28 + arch * 16) * shadowLip;
        g = (72 + tileVar * 16 + arch * 10) * shadowLip;
        b = (50 + tileVar * 12 + arch * 6) * shadowLip;

        h = arch * 0.65 + (1 - vOff) * 0.35;
        rough = 0.82 + (1 - arch) * 0.1;
        normalStrength = 2.2;
      } else if (kind === 'corrugated_metal') {
        // Lamiera grecata industriale pulita per container
        const rib = Math.sin(u * 22 * Math.PI * 2) * 0.5 + 0.5;
        const ribSharp = Math.pow(rib, 0.75);
        const subtleBrush = periodicFbm(u, v * 4, 12, 2, 709);

        const shade = 205 + ribSharp * 32 + (subtleBrush - 0.5) * 14;
        r = shade;
        g = shade;
        b = shade;

        h = ribSharp * 0.88 + subtleBrush * 0.12;
        rough = 0.52 + (1 - ribSharp) * 0.12;
        normalStrength = 1.8;
      } else if (kind === 'brushed_steel') {
        // Acciaio spazzolato pulito per pilastri, macchinari e tettoie
        const streak = periodicFbm(u * 0.5, v * 8, 16, 3, 751);
        const micro = periodicNoise(u, v * 4, 128, 787);

        const shade = 212 + (streak - 0.5) * 22 + (micro - 0.5) * 10;
        r = shade;
        g = shade;
        b = shade * 1.01;

        h = streak * 0.7 + micro * 0.3;
        rough = 0.38 + (1 - streak) * 0.12;
        normalStrength = 0.65;
      } else {
        // concrete: cemento liscio architettonico con sottile grana e fughe
        const mottling = periodicFbm(u, v, 6, 3, 811);
        const fine = periodicNoise(u, v, 128, 839);
        const seamU = Math.min(u * 2 % 1, 1 - (u * 2 % 1));
        const seamV = Math.min(v * 2 % 1, 1 - (v * 2 % 1));
        const seam = seamU < 0.008 || seamV < 0.008 ? 0.18 : 0;

        const tone = 196 + (mottling - 0.5) * 24 + (fine - 0.5) * 10 - seam * 55;
        r = tone;
        g = tone * 0.99;
        b = tone * 0.97;

        h = 0.5 + (mottling - 0.5) * 0.25 + (fine - 0.5) * 0.15 - seam;
        rough = 0.86 + fine * 0.09;
        normalStrength = 0.9;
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

  const normalCanvas = buildNormalCanvasFromHeight(heightField, 2.0);
  cachedWaterNormal = configureTexture(normalCanvas, false, 10);
  return cachedWaterNormal;
}
