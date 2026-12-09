import { create } from 'zustand';
import {
  BUILDING_DEFS,
  type BuildingCategory,
  type BuildingType,
  type GridRotation,
} from '../config/buildings';
import {
  INITIAL_CITY_STATS,
  computeCityStats,
  type CityStats,
} from '../engine/cityEngine';
import {
  cellKey,
  createFactorySimulation,
  getBuildingWorldCenter,
  validatePlacement,
  type BeltItem,
  type PlacedBuilding,
} from '../engine/factoryEngine';
import { audioEngine } from '../engine/audioEngine';
import { getTerrainHeight } from '../engine/terrain';
import {
  emitAlertToast,
  emitFloatingPopup,
  emitFractureBurst,
  emitHarvestBurst,
  markBuildingSpawned,
} from './harvestFeedback';
import { useGameStore } from './useGameStore';

/**
 * Stato mutabile della simulazione industriale, cittadina e traffico.
 * Aggiornato in `useFrame` senza invocare `setState` ad alta frequenza (Regola 1).
 */
export const factorySim = createFactorySimulation();

let nextBuildingId = 1;

interface BuildState {
  buildBarOpen: boolean;
  activeCategory: BuildingCategory;
  selectedBuilding: BuildingType | null;
  demolishMode: boolean;
  demolishSelectionCount: number;
  rotation: GridRotation;
  buildingsVersion: number;

  powerDemandKw: number;
  powerSupplyKw: number;
  powerEfficiency: number;
  cityStats: CityStats;

  toggleBuildBar: () => void;
  setActiveCategory: (category: BuildingCategory) => void;
  selectBuilding: (type: BuildingType | null) => void;
  toggleDemolishMode: () => void;
  cancelBuildMode: () => void;
  rotateClockwise: () => void;
  setRotation: (rotation: GridRotation) => void;

  placeBuilding: (
    type: BuildingType,
    gx: number,
    gz: number,
    rotation: GridRotation,
    silentError?: boolean
  ) => boolean;
  demolishAt: (gx: number, gz: number) => boolean;
  demolishArea: (gx1: number, gz1: number, gx2: number, gz2: number) => number;
  setDemolishSelectionCount: (count: number) => void;
  syncSimulationStats: () => void;
  resetAndHydrateFactory: (buildings: PlacedBuilding[], beltItems: BeltItem[]) => void;
}

export const useBuildStore = create<BuildState>((set, get) => ({
  buildBarOpen: true,
  activeCategory: 'industry',
  selectedBuilding: null,
  demolishMode: false,
  demolishSelectionCount: 0,
  rotation: 0,
  buildingsVersion: 0,

  powerDemandKw: 0,
  powerSupplyKw: 0,
  powerEfficiency: 1,
  cityStats: { ...INITIAL_CITY_STATS },

  toggleBuildBar: () =>
    set((state) => {
      if (state.buildBarOpen) {
        return {
          buildBarOpen: false,
          selectedBuilding: null,
          demolishMode: false,
        };
      }
      return { buildBarOpen: true };
    }),

  setActiveCategory: (activeCategory) =>
    set({
      activeCategory,
      buildBarOpen: true,
      selectedBuilding: null,
      demolishMode: false,
    }),

  selectBuilding: (type) =>
    set((state) => ({
      buildBarOpen: true,
      activeCategory: type ? BUILDING_DEFS[type].category : state.activeCategory,
      selectedBuilding: type,
      demolishMode: false,
    })),

  toggleDemolishMode: () =>
    set((state) => ({
      buildBarOpen: true,
      demolishMode: !state.demolishMode,
      selectedBuilding: null,
    })),

  cancelBuildMode: () =>
    set({
      selectedBuilding: null,
      demolishMode: false,
      demolishSelectionCount: 0,
    }),

  rotateClockwise: () =>
    set((state) => ({
      rotation: (((state.rotation + 90) % 360) as GridRotation),
    })),

  setRotation: (rotation) => set({ rotation }),

  placeBuilding: (type, gx, gz, rotation, silentError = false) => {
    const game = useGameStore.getState();
    const validation = validatePlacement(
      type,
      gx,
      gz,
      factorySim.buildings,
      game.worldNodes,
      game.unlockedTechs
    );

    if (!validation.valid) {
      if (!silentError && validation.reason) {
        emitAlertToast(validation.reason, 'warning');
      }
      return false;
    }

    const def = BUILDING_DEFS[type];
    if (!game.spendCost(def.cost)) {
      if (!silentError) {
        emitAlertToast(`Risorse o fondi insufficienti per ${def.name}`, 'warning');
      }
      return false;
    }

    const fp = def.footprint;
    const center = getBuildingWorldCenter(gx, gz, fp);
    const y = getTerrainHeight(center.x, center.z);

    const placed: PlacedBuilding = {
      id: `bld-${nextBuildingId++}`,
      type,
      gx,
      gz,
      footprint: fp,
      x: center.x,
      y,
      z: center.z,
      rotation,
      extractResource: validation.extractResource,
      nearTrees: validation.nearTrees,
      connectedToRoad: true,
      progress: 0,
      inputItem: null,
      fuelTimer: type === 'coal_generator' ? 8.0 : 0,
      active: type === 'solar_panel' || type === 'coal_generator',
    };

    for (let dx = 0; dx < fp; dx++) {
      for (let dz = 0; dz < fp; dz++) {
        factorySim.buildings.set(cellKey(gx + dx, gz + dz), placed);
      }
    }
    factorySim.uniqueBuildings.push(placed);
    markBuildingSpawned(placed.id);
    audioEngine.playBuildPlace();
    emitHarvestBurst({
      x: center.x,
      y: y + 0.18,
      z: center.z,
      color: '#a39684',
      count: fp === 2 ? 10 : 5,
    });
    factorySim.city = computeCityStats(
      factorySim.uniqueBuildings,
      factorySim.buildings,
      factorySim.power.efficiency,
      game.gameMode,
      game.unlockedTechs
    );

    set((state) => ({
      buildingsVersion: state.buildingsVersion + 1,
      cityStats: { ...factorySim.city },
    }));
    return true;
  },

  demolishAt: (gx, gz) => {
    const existing = factorySim.buildings.get(cellKey(gx, gz));
    if (!existing) return false;

    const def = BUILDING_DEFS[existing.type];
    for (let dx = 0; dx < existing.footprint; dx++) {
      for (let dz = 0; dz < existing.footprint; dz++) {
        factorySim.buildings.delete(cellKey(existing.gx + dx, existing.gz + dz));
      }
    }
    const uIdx = factorySim.uniqueBuildings.findIndex((b) => b.id === existing.id);
    if (uIdx !== -1) factorySim.uniqueBuildings.splice(uIdx, 1);

    const game = useGameStore.getState();
    game.refundCost(def.cost);
    audioEngine.playDemolish();
    emitFractureBurst({
      x: existing.x,
      y: existing.y + 0.65,
      z: existing.z,
      color: '#7f8a98',
      count: existing.footprint === 2 ? 12 : 7,
      spread: existing.footprint === 2 ? 1.35 : 0.95,
    });
    emitHarvestBurst({
      x: existing.x,
      y: existing.y + 0.35,
      z: existing.z,
      color: '#9c9284',
      count: existing.footprint === 2 ? 12 : 6,
    });
    factorySim.city = computeCityStats(
      factorySim.uniqueBuildings,
      factorySim.buildings,
      factorySim.power.efficiency,
      game.gameMode,
      game.unlockedTechs
    );

    set((state) => ({
      buildingsVersion: state.buildingsVersion + 1,
      cityStats: { ...factorySim.city },
    }));
    emitFloatingPopup(`Demolito ${def.shortName} (100% rimborsato)`, '#38bdf8');
    return true;
  },

  demolishArea: (gx1, gz1, gx2, gz2) => {
    const minGx = Math.min(gx1, gx2);
    const maxGx = Math.max(gx1, gx2);
    const minGz = Math.min(gz1, gz2);
    const maxGz = Math.max(gz1, gz2);

    const uniqueTargets = new Set<PlacedBuilding>();
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const b = factorySim.buildings.get(cellKey(gx, gz));
        if (b) uniqueTargets.add(b);
      }
    }

    if (uniqueTargets.size === 0) return 0;

    const game = useGameStore.getState();
    let fxCount = 0;

    uniqueTargets.forEach((existing) => {
      const def = BUILDING_DEFS[existing.type];
      for (let dx = 0; dx < existing.footprint; dx++) {
        for (let dz = 0; dz < existing.footprint; dz++) {
          factorySim.buildings.delete(cellKey(existing.gx + dx, existing.gz + dz));
        }
      }
      const uIdx = factorySim.uniqueBuildings.findIndex((b) => b.id === existing.id);
      if (uIdx !== -1) factorySim.uniqueBuildings.splice(uIdx, 1);

      game.refundCost(def.cost);

      if (fxCount < 6) {
        fxCount++;
        emitFractureBurst({
          x: existing.x,
          y: existing.y + 0.6,
          z: existing.z,
          color: '#7f8a98',
          count: 5,
          spread: 1.0,
        });
      }
    });

    audioEngine.playDemolish();
    factorySim.city = computeCityStats(
      factorySim.uniqueBuildings,
      factorySim.buildings,
      factorySim.power.efficiency,
      game.gameMode,
      game.unlockedTechs
    );

    set((state) => ({
      buildingsVersion: state.buildingsVersion + 1,
      cityStats: { ...factorySim.city },
      demolishSelectionCount: 0,
    }));

    const count = uniqueTargets.size;
    emitFloatingPopup(
      count === 1
        ? `Demolito 1 edificio (100% rimborsato)`
        : `Demoliti ${count} edifici (100% rimborsati)`,
      '#38bdf8'
    );
    return count;
  },

  setDemolishSelectionCount: (count) =>
    set((state) =>
      state.demolishSelectionCount === count ? state : { demolishSelectionCount: count }
    ),

  syncSimulationStats: () => {
    const { demandKw, supplyKw, efficiency } = factorySim.power;
    const city = factorySim.city;
    const state = get();

    const powerChanged =
      state.powerDemandKw !== demandKw ||
      state.powerSupplyKw !== supplyKw ||
      Math.abs(state.powerEfficiency - efficiency) > 0.01;

    const cityChanged =
      state.cityStats.population !== city.population ||
      state.cityStats.workersRequired !== city.workersRequired ||
      state.cityStats.happiness !== city.happiness ||
      state.cityStats.taxPer10s !== city.taxPer10s ||
      state.cityStats.marketSellBonus !== city.marketSellBonus ||
      state.cityStats.disconnectedHouses !== city.disconnectedHouses ||
      state.cityStats.industryBonusActive !== city.industryBonusActive;

    if (powerChanged || cityChanged) {
      set({
        powerDemandKw: demandKw,
        powerSupplyKw: supplyKw,
        powerEfficiency: efficiency,
        cityStats: { ...city },
      });
    }
  },

  resetAndHydrateFactory: (buildings, beltItems) => {
    // Pulizia totale di edifici, nastri, traffico e timer (zero residui tra slot)
    factorySim.buildings.clear();
    factorySim.uniqueBuildings.length = 0;
    factorySim.beltItems.length = 0;
    factorySim.traffic.vehicles.length = 0;
    factorySim.taxTimer = 0;
    factorySim.cityRecomputeTimer = 0;
    factorySim.power = { demandKw: 0, supplyKw: 0, efficiency: 1 };

    let maxBuildingNum = 0;
    for (let i = 0; i < buildings.length; i++) {
      const b: PlacedBuilding = { ...buildings[i] };
      const numMatch = Number(b.id.replace('bld-', ''));
      if (!Number.isNaN(numMatch) && numMatch > maxBuildingNum) {
        maxBuildingNum = numMatch;
      }
      for (let dx = 0; dx < b.footprint; dx++) {
        for (let dz = 0; dz < b.footprint; dz++) {
          factorySim.buildings.set(cellKey(b.gx + dx, b.gz + dz), b);
        }
      }
      factorySim.uniqueBuildings.push(b);
    }
    nextBuildingId = Math.max(1, maxBuildingNum + 1);

    let maxItemId = 0;
    for (let i = 0; i < beltItems.length; i++) {
      const it: BeltItem = { ...beltItems[i] };
      if (it.id > maxItemId) maxItemId = it.id;
      factorySim.beltItems.push(it);
    }
    factorySim.nextItemId = maxItemId + 1;

    const game = useGameStore.getState();
    factorySim.city = computeCityStats(
      factorySim.uniqueBuildings,
      factorySim.buildings,
      1,
      game.gameMode,
      game.unlockedTechs
    );

    set((state) => ({
      selectedBuilding: null,
      demolishMode: false,
      rotation: 0,
      buildingsVersion: state.buildingsVersion + 1,
      powerDemandKw: 0,
      powerSupplyKw: 0,
      powerEfficiency: 1,
      cityStats: { ...factorySim.city },
    }));
  },
}));
