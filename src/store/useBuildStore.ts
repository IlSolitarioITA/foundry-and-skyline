import { create } from 'zustand';
import {
  BUILDING_DEFS,
  type BuildingType,
  type GridRotation,
} from '../config/buildings';
import {
  cellKey,
  createFactorySimulation,
  validatePlacement,
  type PlacedBuilding,
} from '../engine/factoryEngine';
import { getTerrainHeight, gridToWorld } from '../engine/terrain';
import { emitAlertToast, emitFloatingPopup } from './harvestFeedback';
import { useGameStore } from './useGameStore';

/**
 * Stato mutabile della simulazione industriale a 20 Hz.
 * Aggiornato in `useFrame` senza invocare `setState` ad alta frequenza (Regola 1).
 */
export const factorySim = createFactorySimulation();

let nextBuildingId = 1;

interface BuildState {
  buildBarOpen: boolean;
  selectedBuilding: BuildingType | null;
  demolishMode: boolean;
  rotation: GridRotation;
  buildingsVersion: number;

  powerDemandKw: number;
  powerSupplyKw: number;
  powerEfficiency: number;

  toggleBuildBar: () => void;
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
  syncPowerStats: () => void;
}

export const useBuildStore = create<BuildState>((set, get) => ({
  buildBarOpen: true,
  selectedBuilding: null,
  demolishMode: false,
  rotation: 0,
  buildingsVersion: 0,

  powerDemandKw: 0,
  powerSupplyKw: 0,
  powerEfficiency: 1,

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

  selectBuilding: (type) =>
    set({
      buildBarOpen: true,
      selectedBuilding: type,
      demolishMode: false,
    }),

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

    const { x, z } = gridToWorld(gx, gz);
    const y = getTerrainHeight(x, z);

    const placed: PlacedBuilding = {
      id: `bld-${nextBuildingId++}`,
      type,
      gx,
      gz,
      x,
      y,
      z,
      rotation,
      extractResource: validation.extractResource,
      nearTrees: validation.nearTrees,
      progress: 0,
      inputItem: null,
      fuelTimer: type === 'coal_generator' ? 8.0 : 0,
      active: type === 'solar_panel' || type === 'coal_generator',
    };

    factorySim.buildings.set(cellKey(gx, gz), placed);
    set((state) => ({ buildingsVersion: state.buildingsVersion + 1 }));
    return true;
  },

  demolishAt: (gx, gz) => {
    const key = cellKey(gx, gz);
    const existing = factorySim.buildings.get(key);
    if (!existing) return false;

    const def = BUILDING_DEFS[existing.type];
    factorySim.buildings.delete(key);
    useGameStore.getState().refundCost(def.cost);

    set((state) => ({ buildingsVersion: state.buildingsVersion + 1 }));
    emitFloatingPopup(`Demolito ${def.shortName} (100% rimborsato)`, '#38bdf8');
    return true;
  },

  syncPowerStats: () => {
    const { demandKw, supplyKw, efficiency } = factorySim.power;
    const state = get();
    if (
      state.powerDemandKw !== demandKw ||
      state.powerSupplyKw !== supplyKw ||
      Math.abs(state.powerEfficiency - efficiency) > 0.01
    ) {
      set({
        powerDemandKw: demandKw,
        powerSupplyKw: supplyKw,
        powerEfficiency: efficiency,
      });
    }
  },
}));
