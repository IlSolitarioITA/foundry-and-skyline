import {
  BUILDING_DEFS,
  rotationToDelta,
  type BuildingType,
  type GridRotation,
} from '../config/buildings';
import { GAME_CONFIG } from '../config/gameConfig';
import type { RawResourceType, ResourceType } from '../config/resources';
import { getTerrainHeight, getTerrainSlope, gridToWorld } from './terrain';
import type { WorldNode } from './worldNodes';

export const FACTORY_TICK_RATE = 20;
export const FACTORY_FIXED_DT = 1 / FACTORY_TICK_RATE;
const BELT_SPEED_CELLS_PER_SEC = 0.95;

export interface PlacedBuilding {
  id: string;
  type: BuildingType;
  gx: number;
  gz: number;
  x: number;
  y: number;
  z: number;
  rotation: GridRotation;
  extractResource?: RawResourceType;
  nearTrees?: boolean;
  progress: number;
  inputItem: ResourceType | null;
  fuelTimer: number;
  active: boolean;
}

export interface BeltItem {
  id: number;
  resource: ResourceType;
  gx: number;
  gz: number;
  fromGx: number;
  fromGz: number;
  progress: number;
}

export interface PowerStats {
  demandKw: number;
  supplyKw: number;
  efficiency: number;
}

export interface FactorySimulationState {
  buildings: Map<string, PlacedBuilding>;
  beltItems: BeltItem[];
  power: PowerStats;
  nextItemId: number;
}

export interface FactoryTickCallbacks {
  onDeliverToBase: (resource: ResourceType) => void;
  consumeCoalFromGlobal: () => boolean;
}

export interface PlacementValidation {
  valid: boolean;
  reason?: string;
  extractResource?: RawResourceType;
  nearTrees?: boolean;
}

export function cellKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

/** Area occupata dal Deposito Base centrale (x=0, z=0). */
export function isInsideBaseHubFootprint(x: number, z: number): boolean {
  return Math.abs(x) <= 7.2 && Math.abs(z) <= 6.2;
}

/** Controlla se una cella logica rientra nel perimetro di scarico del Deposito Base. */
export function isBaseHubIntake(gx: number, gz: number): boolean {
  const { x, z } = gridToWorld(gx, gz);
  return Math.abs(x) <= 7.6 && Math.abs(z) <= 6.6;
}

export function createFactorySimulation(): FactorySimulationState {
  return {
    buildings: new Map(),
    beltItems: [],
    power: { demandKw: 0, supplyKw: 0, efficiency: 1 },
    nextItemId: 1,
  };
}

/** Trova il giacimento minerale vivo più vicino entro `maxDist` metri. */
export function findNearestMineralNode(
  x: number,
  z: number,
  worldNodes: WorldNode[],
  maxDist = 5.0
): WorldNode | null {
  let best: WorldNode | null = null;
  let bestSq = maxDist * maxDist;

  for (let i = 0; i < worldNodes.length; i++) {
    const n = worldNodes[i];
    if (!n.alive || n.type === 'wood') continue;
    const dx = n.position[0] - x;
    const dz = n.position[2] - z;
    const dSq = dx * dx + dz * dz;
    if (dSq <= bestSq) {
      bestSq = dSq;
      best = n;
    }
  }
  return best;
}

/** Verifica se ci sono alberi vivi entro `maxDist` metri (per la Segheria). */
export function hasTreeNearby(
  x: number,
  z: number,
  worldNodes: WorldNode[],
  maxDist = 7.8
): boolean {
  const maxSq = maxDist * maxDist;
  for (let i = 0; i < worldNodes.length; i++) {
    const n = worldNodes[i];
    if (!n.alive || n.type !== 'wood') continue;
    const dx = n.position[0] - x;
    const dz = n.position[2] - z;
    if (dx * dx + dz * dz <= maxSq) return true;
  }
  return false;
}

/**
 * Validazione pura del piazzamento di un edificio sulla griglia logica 2x2m.
 */
export function validatePlacement(
  type: BuildingType,
  gx: number,
  gz: number,
  buildings: Map<string, PlacedBuilding>,
  worldNodes: WorldNode[]
): PlacementValidation {
  const res = GAME_CONFIG.world.gridResolution;
  if (gx < 2 || gx >= res - 2 || gz < 2 || gz >= res - 2) {
    return { valid: false, reason: 'Fuori dai confini edificabili' };
  }

  if (buildings.has(cellKey(gx, gz))) {
    return { valid: false, reason: 'Cella già occupata' };
  }

  const { x, z } = gridToWorld(gx, gz);
  if (isInsideBaseHubFootprint(x, z)) {
    return { valid: false, reason: 'Area riservata al Deposito Base' };
  }

  const y = getTerrainHeight(x, z);
  if (y < GAME_CONFIG.world.waterLevel + 0.35) {
    return { valid: false, reason: 'Impossibile costruire in acqua' };
  }

  if (getTerrainSlope(x, z) > 0.44) {
    return { valid: false, reason: 'Pendio troppo ripido' };
  }

  if (type === 'miner') {
    const mineral = findNearestMineralNode(x, z, worldNodes, 5.2);
    if (!mineral) {
      return { valid: false, reason: 'Posiziona sopra o vicino a un giacimento minerale' };
    }
    return { valid: true, extractResource: mineral.type };
  }

  if (type === 'sawmill') {
    return { valid: true, nearTrees: hasTreeNearby(x, z, worldNodes, 7.8) };
  }

  return { valid: true };
}

/**
 * Passo di simulazione deterministica a timestep fisso (20 Hz).
 * Gestisce rete elettrica, avanzamento nastri con curve automatiche,
 * estrazione trivelle/segherie, fusione fornaci e scarico nel Deposito Base.
 */
export function tickFactory(
  sim: FactorySimulationState,
  dt: number,
  callbacks: FactoryTickCallbacks
): void {
  // 1. Calcolo rete elettrica (Domanda vs Offerta)
  let demandKw = 0;
  let supplyKw = 0;

  sim.buildings.forEach((b) => {
    const def = BUILDING_DEFS[b.type];
    demandKw += def.powerDrawKw;

    if (b.type === 'solar_panel') {
      b.active = true;
      supplyKw += def.powerGenKw;
    } else if (b.type === 'coal_generator') {
      if (b.fuelTimer <= 0 && callbacks.consumeCoalFromGlobal()) {
        b.fuelTimer += 8.0;
      }
      if (b.fuelTimer > 0) {
        b.fuelTimer = Math.max(0, b.fuelTimer - dt);
        b.active = true;
        supplyKw += def.powerGenKw;
      } else {
        b.active = false;
      }
    }
  });

  const efficiency = demandKw <= 0 ? 1 : Math.min(1, supplyKw / demandKw);
  sim.power.demandKw = demandKw;
  sim.power.supplyKw = supplyKw;
  sim.power.efficiency = efficiency;

  // Mappa celle nastro attualmente occupate (max 1 oggetto per cella)
  const occupiedBeltCells = new Set<string>();
  for (let i = 0; i < sim.beltItems.length; i++) {
    const item = sim.beltItems[i];
    occupiedBeltCells.add(cellKey(item.gx, item.gz));
  }

  const acceptIntoMachine = (target: PlacedBuilding, resource: ResourceType): boolean => {
    if (target.type === 'furnace') {
      if (target.inputItem === null && (resource === 'iron' || resource === 'copper')) {
        target.inputItem = resource;
        target.progress = 0;
        return true;
      }
      return false;
    }
    if (target.type === 'sawmill') {
      if (target.inputItem === null && resource === 'wood') {
        target.inputItem = resource;
        target.progress = 0;
        return true;
      }
      return false;
    }
    if (target.type === 'coal_generator') {
      if (resource === 'coal' && target.fuelTimer < 20) {
        target.fuelTimer += 8.0;
        return true;
      }
      return false;
    }
    return false;
  };

  // 2. Avanzamento oggetti sui nastri trasportatori
  for (let i = sim.beltItems.length - 1; i >= 0; i--) {
    const item = sim.beltItems[i];
    const currentKey = cellKey(item.gx, item.gz);
    const belt = sim.buildings.get(currentKey);

    // Se il nastro sotto l'oggetto è stato demolito, rimuovi l'oggetto
    if (!belt || belt.type !== 'conveyor') {
      occupiedBeltCells.delete(currentKey);
      sim.beltItems.splice(i, 1);
      continue;
    }

    item.progress += BELT_SPEED_CELLS_PER_SEC * dt;
    if (item.progress < 1) continue;

    const [dgx, dgz] = rotationToDelta(belt.rotation);
    const nextGx = item.gx + dgx;
    const nextGz = item.gz + dgz;

    // Scarico automatico nel Deposito Base
    if (isBaseHubIntake(nextGx, nextGz)) {
      callbacks.onDeliverToBase(item.resource);
      occupiedBeltCells.delete(currentKey);
      sim.beltItems.splice(i, 1);
      continue;
    }

    const nextKey = cellKey(nextGx, nextGz);
    const nextBuilding = sim.buildings.get(nextKey);

    if (nextBuilding && nextBuilding.type === 'conveyor') {
      if (!occupiedBeltCells.has(nextKey)) {
        occupiedBeltCells.delete(currentKey);
        item.fromGx = item.gx;
        item.fromGz = item.gz;
        item.gx = nextGx;
        item.gz = nextGz;
        item.progress = 0;
        occupiedBeltCells.add(nextKey);
      } else {
        item.progress = 1;
      }
    } else if (nextBuilding && acceptIntoMachine(nextBuilding, item.resource)) {
      occupiedBeltCells.delete(currentKey);
      sim.beltItems.splice(i, 1);
    } else {
      item.progress = 1;
    }
  }

  // Helper per espellere un prodotto dalla cella di uscita di una macchina
  const tryOutputFromBuilding = (b: PlacedBuilding, resource: ResourceType): boolean => {
    const [dgx, dgz] = rotationToDelta(b.rotation);
    const outGx = b.gx + dgx;
    const outGz = b.gz + dgz;

    if (isBaseHubIntake(outGx, outGz)) {
      callbacks.onDeliverToBase(resource);
      return true;
    }

    const outKey = cellKey(outGx, outGz);
    const target = sim.buildings.get(outKey);
    if (!target) return false;

    if (target.type === 'conveyor') {
      if (occupiedBeltCells.has(outKey)) return false;
      sim.beltItems.push({
        id: sim.nextItemId++,
        resource,
        gx: outGx,
        gz: outGz,
        fromGx: b.gx,
        fromGz: b.gz,
        progress: 0,
      });
      occupiedBeltCells.add(outKey);
      return true;
    }

    return acceptIntoMachine(target, resource);
  };

  // 3. Tick macchinari produttivi (scalati con efficienza rete elettrica)
  const effectiveDt = dt * efficiency;

  sim.buildings.forEach((b) => {
    if (b.type === 'miner') {
      if (!b.extractResource || efficiency <= 0) {
        b.active = false;
        return;
      }
      b.active = true;
      b.progress += effectiveDt;
      if (b.progress >= 2.5) {
        if (tryOutputFromBuilding(b, b.extractResource)) {
          b.progress = 0;
        } else {
          b.progress = 2.5;
        }
      }
      return;
    }

    if (b.type === 'sawmill') {
      if (efficiency <= 0) {
        b.active = false;
        return;
      }
      // Se ha Legno in ingresso, lo trasforma in Assi di Legno (plank)
      if (b.inputItem === 'wood') {
        b.active = true;
        b.progress += effectiveDt;
        if (b.progress >= 2.0) {
          if (tryOutputFromBuilding(b, 'plank')) {
            b.inputItem = null;
            b.progress = 0;
          } else {
            b.progress = 2.0;
          }
        }
      } else if (b.nearTrees) {
        // Se vicino agli alberi, taglia ed espelle Legno automaticamente
        b.active = true;
        b.progress += effectiveDt;
        if (b.progress >= 2.5) {
          if (tryOutputFromBuilding(b, 'wood')) {
            b.progress = 0;
          } else {
            b.progress = 2.5;
          }
        }
      } else {
        b.active = false;
      }
      return;
    }

    if (b.type === 'furnace') {
      if (efficiency <= 0 || !b.inputItem) {
        b.active = false;
        return;
      }
      const outputRes: ResourceType | null =
        b.inputItem === 'iron'
          ? 'iron_ingot'
          : b.inputItem === 'copper'
            ? 'copper_ingot'
            : null;
      if (!outputRes) {
        b.inputItem = null;
        b.active = false;
        return;
      }
      b.active = true;
      b.progress += effectiveDt;
      if (b.progress >= 2.4) {
        if (tryOutputFromBuilding(b, outputRes)) {
          b.inputItem = null;
          b.progress = 0;
        } else {
          b.progress = 2.4;
        }
      }
    }
  });
}
