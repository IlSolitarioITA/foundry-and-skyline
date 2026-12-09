import { create } from 'zustand';
import { createEmptyInventory, type ResourceType } from '../config/resources';
import { ALL_TECH_IDS, type GameMode, type TechId } from '../config/techTree';
import type { BeltItem, PlacedBuilding } from '../engine/factoryEngine';
import { emitAlertToast } from './harvestFeedback';
import { timeSyncState } from './timeState';
import { factorySim, useBuildStore } from './useBuildStore';
import {
  useGameStore,
  type NodeDeltaSave,
  type SaveSlotId,
} from './useGameStore';

export interface SaveSlotPayload {
  version: 1;
  slotId: SaveSlotId;
  settlementName: string;
  gameMode: GameMode;
  savedAt: string;
  dayNumber: number;
  timeOfDay: number;
  money: number;
  population: number;
  inventory: Record<ResourceType, number>;
  storage: Record<ResourceType, number>;
  toolLevel: number;
  backpackLevel: number;
  speedLevel: number;
  autoSellEnabled: boolean;
  unlockedTechs: TechId[];
  nodeDeltas: NodeDeltaSave[];
  buildings: PlacedBuilding[];
  beltItems: BeltItem[];
}

const SLOT_IDS: SaveSlotId[] = [1, 2, 3];

function slotStorageKey(slotId: SaveSlotId): string {
  return `foundry-skyline-save-slot-${slotId}`;
}

function readSlotFromStorage(slotId: SaveSlotId): SaveSlotPayload | null {
  try {
    const raw = window.localStorage.getItem(slotStorageKey(slotId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveSlotPayload>;
    if (!parsed || parsed.version !== 1 || !parsed.settlementName || !parsed.gameMode) {
      return null;
    }
    return parsed as SaveSlotPayload;
  } catch {
    return null;
  }
}

function writeSlotToStorage(slotId: SaveSlotId, payload: SaveSlotPayload): boolean {
  try {
    window.localStorage.setItem(slotStorageKey(slotId), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function readAllSlots(): Record<SaveSlotId, SaveSlotPayload | null> {
  return {
    1: readSlotFromStorage(1),
    2: readSlotFromStorage(2),
    3: readSlotFromStorage(3),
  };
}

function buildCurrentSavePayload(slotId: SaveSlotId): SaveSlotPayload {
  const game = useGameStore.getState();
  const nodeDeltas: NodeDeltaSave[] = [];

  for (let i = 0; i < game.worldNodes.length; i++) {
    const n = game.worldNodes[i];
    if (n.state !== 'alive' || n.hp < n.maxHp) {
      nodeDeltas.push({
        id: n.id,
        hp: n.hp,
        alive: n.alive,
        state: n.state,
        growthProgress: Number(n.growthProgress.toFixed(3)),
        regrowRemainingSec: Number(n.regrowRemainingSec.toFixed(1)),
      });
    }
  }

  return {
    version: 1,
    slotId,
    settlementName: game.settlementName,
    gameMode: game.gameMode,
    savedAt: new Date().toISOString(),
    dayNumber: timeSyncState.dayNumber,
    timeOfDay: Number(timeSyncState.timeOfDay.toFixed(2)),
    money: game.money,
    population: factorySim.city.population,
    inventory: { ...game.inventory },
    storage: { ...game.storage },
    toolLevel: game.toolLevel,
    backpackLevel: game.backpackLevel,
    speedLevel: game.speedLevel,
    autoSellEnabled: game.autoSellEnabled,
    unlockedTechs: [...game.unlockedTechs],
    nodeDeltas,
    buildings: factorySim.uniqueBuildings.map((b) => ({ ...b })),
    beltItems: factorySim.beltItems.map((it) => ({ ...it })),
  };
}

interface SaveStoreState {
  slots: Record<SaveSlotId, SaveSlotPayload | null>;
  lastSavedAt: string | null;

  refreshSlots: () => void;
  startNewGame: (slotId: SaveSlotId, settlementName: string, gameMode: GameMode) => void;
  loadSlot: (slotId: SaveSlotId) => boolean;
  saveCurrentSlot: (silent?: boolean) => boolean;
  deleteSlot: (slotId: SaveSlotId) => void;
  exportSlotJson: (slotId: SaveSlotId) => void;
  importSlotJson: (slotId: SaveSlotId, jsonText: string) => boolean;
  returnToMainMenu: (saveFirst?: boolean) => void;
}

export const useSaveStore = create<SaveStoreState>((set, get) => ({
  slots: readAllSlots(),
  lastSavedAt: null,

  refreshSlots: () => set({ slots: readAllSlots() }),

  startNewGame: (slotId, rawName, gameMode) => {
    const settlementName = rawName.trim() || `Insediamento ${slotId}`;
    const isCreative = gameMode === 'creative';

    const starterStorage = createEmptyInventory();
    if (isCreative) {
      (Object.keys(starterStorage) as ResourceType[]).forEach((k) => {
        starterStorage[k] = 999;
      });
    }

    useGameStore.getState().hydrateGame({
      slotId,
      settlementName,
      gameMode,
      dayNumber: 1,
      timeOfDay: 10.5,
      money: isCreative ? 999999 : gameMode === 'hard' ? 80 : 120,
      inventory: createEmptyInventory(),
      storage: starterStorage,
      toolLevel: isCreative ? 5 : 1,
      backpackLevel: isCreative ? 5 : 1,
      speedLevel: isCreative ? 3 : 1,
      autoSellEnabled: false,
      unlockedTechs: isCreative ? [...ALL_TECH_IDS] : [],
      nodeDeltas: [],
    });

    useBuildStore.getState().resetAndHydrateFactory([], []);

    const payload = buildCurrentSavePayload(slotId);
    writeSlotToStorage(slotId, payload);
    set({
      slots: readAllSlots(),
      lastSavedAt: payload.savedAt,
    });
  },

  loadSlot: (slotId) => {
    const data = readSlotFromStorage(slotId);
    if (!data) return false;

    useGameStore.getState().hydrateGame({
      slotId,
      settlementName: data.settlementName,
      gameMode: data.gameMode,
      dayNumber: data.dayNumber ?? 1,
      timeOfDay: data.timeOfDay ?? 10.5,
      money: data.money ?? 120,
      inventory: data.inventory ?? createEmptyInventory(),
      storage: data.storage ?? createEmptyInventory(),
      toolLevel: data.toolLevel ?? 1,
      backpackLevel: data.backpackLevel ?? 1,
      speedLevel: data.speedLevel ?? 1,
      autoSellEnabled: Boolean(data.autoSellEnabled),
      unlockedTechs: Array.isArray(data.unlockedTechs) ? data.unlockedTechs : [],
      nodeDeltas: Array.isArray(data.nodeDeltas) ? data.nodeDeltas : [],
    });

    useBuildStore
      .getState()
      .resetAndHydrateFactory(
        Array.isArray(data.buildings) ? data.buildings : [],
        Array.isArray(data.beltItems) ? data.beltItems : []
      );

    set({
      slots: readAllSlots(),
      lastSavedAt: data.savedAt,
    });
    return true;
  },

  saveCurrentSlot: (silent = false) => {
    const game = useGameStore.getState();
    if (!game.activeSlotId || game.screen !== 'playing') return false;

    const payload = buildCurrentSavePayload(game.activeSlotId);
    const ok = writeSlotToStorage(game.activeSlotId, payload);
    if (ok) {
      set({
        slots: readAllSlots(),
        lastSavedAt: payload.savedAt,
      });
      if (!silent) {
        emitAlertToast(`Partita salvata nello Slot ${game.activeSlotId}`, 'success');
      }
    }
    return ok;
  },

  deleteSlot: (slotId) => {
    window.localStorage.removeItem(slotStorageKey(slotId));
    set({ slots: readAllSlots() });
  },

  exportSlotJson: (slotId) => {
    const data = readSlotFromStorage(slotId);
    if (!data) return;

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = data.settlementName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `foundry-skyline-slot${slotId}-${safeName || 'save'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  importSlotJson: (slotId, jsonText) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<SaveSlotPayload>;
      if (!parsed || parsed.version !== 1 || !parsed.settlementName || !parsed.gameMode) {
        return false;
      }
      const normalized: SaveSlotPayload = {
        version: 1,
        slotId,
        settlementName: String(parsed.settlementName).slice(0, 36),
        gameMode:
          parsed.gameMode === 'hard' || parsed.gameMode === 'creative'
            ? parsed.gameMode
            : 'classic',
        savedAt: new Date().toISOString(),
        dayNumber: typeof parsed.dayNumber === 'number' ? parsed.dayNumber : 1,
        timeOfDay: typeof parsed.timeOfDay === 'number' ? parsed.timeOfDay : 10.5,
        money: typeof parsed.money === 'number' ? parsed.money : 120,
        population: typeof parsed.population === 'number' ? parsed.population : 0,
        inventory: { ...createEmptyInventory(), ...(parsed.inventory ?? {}) },
        storage: { ...createEmptyInventory(), ...(parsed.storage ?? {}) },
        toolLevel: typeof parsed.toolLevel === 'number' ? parsed.toolLevel : 1,
        backpackLevel: typeof parsed.backpackLevel === 'number' ? parsed.backpackLevel : 1,
        speedLevel: typeof parsed.speedLevel === 'number' ? parsed.speedLevel : 1,
        autoSellEnabled: Boolean(parsed.autoSellEnabled),
        unlockedTechs: Array.isArray(parsed.unlockedTechs) ? parsed.unlockedTechs : [],
        nodeDeltas: Array.isArray(parsed.nodeDeltas) ? parsed.nodeDeltas : [],
        buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
        beltItems: Array.isArray(parsed.beltItems) ? parsed.beltItems : [],
      };
      writeSlotToStorage(slotId, normalized);
      set({ slots: readAllSlots() });
      return true;
    } catch {
      return false;
    }
  },

  returnToMainMenu: (saveFirst = true) => {
    if (saveFirst) {
      get().saveCurrentSlot(true);
    }
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    useBuildStore.getState().cancelBuildMode();
    useGameStore.setState({
      screen: 'menu',
      pauseMenuOpen: false,
      upgradeModalOpen: false,
      techModalOpen: false,
      pointerLocked: false,
      cameraMode: 'strategic',
    });
    set({ slots: readAllSlots() });
  },
}));

export { SLOT_IDS };
