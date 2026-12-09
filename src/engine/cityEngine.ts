import { BUILDING_DEFS } from '../config/buildings';
import { GAME_MODE_DEFS, type GameMode, type TechId } from '../config/techTree';
import { cellKey, type PlacedBuilding } from './factoryEngine';

export type RoadShape = 'isolated' | 'deadend' | 'straight' | 'corner' | 't_junction' | 'cross';

export interface RoadTileInfo {
  mask: number; // Bitmask: 1=N(-Z), 2=E(+X), 4=S(+Z), 8=W(-X)
  shape: RoadShape;
  rotY: number;
}

export interface CityStats {
  population: number;
  workersRequired: number;
  workersUsed: number;
  happiness: number;
  avgPollution: number;
  taxPer10s: number;
  marketSellBonus: number; // 0 o 0.15 (+15%)
  industrySpeedMultiplier: number; // 1.2 se operai coperti & felicità > 75%
  industryBonusActive: boolean;
  disconnectedHouses: number;
  roadCount: number;
  residentialCount: number;
}

export const INITIAL_CITY_STATS: CityStats = {
  population: 0,
  workersRequired: 0,
  workersUsed: 0,
  happiness: 75,
  avgPollution: 0,
  taxPer10s: 0,
  marketSellBonus: 0,
  industrySpeedMultiplier: 1.0,
  industryBonusActive: false,
  disconnectedHouses: 0,
  roadCount: 0,
  residentialCount: 0,
};

export function isRoadCell(gx: number, gz: number, cellMap: Map<string, PlacedBuilding>): boolean {
  const b = cellMap.get(cellKey(gx, gz));
  return b !== undefined && b.type === 'road';
}

/**
 * Calcola bitmask N/E/S/W e forma auto-tiling per una cella stradale.
 */
export function getRoadTileInfo(
  gx: number,
  gz: number,
  cellMap: Map<string, PlacedBuilding>
): RoadTileInfo {
  const n = isRoadCell(gx, gz - 1, cellMap) ? 1 : 0;
  const e = isRoadCell(gx + 1, gz, cellMap) ? 2 : 0;
  const s = isRoadCell(gx, gz + 1, cellMap) ? 4 : 0;
  const w = isRoadCell(gx - 1, gz, cellMap) ? 8 : 0;
  const mask = n | e | s | w;

  switch (mask) {
    case 0:
      return { mask, shape: 'isolated', rotY: 0 };
    // Vicoli ciechi (apertura verso +Z locale di default)
    case 4:
      return { mask, shape: 'deadend', rotY: 0 };
    case 2:
      return { mask, shape: 'deadend', rotY: Math.PI / 2 };
    case 1:
      return { mask, shape: 'deadend', rotY: Math.PI };
    case 8:
      return { mask, shape: 'deadend', rotY: -Math.PI / 2 };
    // Rettilinei (N-S = 0, E-W = 90°)
    case 5:
      return { mask, shape: 'straight', rotY: 0 };
    case 10:
      return { mask, shape: 'straight', rotY: Math.PI / 2 };
    // Curve a 90°
    case 6: // E + S
      return { mask, shape: 'corner', rotY: 0 };
    case 3: // N + E
      return { mask, shape: 'corner', rotY: Math.PI / 2 };
    case 9: // N + W
      return { mask, shape: 'corner', rotY: Math.PI };
    case 12: // S + W
      return { mask, shape: 'corner', rotY: -Math.PI / 2 };
    // Incroci a T
    case 14: // E + S + W (manca N)
      return { mask, shape: 't_junction', rotY: 0 };
    case 7: // N + E + S (manca W)
      return { mask, shape: 't_junction', rotY: Math.PI / 2 };
    case 11: // N + E + W (manca S)
      return { mask, shape: 't_junction', rotY: Math.PI };
    case 13: // N + S + W (manca E)
      return { mask, shape: 't_junction', rotY: -Math.PI / 2 };
    // Incrocio a 4 vie
    default:
      return { mask, shape: 'cross', rotY: 0 };
  }
}

/** Verifica se un edificio (1x1 o 2x2) tocca almeno una cella stradale lungo il suo perimetro. */
export function isBuildingConnectedToRoad(
  b: PlacedBuilding,
  cellMap: Map<string, PlacedBuilding>
): boolean {
  const fp = BUILDING_DEFS[b.type].footprint;
  for (let dx = 0; dx < fp; dx++) {
    if (isRoadCell(b.gx + dx, b.gz - 1, cellMap)) return true;
    if (isRoadCell(b.gx + dx, b.gz + fp, cellMap)) return true;
  }
  for (let dz = 0; dz < fp; dz++) {
    if (isRoadCell(b.gx - 1, b.gz + dz, cellMap)) return true;
    if (isRoadCell(b.gx + fp, b.gz + dz, cellMap)) return true;
  }
  return false;
}

/**
 * Calcola tutti i parametri urbani: popolazione, operai, felicità, inquinamento,
 * tasse periodiche, bonus mercato e moltiplicatore efficienza industriale.
 */
export function computeCityStats(
  uniqueBuildings: PlacedBuilding[],
  cellMap: Map<string, PlacedBuilding>,
  powerEfficiency: number,
  gameMode: GameMode = 'classic',
  unlockedTechs: TechId[] = []
): CityStats {
  const modeCfg = GAME_MODE_DEFS[gameMode];
  const hasCleanEnergy = unlockedTechs.includes('clean_energy');
  const hasModernUrbanism = unlockedTechs.includes('modern_urbanism');
  const hasEfficientMetropolis = unlockedTechs.includes('efficient_metropolis');
  const popMult = hasModernUrbanism ? 1.25 : 1.0;
  const taxTechMult = (hasModernUrbanism ? 1.2 : 1.0) * (hasEfficientMetropolis ? 1.25 : 1.0);
  const metropolisHapBonus = hasEfficientMetropolis ? 10 : 0;

  let population = 0;
  let workersRequired = 0;
  let roadCount = 0;
  let residentialCount = 0;
  let disconnectedHouses = 0;
  let marketCount = 0;

  const polluters: PlacedBuilding[] = [];
  const parks: PlacedBuilding[] = [];
  const markets: PlacedBuilding[] = [];
  const residentials: PlacedBuilding[] = [];

  for (let i = 0; i < uniqueBuildings.length; i++) {
    const b = uniqueBuildings[i];
    const def = BUILDING_DEFS[b.type];
    workersRequired += def.workersRequired;

    if (b.type === 'road') {
      roadCount++;
    } else if (b.type === 'house_small' || b.type === 'apartment') {
      residentials.push(b);
      residentialCount++;
      population += Math.round(def.residentsCapacity * popMult);
    } else if (b.type === 'park') {
      parks.push(b);
    } else if (b.type === 'market') {
      markets.push(b);
      marketCount++;
    }

    if (def.pollutionAmount > 0) {
      polluters.push(b);
    }
  }

  let totalHappiness = 0;
  let totalPollution = 0;
  let totalTaxPer10s = 0;

  for (let i = 0; i < residentials.length; i++) {
    const h = residentials[i];
    const def = BUILDING_DEFS[h.type];
    const connected = isBuildingConnectedToRoad(h, cellMap);
    h.connectedToRoad = connected;
    if (!connected) disconnectedHouses++;

    // Calcolo inquinamento locale dalle industrie vicine (scalato per Modalità & Energia Pulita)
    let localPollution = 0;
    for (let p = 0; p < polluters.length; p++) {
      const src = polluters[p];
      const srcDef = BUILDING_DEFS[src.type];
      const dist = Math.hypot(h.x - src.x, h.z - src.z);
      if (dist < srcDef.pollutionRadius) {
        let amt = srcDef.pollutionAmount * modeCfg.pollutionMultiplier;
        if (hasCleanEnergy && src.type === 'furnace') amt *= 0.75;
        localPollution += amt * (1 - dist / srcDef.pollutionRadius);
      }
    }

    // Calcolo mitigazione inquinamento e bonus felicità dai Parchi Urbani (raggio 22m)
    let localParkBonus = 0;
    for (let k = 0; k < parks.length; k++) {
      const pk = parks[k];
      const dist = Math.hypot(h.x - pk.x, h.z - pk.z);
      if (dist < 22) {
        const weight = 1 - dist / 22;
        localPollution = Math.max(0, localPollution - 18 * weight);
        localParkBonus += 16 * weight;
      }
    }

    // Bonus fiscale dai Mercati vicini (raggio 24m)
    let nearMarket = false;
    for (let m = 0; m < markets.length; m++) {
      const mk = markets[m];
      if (Math.hypot(h.x - mk.x, h.z - mk.z) < 24) {
        nearMarket = true;
        break;
      }
    }

    const roadPenalty = connected ? 0 : 18;
    const powerPenalty =
      powerEfficiency < 0.99 ? (1 - powerEfficiency) * 20 * modeCfg.powerDeficitPenalty : 0;
    const marketHapBonus = nearMarket ? 8 : 0;

    const houseHappiness = Math.max(
      15,
      Math.min(
        100,
        74 +
          localParkBonus +
          marketHapBonus +
          metropolisHapBonus -
          localPollution -
          roadPenalty -
          powerPenalty
      )
    );

    totalHappiness += houseHappiness;
    totalPollution += localPollution;

    // Tasse: dimezzate se scollegate dalla strada, +35% se vicino a un Mercato, +20% Urbanistica Moderna
    let tax = def.baseTaxPer10s * taxTechMult * modeCfg.incomeMultiplier;
    if (!connected) tax *= 0.5;
    if (nearMarket) tax *= 1.35;
    tax *= 0.7 + (houseHappiness / 100) * 0.4;
    totalTaxPer10s += tax;
  }

  const happiness =
    residentialCount > 0 ? Math.round(totalHappiness / residentialCount) : 75;
  const avgPollution =
    residentialCount > 0 ? Math.round(totalPollution / residentialCount) : 0;
  const workersUsed = Math.min(population, workersRequired);

  const industryBonusActive =
    workersRequired > 0 && population >= workersRequired && happiness > 75;

  let industrySpeedMultiplier = 1.0;
  if (industryBonusActive) {
    industrySpeedMultiplier = 1.2; // +20% velocità industriale!
  } else if (workersRequired > 0 && population > 0 && population < workersRequired) {
    industrySpeedMultiplier = 0.8 + 0.2 * (population / workersRequired);
  }

  return {
    population,
    workersRequired,
    workersUsed,
    happiness,
    avgPollution,
    taxPer10s: Math.round(totalTaxPer10s),
    marketSellBonus: marketCount > 0 ? 0.15 : 0,
    industrySpeedMultiplier,
    industryBonusActive,
    disconnectedHouses,
    roadCount,
    residentialCount,
  };
}
