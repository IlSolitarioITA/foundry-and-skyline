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
  type PlacedBuilding,
} from '../engine/factoryEngine';
import { getTerrainHeight } from '../engine/terrain';
import { emitAlertToast, emitFloatingPopup } from './harvestFeedback';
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
  syncSimulationStats: () => void;
}

export const useBuildStore = create<BuildState>((set, get) => ({
  buildBarOpen: true,
  activeCategory: 'industry',
  selectedBuilding: null,
  demolishMode: false,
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
    }),

  rotateClockwise: () =>
    set((state) => ({
      rotation: (((state.rotation + 90) % 360) as GridRotation),
    })),

  setRotation: (rotation) => set({ rotation }),

  placeBuilding: (type, gx, gz, rotation, silentError = false) => {
    const game = useGameStore.getState();
    const validation = validatePlacement(type, gx, gz, factorySim.buildings, game.worldNodes);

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
    factorySim.city = computeCityStats(
      factorySim.uniqueBuildings,
      factorySim.buildings,
      factorySim.power.efficiency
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

    useGameStore.getState().refundCost(def.cost);
    factorySim.city = computeCityStats(
      factorySim.uniqueBuildings,
      factorySim.buildings,
      factorySim.power.efficiency
    );

    set((state) => ({
      buildingsVersion: state.buildingsVersion + 1,
      cityStats: { ...factorySim.city },
    }));
    emitFloatingPopup(`Demolito ${def.shortName} (100% rimborsato)`, '#38bdf8');
    return true;
  },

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
}));
