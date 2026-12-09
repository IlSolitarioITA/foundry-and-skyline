import { isRoadCell } from './cityEngine';
import type { PlacedBuilding } from './factoryEngine';
import { getTerrainHeight, gridToWorld } from './terrain';

export const MAX_TRAFFIC_VEHICLES = 40;
const LANE_OFFSET = 0.42;

const CAR_PALETTE = ['#e2e8f0', '#38bdf8', '#f43f5e', '#f59e0b', '#10b981', '#a855f7', '#64748b'];
const TRUCK_PALETTE = ['#f8fafc', '#fb923c', '#0ea5e9', '#eab308'];

export interface TrafficVehicle {
  id: number;
  kind: 'car' | 'truck';
  color: string;
  gx: number;
  gz: number;
  fromGx: number;
  fromGz: number;
  toGx: number;
  toGz: number;
  progress: number;
  speed: number;
  wx: number;
  wy: number;
  wz: number;
  yaw: number;
}

export interface TrafficSimulationState {
  vehicles: TrafficVehicle[];
  nextVehicleId: number;
}

export function createTrafficSimulation(): TrafficSimulationState {
  return {
    vehicles: [],
    nextVehicleId: 1,
  };
}

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, -1], // N
  [1, 0], // E
  [0, 1], // S
  [-1, 0], // W
];

function getRoadNeighbors(
  gx: number,
  gz: number,
  cellMap: Map<string, PlacedBuilding>
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < DIRS.length; i++) {
    const nx = gx + DIRS[i][0];
    const nz = gz + DIRS[i][1];
    if (isRoadCell(nx, nz, cellMap)) {
      out.push([nx, nz]);
    }
  }
  return out;
}

function chooseNextCell(
  gx: number,
  gz: number,
  fromGx: number,
  fromGz: number,
  cellMap: Map<string, PlacedBuilding>
): [number, number] | null {
  const neighbors = getRoadNeighbors(gx, gz, cellMap);
  if (neighbors.length === 0) return null;
  if (neighbors.length === 1) return neighbors[0];

  // Evita inversione a U se ci sono altre uscite
  const forwardOptions = neighbors.filter(([nx, nz]) => nx !== fromGx || nz !== fromGz);
  const pool = forwardOptions.length > 0 ? forwardOptions : neighbors;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Aggiorna la simulazione del traffico autonomo sulle celle `road` esistenti.
 * Gestisce spawn proporzionale a case/strade, corsia destra, curve morbide e distanziamento.
 */
export function tickTraffic(
  traffic: TrafficSimulationState,
  dt: number,
  cellMap: Map<string, PlacedBuilding>,
  roadCells: PlacedBuilding[],
  residentialCount: number
): void {
  if (roadCells.length < 2) {
    if (traffic.vehicles.length > 0) traffic.vehicles.length = 0;
    return;
  }

  // Target veicoli proporzionale a strade e case (max 40)
  const desiredCount = Math.min(
    MAX_TRAFFIC_VEHICLES,
    Math.min(roadCells.length, Math.max(1, Math.floor(roadCells.length / 3) + residentialCount * 2))
  );

  // Spawn nuovi veicoli se sotto il target
  if (traffic.vehicles.length < desiredCount) {
    const spawnRoad = roadCells[Math.floor(Math.random() * roadCells.length)];
    const neighbors = getRoadNeighbors(spawnRoad.gx, spawnRoad.gz, cellMap);
    if (neighbors.length > 0) {
      const [toGx, toGz] = neighbors[Math.floor(Math.random() * neighbors.length)];
      const isTruck = Math.random() < 0.28;
      const palette = isTruck ? TRUCK_PALETTE : CAR_PALETTE;
      const center = gridToWorld(spawnRoad.gx, spawnRoad.gz);

      traffic.vehicles.push({
        id: traffic.nextVehicleId++,
        kind: isTruck ? 'truck' : 'car',
        color: palette[Math.floor(Math.random() * palette.length)],
        gx: spawnRoad.gx,
        gz: spawnRoad.gz,
        fromGx: spawnRoad.gx - (toGx - spawnRoad.gx),
        fromGz: spawnRoad.gz - (toGz - spawnRoad.gz),
        toGx,
        toGz,
        progress: Math.random() * 0.5,
        speed: isTruck ? 1.55 + Math.random() * 0.35 : 2.1 + Math.random() * 0.55,
        wx: center.x,
        wy: getTerrainHeight(center.x, center.z) + 0.12,
        wz: center.z,
        yaw: 0,
      });
    }
  } else if (traffic.vehicles.length > desiredCount) {
    traffic.vehicles.pop();
  }

  // Avanzamento veicoli con controllo anti-collisione davanti
  for (let i = traffic.vehicles.length - 1; i >= 0; i--) {
    const v = traffic.vehicles[i];

    // Se la strada sotto il veicolo è stata demolita, rimuovi il veicolo
    if (!isRoadCell(v.gx, v.gz, cellMap)) {
      traffic.vehicles.splice(i, 1);
      continue;
    }

    // Controllo veicolo davanti nella stessa corsia/direzione
    let blocked = false;
    for (let j = 0; j < traffic.vehicles.length; j++) {
      if (i === j) continue;
      const other = traffic.vehicles[j];
      const sameDir = other.toGx - other.gx === v.toGx - v.gx && other.toGz - other.gz === v.toGz - v.gz;
      if (!sameDir) continue;

      if (other.gx === v.gx && other.gz === v.gz && other.progress > v.progress && other.progress - v.progress < 0.52) {
        blocked = true;
        break;
      }
      if (other.gx === v.toGx && other.gz === v.toGz && v.progress > 0.55 && other.progress < 0.45) {
        blocked = true;
        break;
      }
    }

    const effSpeed = blocked ? 0 : v.speed;
    v.progress += effSpeed * dt;

    if (v.progress >= 1) {
      v.progress -= 1;
      const prevGx = v.gx;
      const prevGz = v.gz;

      if (isRoadCell(v.toGx, v.toGz, cellMap)) {
        v.fromGx = prevGx;
        v.fromGz = prevGz;
        v.gx = v.toGx;
        v.gz = v.toGz;
        const next = chooseNextCell(v.gx, v.gz, v.fromGx, v.fromGz, cellMap);
        if (next) {
          v.toGx = next[0];
          v.toGz = next[1];
        } else {
          traffic.vehicles.splice(i, 1);
          continue;
        }
      } else {
        const next = chooseNextCell(v.gx, v.gz, v.fromGx, v.fromGz, cellMap);
        if (next) {
          v.toGx = next[0];
          v.toGz = next[1];
        } else {
          traffic.vehicles.splice(i, 1);
          continue;
        }
      }
    }

    // Calcolo posizione interpolata lungo curva morbida con offset corsia destra
    const curW = gridToWorld(v.gx, v.gz);
    const fromW = gridToWorld(v.fromGx, v.fromGz);
    const toW = gridToWorld(v.toGx, v.toGz);

    // Vettore direzione ingresso e uscita (per offset corsia destra: right = (-dz, dx))
    const inDx = Math.sign(v.gx - v.fromGx);
    const inDz = Math.sign(v.gz - v.fromGz);
    const outDx = Math.sign(v.toGx - v.gx);
    const outDz = Math.sign(v.toGz - v.gz);

    const p0x = (fromW.x + curW.x) * 0.5 + -inDz * LANE_OFFSET;
    const p0z = (fromW.z + curW.z) * 0.5 + inDx * LANE_OFFSET;

    const p2x = (curW.x + toW.x) * 0.5 + -outDz * LANE_OFFSET;
    const p2z = (curW.z + toW.z) * 0.5 + outDx * LANE_OFFSET;

    const avgRightX = (-inDz + -outDz) * 0.5;
    const avgRightZ = (inDx + outDx) * 0.5;
    const p1x = curW.x + avgRightX * LANE_OFFSET;
    const p1z = curW.z + avgRightZ * LANE_OFFSET;

    const t = Math.max(0, Math.min(1, v.progress));
    const inv = 1 - t;

    const wx = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
    const wz = inv * inv * p0z + 2 * inv * t * p1z + t * t * p2z;

    // Tangente analitica della curva di Bézier per yaw fluido
    const tx = 2 * inv * (p1x - p0x) + 2 * t * (p2x - p1x);
    const tz = 2 * inv * (p1z - p0z) + 2 * t * (p2z - p1z);

    v.wx = wx;
    v.wz = wz;
    v.wy = getTerrainHeight(wx, wz) + 0.14;
    if (tx * tx + tz * tz > 0.0001) {
      v.yaw = Math.atan2(tx, tz);
    }
  }
}
