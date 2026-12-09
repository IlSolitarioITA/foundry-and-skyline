import { GAME_CONFIG } from '../config/gameConfig';

const HALF_WORLD = GAME_CONFIG.world.size * 0.5;
const CELL_SIZE = GAME_CONFIG.world.cellSize;
const GRID_RES = GAME_CONFIG.world.gridResolution;

// --- Deterministic 2D Value Noise & FBM (Zero external dependencies) ---

function hash2D(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return value / norm;
}

function ridgedNoise2D(x: number, z: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, z * freq);
    const r = 1 - Math.abs(n * 2 - 1);
    value += amp * (r * r);
    norm += amp;
    freq *= 2.1;
    amp *= 0.48;
  }
  return value / norm;
}

// --- River Path Geometry ---

/**
 * Coordinata X del centro del fiume per una data Z.
 * Attraversa il lato est della mappa con meandri naturali.
 */
export function getRiverCenterX(z: number): number {
  return (
    44 +
    Math.sin(z * 0.028 + 0.5) * 11.5 +
    Math.cos(z * 0.058 - 0.3) * 4.5
  );
}

/** Semilarghezza del letto del fiume a una data Z. */
export function getRiverHalfWidth(z: number): number {
  return 10.5 + Math.sin(z * 0.045 + 1.2) * 2.2;
}

/** Distanza laterale dal centro del fiume (in metri). */
export function getDistanceToRiver(x: number, z: number): number {
  return Math.abs(x - getRiverCenterX(z));
}

// --- Core Deterministic Heightmap ---

/**
 * Funzione deterministica condivisa tra rendering 3D e logica di gioco.
 * - Ampia vallata pianeggiante centrale (ideale per costruire città e fabbriche)
 * - Colline morbide e pareti rocciose sui bordi (foreste e cave minerarie)
 * - Letto di fiume scavato sul lato est
 */
export function getTerrainHeight(x: number, z: number): number {
  // 1. Maschera della vallata centrale pianeggiante (leggermente spostata a ovest del fiume)
  const vx = (x + 12) / 56;
  const vz = z / 62;
  const valleyDist = Math.sqrt(vx * vx + vz * vz);
  // 0 nella pianura centrale, sale dolcemente verso 1 sui bordi
  const edgeMask = smoothstep(0.58, 1.32, valleyDist);

  // 2. Micro-ondulazione quasi impercettibile nella vallata per evitare effetto "tavola artificiale"
  const plainUndulation = (fbm2D(x * 0.022 + 13.7, z * 0.022 - 7.1, 3) - 0.5) * 0.65;
  const basePlain = 0.55 + plainUndulation * (0.35 + 0.65 * edgeMask);

  // 3. Colline morbide e rilievi perimetrali
  const hillNoise = fbm2D(x * 0.018 + 31.4, z * 0.018 + 19.2, 4);
  const softHills = hillNoise * 13.5 * smoothstep(0.45, 1.18, valleyDist);

  // 4. Creste e pareti rocciose marcate sui bordi estremi (per cave minerarie e cornice alpina)
  const borderDist = Math.max(Math.abs(x), Math.abs(z)) / HALF_WORLD;
  const cliffMask = smoothstep(0.68, 1.0, borderDist);
  const ridge = ridgedNoise2D(x * 0.032 - 5.2, z * 0.032 + 11.8, 3);
  const rockyCliffs = (ridge * 16.0 + hillNoise * 6.5) * cliffMask;

  // Rilievo naturale oltre il fiume a est (sponda panoramica)
  const eastBankMask = smoothstep(60, 92, x);
  const eastHills = (hillNoise * 11.0 + ridge * 5.0) * eastBankMask;

  let height = basePlain + softHills + rockyCliffs + eastHills;

  // 5. Scavo del letto del fiume sul lato est
  const riverDist = getDistanceToRiver(x, z);
  const riverHalfW = getRiverHalfWidth(z);
  const bankOuter = riverHalfW + 14.0;

  if (riverDist < bankOuter) {
    // Profilo del canale: fondo morbido a -4.6m, rive sabbiose che raccordano alla pianura
    const bankT = smoothstep(riverHalfW * 0.35, bankOuter, riverDist);
    const riverBedDetail = (fbm2D(x * 0.08, z * 0.08, 2) - 0.5) * 0.45;
    const targetBed = -4.55 + riverBedDetail;
    height = targetBed * (1 - bankT) + height * bankT;
  }

  return height;
}

/** Normale superficiale approssimata tramite differenze finite centrali. */
export function getTerrainNormal(x: number, z: number, eps = 0.5): [number, number, number] {
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const invLen = 1 / Math.hypot(nx, ny, nz);
  return [nx * invLen, ny * invLen, nz * invLen];
}

/** Pendenza normalizzata: 0 = perfettamente piano, 1 = parete verticale. */
export function getTerrainSlope(x: number, z: number): number {
  const [, ny] = getTerrainNormal(x, z);
  return 1 - Math.max(0, Math.min(1, ny));
}

// --- Logical 2x2m Grid Helpers (100x100 cells) ---

export function isInsideWorld(x: number, z: number): boolean {
  return x >= -HALF_WORLD && x <= HALF_WORLD && z >= -HALF_WORLD && z <= HALF_WORLD;
}

export function worldToGrid(x: number, z: number): { gx: number; gz: number } {
  const gx = Math.max(0, Math.min(GRID_RES - 1, Math.floor((x + HALF_WORLD) / CELL_SIZE)));
  const gz = Math.max(0, Math.min(GRID_RES - 1, Math.floor((z + HALF_WORLD) / CELL_SIZE)));
  return { gx, gz };
}

export function gridToWorld(gx: number, gz: number): { x: number; z: number } {
  return {
    x: -HALF_WORLD + (gx + 0.5) * CELL_SIZE,
    z: -HALF_WORLD + (gz + 0.5) * CELL_SIZE,
  };
}
