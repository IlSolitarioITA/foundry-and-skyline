import { create } from 'zustand';
import {
  BACKPACK_LEVELS,
  RESOURCE_DEFS,
  RESOURCE_ORDER,
  SPEED_LEVELS,
  TOOL_TIERS,
  createEmptyInventory,
  getBackpackConfig,
  getToolConfig,
  getTotalInventoryCount,
  type ResourceType,
  type UpgradeCost,
} from '../config/resources';
import {
  ALL_TECH_IDS,
  GAME_MODE_DEFS,
  TECH_DEFS,
  isTechPrerequisiteMet,
  scaleCostForMode,
  type GameMode,
  type TechId,
} from '../config/techTree';
import { audioEngine } from '../engine/audioEngine';
import { getTerrainNormal } from '../engine/terrain';
import {
  generateWorldNodes,
  type WorldNode,
  type WorldNodeState,
} from '../engine/worldNodes';
import {
  emitAlertToast,
  emitFallingTree,
  emitFloatingPopup,
  emitFractureBurst,
  emitHarvestBurst,
  triggerNodeShake,
} from './harvestFeedback';
import { cameraSyncState, setHoveredNode } from './targetingState';
import { formatClock, timeSyncState, updateNightFactor } from './timeState';

export type CameraMode = 'strategic' | 'first_person';
export type AppScreen = 'menu' | 'playing';
export type SaveSlotId = 1 | 2 | 3;
export type TimeSpeed = 0 | 1 | 2;

export interface HitNodeResult {
  status: 'damaged' | 'destroyed' | 'tier_too_low' | 'backpack_full' | 'invalid';
  gained?: number;
}

export interface NodeDeltaSave {
  id: string;
  hp: number;
  alive: boolean;
  state?: WorldNodeState;
  growthProgress?: number;
  regrowRemainingSec?: number;
}

export interface HydrateGamePayload {
  slotId: SaveSlotId;
  settlementName: string;
  gameMode: GameMode;
  dayNumber: number;
  timeOfDay: number;
  money: number;
  inventory: Record<ResourceType, number>;
  storage: Record<ResourceType, number>;
  toolLevel: number;
  backpackLevel: number;
  speedLevel: number;
  autoSellEnabled: boolean;
  unlockedTechs: TechId[];
  nodeDeltas: NodeDeltaSave[];
}

const TREE_STUMP_WAIT_SEC = 90;
const TREE_REGROW_DURATION_SEC = 18;
const MINERAL_REGEN_SEC = 120;

interface GameState {
  screen: AppScreen;
  activeSlotId: SaveSlotId | null;
  settlementName: string;
  gameMode: GameMode;

  cameraMode: CameraMode;
  pointerLocked: boolean;
  nearBaseHub: boolean;
  upgradeModalOpen: boolean;
  techModalOpen: boolean;
  backpackModalOpen: boolean;
  settingsModalOpen: boolean;
  pauseMenuOpen: boolean;
  autoSellEnabled: boolean;

  timeSpeed: TimeSpeed;
  displayDay: number;
  displayClock: string;

  worldNodes: WorldNode[];
  nodesVersion: number;

  inventory: Record<ResourceType, number>;
  storage: Record<ResourceType, number>;
  money: number;

  toolLevel: number;
  backpackLevel: number;
  speedLevel: number;
  unlockedTechs: TechId[];

  setScreen: (screen: AppScreen) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setPointerLocked: (locked: boolean) => void;
  setNearBaseHub: (near: boolean) => void;
  setUpgradeModalOpen: (open: boolean) => void;
  toggleUpgradeModal: () => void;
  setTechModalOpen: (open: boolean) => void;
  toggleTechModal: () => void;
  setBackpackModalOpen: (open: boolean) => void;
  toggleBackpackModal: () => void;
  setSettingsModalOpen: (open: boolean) => void;
  setPauseMenuOpen: (open: boolean) => void;
  togglePauseMenu: () => void;
  isAnyModalOpen: () => boolean;
  toggleAutoSell: () => void;

  setTimeSpeed: (speed: TimeSpeed) => void;
  setTimeOfDay: (hour: number) => void;
  syncClockDisplay: () => void;

  hitNode: (id: string) => HitNodeResult;
  tickNodeRegrowth: (dtGameSec: number) => void;

  sellAllInventory: (sellMultiplier?: number) => void;
  depositAllToStorage: () => void;
  sellAllResources: (sellMultiplier?: number) => void;
  sellSingleResource: (res: ResourceType, sellMultiplier?: number) => void;
  depositSingleResource: (res: ResourceType) => void;
  discardResource: (res: ResourceType) => void;
  discardAllInventory: () => void;
  getUnitSellPrice: (res: ResourceType, sellMultiplier?: number) => number;

  deliverResourceToBase: (resource: ResourceType, sellMultiplier?: number) => void;
  collectTaxes: (amount: number) => void;
  consumeCoalFromGlobal: () => boolean;
  canAffordCost: (cost: UpgradeCost) => boolean;
  spendCost: (cost: UpgradeCost) => boolean;
  refundCost: (cost: UpgradeCost) => void;

  buyToolUpgrade: () => boolean;
  buyBackpackUpgrade: () => boolean;
  buySpeedUpgrade: () => boolean;
  unlockTech: (techId: TechId) => boolean;

  hydrateGame: (payload: HydrateGamePayload) => void;
}

const initialNodes = generateWorldNodes();

function getResourceUnitPrice(
  res: ResourceType,
  gameMode: GameMode,
  unlockedTechs: TechId[],
  marketMultiplier: number
): number {
  let price = RESOURCE_DEFS[res].sellValue * GAME_MODE_DEFS[gameMode].incomeMultiplier * marketMultiplier;
  if (
    unlockedTechs.includes('high_yield_metallurgy') &&
    (res === 'iron_ingot' || res === 'copper_ingot' || res === 'crystal')
  ) {
    price *= 1.3;
  }
  return Math.max(1, Math.round(price));
}

function canPayUpgrade(
  money: number,
  inventory: Record<ResourceType, number>,
  storage: Record<ResourceType, number>,
  cost: UpgradeCost | null,
  gameMode: GameMode
): boolean {
  if (!cost) return false;
  if (gameMode === 'creative') return true;
  const scaled = scaleCostForMode(cost, gameMode);
  if (money < scaled.money) return false;
  for (const res of RESOURCE_ORDER) {
    const req = scaled.resources[res] ?? 0;
    if (req > 0 && inventory[res] + storage[res] < req) {
      return false;
    }
  }
  return true;
}

function deductUpgradeCost(
  money: number,
  inventory: Record<ResourceType, number>,
  storage: Record<ResourceType, number>,
  cost: UpgradeCost,
  gameMode: GameMode
): {
  money: number;
  inventory: Record<ResourceType, number>;
  storage: Record<ResourceType, number>;
} {
  if (gameMode === 'creative') {
    return { money, inventory, storage };
  }
  const scaled = scaleCostForMode(cost, gameMode);
  const nextInv = { ...inventory };
  const nextStorage = { ...storage };

  for (const res of RESOURCE_ORDER) {
    let remaining = scaled.resources[res] ?? 0;
    if (remaining <= 0) continue;

    const fromStorage = Math.min(nextStorage[res], remaining);
    nextStorage[res] -= fromStorage;
    remaining -= fromStorage;

    if (remaining > 0) {
      const fromInv = Math.min(nextInv[res], remaining);
      nextInv[res] -= fromInv;
    }
  }

  return {
    money: money - scaled.money,
    inventory: nextInv,
    storage: nextStorage,
  };
}

export const useGameStore = create<GameState>((set, get) => ({
  screen: 'menu',
  activeSlotId: null,
  settlementName: 'Nuova Valle',
  gameMode: 'classic',

  cameraMode: 'strategic',
  pointerLocked: false,
  nearBaseHub: false,
  upgradeModalOpen: false,
  techModalOpen: false,
  backpackModalOpen: false,
  settingsModalOpen: false,
  pauseMenuOpen: false,
  autoSellEnabled: false,

  timeSpeed: 1,
  displayDay: 1,
  displayClock: formatClock(timeSyncState.timeOfDay),

  worldNodes: initialNodes,
  nodesVersion: 0,

  inventory: createEmptyInventory(),
  storage: createEmptyInventory(),
  money: 120,

  toolLevel: 1,
  backpackLevel: 1,
  speedLevel: 1,
  unlockedTechs: [],

  setScreen: (screen) => set({ screen }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((state) => ({
      cameraMode: state.cameraMode === 'strategic' ? 'first_person' : 'strategic',
    })),

  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setNearBaseHub: (nearBaseHub) =>
    set((state) => (state.nearBaseHub === nearBaseHub ? state : { nearBaseHub })),

  setUpgradeModalOpen: (upgradeModalOpen) =>
    set({
      upgradeModalOpen,
      techModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
    }),
  toggleUpgradeModal: () =>
    set((state) => ({
      upgradeModalOpen: !state.upgradeModalOpen,
      techModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
    })),

  setTechModalOpen: (techModalOpen) =>
    set({
      techModalOpen,
      upgradeModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
    }),
  toggleTechModal: () =>
    set((state) => ({
      techModalOpen: !state.techModalOpen,
      upgradeModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
    })),

  setBackpackModalOpen: (backpackModalOpen) =>
    set({
      backpackModalOpen,
      upgradeModalOpen: false,
      techModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
    }),
  toggleBackpackModal: () =>
    set((state) => ({
      backpackModalOpen: !state.backpackModalOpen,
      upgradeModalOpen: false,
      techModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
    })),

  setSettingsModalOpen: (settingsModalOpen) =>
    set({
      settingsModalOpen,
      upgradeModalOpen: false,
      techModalOpen: false,
      backpackModalOpen: false,
      pauseMenuOpen: false,
    }),

  setPauseMenuOpen: (pauseMenuOpen) =>
    set({
      pauseMenuOpen,
      upgradeModalOpen: false,
      techModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
    }),
  togglePauseMenu: () =>
    set((state) => ({
      pauseMenuOpen: !state.pauseMenuOpen,
      upgradeModalOpen: false,
      techModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
    })),

  isAnyModalOpen: () => {
    const s = get();
    return (
      s.upgradeModalOpen ||
      s.techModalOpen ||
      s.backpackModalOpen ||
      s.settingsModalOpen ||
      s.pauseMenuOpen
    );
  },

  toggleAutoSell: () => set((state) => ({ autoSellEnabled: !state.autoSellEnabled })),

  setTimeSpeed: (timeSpeed) => set({ timeSpeed }),

  setTimeOfDay: (hour) => {
    timeSyncState.timeOfDay = ((hour % 24) + 24) % 24;
    updateNightFactor();
    set({
      displayDay: timeSyncState.dayNumber,
      displayClock: formatClock(timeSyncState.timeOfDay),
    });
  },

  syncClockDisplay: () => {
    const nextClock = formatClock(timeSyncState.timeOfDay);
    const nextDay = timeSyncState.dayNumber;
    const state = get();
    if (state.displayClock !== nextClock || state.displayDay !== nextDay) {
      set({ displayClock: nextClock, displayDay: nextDay });
    }
  },

  hitNode: (id) => {
    const state = get();
    const idx = state.worldNodes.findIndex((n) => n.id === id);
    if (idx === -1) return { status: 'invalid' };

    const target = state.worldNodes[idx];
    if (!target.alive) return { status: 'invalid' };

    const def = RESOURCE_DEFS[target.type];
    const tool = getToolConfig(state.toolLevel);

    if (tool.harvestTier < def.requiredTier) {
      const reqLabel = def.requiredTier === 2 ? 'Ferro' : 'Acciaio';
      emitAlertToast(`Richiede Attrezzo Tier ${def.requiredTier} (${reqLabel})`, 'warning');
      return { status: 'tier_too_low' };
    }

    const capacity = getBackpackConfig(state.backpackLevel).capacity;
    const currentTotal = getTotalInventoryCount(state.inventory);
    if (state.gameMode !== 'creative' && currentTotal >= capacity) {
      emitAlertToast('Zaino pieno! Torna al Deposito Base o potenzia lo zaino', 'warning');
      return { status: 'backpack_full' };
    }

    const nextHp = Math.max(0, target.hp - tool.damage);
    const destroyed = nextHp <= 0;

    // Feedback audio + particelle + tremolio del nodo
    audioEngine.playHarvestHit(target.type);
    const [nx, ny, nz] = target.position;
    emitHarvestBurst({
      x: nx,
      y: ny + (target.type === 'wood' ? 1.5 : 0.75) * target.scale,
      z: nz,
      color: def.particleColor,
      count: destroyed ? 16 : 7,
    });
    triggerNodeShake(target.id);

    const updatedNodes = state.worldNodes.slice();
    let updatedNode: WorldNode;

    if (!destroyed) {
      updatedNode = {
        ...target,
        hp: nextHp,
      };
      updatedNodes[idx] = updatedNode;
      set({
        worldNodes: updatedNodes,
        nodesVersion: state.nodesVersion + 1,
      });
      setHoveredNode(updatedNode);
      return { status: 'damaged' };
    }

    if (target.type === 'wood') {
      // Albero abbattuto -> passa allo stato 'stump' e avvia FallingTree animato
      updatedNode = {
        ...target,
        hp: 0,
        alive: false,
        state: 'stump',
        growthProgress: 0,
        regrowRemainingSec: TREE_STUMP_WAIT_SEC,
      };

      // Direzione di caduta coerente (opposta al giocatore in 1ª persona o lungo la pendenza)
      let dirX = nx - cameraSyncState.playerX;
      let dirZ = nz - cameraSyncState.playerZ;
      if (state.cameraMode !== 'first_person' || Math.hypot(dirX, dirZ) < 0.2) {
        const [tnx, , tnz] = getTerrainNormal(nx, nz);
        dirX = Math.abs(tnx) + Math.abs(tnz) > 0.05 ? tnx : Math.cos(target.rotationY);
        dirZ = Math.abs(tnx) + Math.abs(tnz) > 0.05 ? tnz : Math.sin(target.rotationY);
      }
      const len = Math.hypot(dirX, dirZ) || 1;
      audioEngine.playTreeCreak();
      emitFallingTree({
        x: nx,
        y: ny,
        z: nz,
        scale: target.scale,
        scaleY: target.scale * (0.95 + (target.instanceIndex % 5) * 0.06),
        rotationY: target.rotationY,
        fallDirX: dirX / len,
        fallDirZ: dirZ / len,
        canopyShade: 0.84 + ((target.instanceIndex * 37) % 100) / 320,
      });
    } else {
      // Giacimento minerale -> esplode in 6-10 frammenti balistici e lascia vena esaurita
      updatedNode = {
        ...target,
        hp: 0,
        alive: false,
        state: 'depleted',
        growthProgress: 0,
        regrowRemainingSec: MINERAL_REGEN_SEC,
      };
      audioEngine.playRockFracture();
      emitFractureBurst({
        x: nx,
        y: ny + 0.65 * target.scale,
        z: nz,
        color: def.particleColor,
        count: 7 + Math.floor(Math.random() * 4),
        spread: 1.1,
      });
    }

    updatedNodes[idx] = updatedNode;

    const freeSpace = state.gameMode === 'creative' ? def.baseYield : Math.max(0, capacity - currentTotal);
    const gained = Math.min(def.baseYield, freeSpace);
    const nextInventory = {
      ...state.inventory,
      [target.type]: state.inventory[target.type] + gained,
    };

    set({
      worldNodes: updatedNodes,
      nodesVersion: state.nodesVersion + 1,
      inventory: nextInventory,
    });
    setHoveredNode(null);

    if (gained > 0) {
      emitFloatingPopup(`+${gained} ${def.name}`, def.uiColor);
    }
    if (state.gameMode !== 'creative' && currentTotal + gained >= capacity) {
      emitAlertToast('Zaino pieno! Torna al Deposito Base o potenzia lo zaino', 'warning');
    }

    return { status: 'destroyed', gained };
  },

  tickNodeRegrowth: (dtGameSec) => {
    if (dtGameSec <= 0) return;
    const state = get();
    let structuralChange = false;
    let nextNodes: WorldNode[] | null = null;

    for (let i = 0; i < state.worldNodes.length; i++) {
      const n = state.worldNodes[i];
      if (n.state === 'alive') continue;

      if (n.state === 'stump') {
        n.regrowRemainingSec = Math.max(0, n.regrowRemainingSec - dtGameSec);
        if (n.regrowRemainingSec <= 0) {
          if (!nextNodes) nextNodes = state.worldNodes.slice();
          nextNodes[i] = {
            ...n,
            state: 'regrowing',
            growthProgress: 0.15,
            regrowRemainingSec: TREE_REGROW_DURATION_SEC,
          };
          structuralChange = true;
        }
      } else if (n.state === 'regrowing') {
        n.regrowRemainingSec = Math.max(0, n.regrowRemainingSec - dtGameSec);
        const t = 1 - n.regrowRemainingSec / TREE_REGROW_DURATION_SEC;
        n.growthProgress = Math.min(1, 0.15 + t * 0.85);
        if (n.regrowRemainingSec <= 0) {
          if (!nextNodes) nextNodes = state.worldNodes.slice();
          nextNodes[i] = {
            ...n,
            hp: n.maxHp,
            alive: true,
            state: 'alive',
            growthProgress: 1,
            regrowRemainingSec: 0,
          };
          structuralChange = true;
        }
      } else if (n.state === 'depleted') {
        n.regrowRemainingSec = Math.max(0, n.regrowRemainingSec - dtGameSec);
        if (n.regrowRemainingSec <= 0) {
          if (!nextNodes) nextNodes = state.worldNodes.slice();
          nextNodes[i] = {
            ...n,
            hp: n.maxHp,
            alive: true,
            state: 'alive',
            growthProgress: 1,
            regrowRemainingSec: 0,
          };
          structuralChange = true;
        }
      }
    }

    if (structuralChange && nextNodes) {
      set({
        worldNodes: nextNodes,
        nodesVersion: state.nodesVersion + 1,
      });
    }
  },

  sellAllInventory: (sellMultiplier = 1) => {
    const state = get();
    let earned = 0;
    let totalItems = 0;
    for (const res of RESOURCE_ORDER) {
      const qty = state.inventory[res];
      if (qty > 0) {
        earned += qty * getResourceUnitPrice(res, state.gameMode, state.unlockedTechs, sellMultiplier);
        totalItems += qty;
      }
    }

    if (totalItems === 0) {
      emitAlertToast('Nessuna risorsa nello zaino da vendere', 'info');
      return;
    }

    const bonusTag = sellMultiplier > 1 ? ' (+15% Mercato)' : '';
    audioEngine.playCoinSell();
    set({
      inventory: createEmptyInventory(),
      money: state.gameMode === 'creative' ? state.money : state.money + earned,
    });
    emitFloatingPopup(`+$${earned} (${totalItems} risorse${bonusTag})`, '#34d399');
  },

  depositAllToStorage: () => {
    const state = get();
    let moved = 0;
    const nextStorage = { ...state.storage };
    for (const res of RESOURCE_ORDER) {
      const qty = state.inventory[res];
      if (qty > 0) {
        nextStorage[res] += qty;
        moved += qty;
      }
    }

    if (moved === 0) {
      emitAlertToast('Lo zaino è già vuoto', 'info');
      return;
    }

    set({
      inventory: createEmptyInventory(),
      storage: nextStorage,
    });
    emitFloatingPopup(`+${moved} depositate in magazzino`, '#38bdf8');
  },

  sellAllResources: (sellMultiplier = 1) => {
    const state = get();
    let earned = 0;
    let totalItems = 0;
    for (const res of RESOURCE_ORDER) {
      const qty = state.inventory[res] + state.storage[res];
      if (qty > 0) {
        earned += qty * getResourceUnitPrice(res, state.gameMode, state.unlockedTechs, sellMultiplier);
        totalItems += qty;
      }
    }
    if (totalItems === 0) {
      emitAlertToast('Nessuna risorsa disponibile da vendere', 'info');
      return;
    }
    audioEngine.playCoinSell();
    set({
      inventory: createEmptyInventory(),
      storage: createEmptyInventory(),
      money: state.gameMode === 'creative' ? state.money : state.money + earned,
    });
    emitFloatingPopup(`+$${earned} (tutto venduto)`, '#34d399');
  },

  sellSingleResource: (res, sellMultiplier = 1) => {
    const state = get();
    const qty = state.inventory[res];
    if (qty <= 0) return;
    const unit = getResourceUnitPrice(res, state.gameMode, state.unlockedTechs, sellMultiplier);
    const earned = qty * unit;
    audioEngine.playCoinSell();
    set({
      inventory: { ...state.inventory, [res]: 0 },
      money: state.gameMode === 'creative' ? state.money : state.money + earned,
    });
    emitFloatingPopup(`+$${earned} (${qty} ${RESOURCE_DEFS[res].name})`, '#34d399');
  },

  depositSingleResource: (res) => {
    const state = get();
    const qty = state.inventory[res];
    if (qty <= 0) return;
    set({
      inventory: { ...state.inventory, [res]: 0 },
      storage: { ...state.storage, [res]: state.storage[res] + qty },
    });
    emitFloatingPopup(`+${qty} ${RESOURCE_DEFS[res].name} in Magazzino`, '#38bdf8');
  },

  discardResource: (res) => {
    const state = get();
    const qty = state.inventory[res];
    if (qty <= 0) return;
    set({
      inventory: { ...state.inventory, [res]: 0 },
    });
    emitAlertToast(`Scartati ${qty} ${RESOURCE_DEFS[res].name} dallo zaino`, 'info');
  },

  discardAllInventory: () => {
    const state = get();
    const total = getTotalInventoryCount(state.inventory);
    if (total <= 0) return;
    set({ inventory: createEmptyInventory() });
    emitAlertToast(`Zaino svuotato (${total} risorse scartate)`, 'info');
  },

  getUnitSellPrice: (res, sellMultiplier = 1) => {
    const state = get();
    return getResourceUnitPrice(res, state.gameMode, state.unlockedTechs, sellMultiplier);
  },

  deliverResourceToBase: (resource, sellMultiplier = 1) => {
    const state = get();
    if (state.autoSellEnabled) {
      const value = getResourceUnitPrice(resource, state.gameMode, state.unlockedTechs, sellMultiplier);
      if (state.gameMode !== 'creative') {
        set({ money: state.money + value });
      }
    } else {
      set({
        storage: {
          ...state.storage,
          [resource]: state.storage[resource] + 1,
        },
      });
    }
  },

  collectTaxes: (amount) => {
    if (amount <= 0) return;
    const state = get();
    if (state.gameMode !== 'creative') {
      set({ money: state.money + amount });
    }
    emitFloatingPopup(`+$${amount} Tasse Cittadine`, '#34d399');
  },

  consumeCoalFromGlobal: () => {
    const state = get();
    if (state.gameMode === 'creative') return true;
    if (state.storage.coal > 0) {
      set({
        storage: { ...state.storage, coal: state.storage.coal - 1 },
      });
      return true;
    }
    if (state.inventory.coal > 0) {
      set({
        inventory: { ...state.inventory, coal: state.inventory.coal - 1 },
      });
      return true;
    }
    return false;
  },

  canAffordCost: (cost) => {
    const state = get();
    return canPayUpgrade(state.money, state.inventory, state.storage, cost, state.gameMode);
  },

  spendCost: (cost) => {
    const state = get();
    if (!canPayUpgrade(state.money, state.inventory, state.storage, cost, state.gameMode)) {
      return false;
    }
    const paid = deductUpgradeCost(state.money, state.inventory, state.storage, cost, state.gameMode);
    set(paid);
    return true;
  },

  refundCost: (cost) => {
    const state = get();
    if (state.gameMode === 'creative') return;
    const scaled = scaleCostForMode(cost, state.gameMode);
    const nextStorage = { ...state.storage };
    for (const res of RESOURCE_ORDER) {
      const amount = scaled.resources[res] ?? 0;
      if (amount > 0) {
        nextStorage[res] += amount;
      }
    }
    set({
      money: state.money + scaled.money,
      storage: nextStorage,
    });
  },

  buyToolUpgrade: () => {
    const state = get();
    if (state.toolLevel >= TOOL_TIERS.length) return false;
    const nextConfig = TOOL_TIERS[state.toolLevel];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, nextConfig.cost, state.gameMode)) {
      return false;
    }

    const paid = deductUpgradeCost(
      state.money,
      state.inventory,
      state.storage,
      nextConfig.cost!,
      state.gameMode
    );
    set({
      ...paid,
      toolLevel: nextConfig.level,
    });
    audioEngine.playUpgradeUnlock();
    emitAlertToast(`Attrezzo potenziato: ${nextConfig.name}!`, 'success');
    return true;
  },

  buyBackpackUpgrade: () => {
    const state = get();
    if (state.backpackLevel >= BACKPACK_LEVELS.length) return false;
    const nextConfig = BACKPACK_LEVELS[state.backpackLevel];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, nextConfig.cost, state.gameMode)) {
      return false;
    }

    const paid = deductUpgradeCost(
      state.money,
      state.inventory,
      state.storage,
      nextConfig.cost!,
      state.gameMode
    );
    set({
      ...paid,
      backpackLevel: nextConfig.level,
    });
    audioEngine.playUpgradeUnlock();
    emitAlertToast(`Zaino potenziato: capienza ${nextConfig.capacity}!`, 'success');
    return true;
  },

  buySpeedUpgrade: () => {
    const state = get();
    if (state.speedLevel >= SPEED_LEVELS.length) return false;
    const nextConfig = SPEED_LEVELS[state.speedLevel];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, nextConfig.cost, state.gameMode)) {
      return false;
    }

    const paid = deductUpgradeCost(
      state.money,
      state.inventory,
      state.storage,
      nextConfig.cost!,
      state.gameMode
    );
    set({
      ...paid,
      speedLevel: nextConfig.level,
    });
    audioEngine.playUpgradeUnlock();
    emitAlertToast(`Mobilità potenziata: ${nextConfig.name}!`, 'success');
    return true;
  },

  unlockTech: (techId) => {
    const state = get();
    if (state.unlockedTechs.includes(techId)) return false;
    if (state.gameMode !== 'creative' && !isTechPrerequisiteMet(techId, state.unlockedTechs)) {
      emitAlertToast('Sblocca prima la tecnologia precedente nel ramo', 'warning');
      return false;
    }
    const def = TECH_DEFS[techId];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, def.cost, state.gameMode)) {
      return false;
    }

    const paid = deductUpgradeCost(
      state.money,
      state.inventory,
      state.storage,
      def.cost,
      state.gameMode
    );
    set({
      ...paid,
      unlockedTechs: [...state.unlockedTechs, techId],
    });
    audioEngine.playUpgradeUnlock();
    emitAlertToast(`Tecnologia ricercata: ${def.name}!`, 'success');
    return true;
  },

  hydrateGame: (payload) => {
    // Rigenera i nodi deterministici da zero e applica eventuali delta salvati
    const freshNodes = generateWorldNodes();
    if (payload.nodeDeltas.length > 0) {
      const deltaMap = new Map<string, NodeDeltaSave>();
      for (let i = 0; i < payload.nodeDeltas.length; i++) {
        deltaMap.set(payload.nodeDeltas[i].id, payload.nodeDeltas[i]);
      }
      for (let i = 0; i < freshNodes.length; i++) {
        const d = deltaMap.get(freshNodes[i].id);
        if (d) {
          const restoredState: WorldNodeState =
            d.state ??
            (d.alive
              ? 'alive'
              : freshNodes[i].type === 'wood'
                ? 'stump'
                : 'depleted');
          freshNodes[i] = {
            ...freshNodes[i],
            hp: d.hp,
            alive: restoredState === 'alive',
            state: restoredState,
            growthProgress:
              typeof d.growthProgress === 'number'
                ? d.growthProgress
                : restoredState === 'alive'
                  ? 1
                  : 0,
            regrowRemainingSec:
              typeof d.regrowRemainingSec === 'number'
                ? d.regrowRemainingSec
                : restoredState === 'stump'
                  ? TREE_STUMP_WAIT_SEC
                  : restoredState === 'depleted'
                    ? MINERAL_REGEN_SEC
                    : 0,
          };
        }
      }
    }

    // Ripristina orologio e camera sync
    timeSyncState.dayNumber = payload.dayNumber;
    timeSyncState.timeOfDay = payload.timeOfDay;
    updateNightFactor();

    cameraSyncState.strategicTargetX = 4;
    cameraSyncState.strategicTargetZ = 0;
    cameraSyncState.playerX = -10;
    cameraSyncState.playerZ = 0;
    setHoveredNode(null);

    const unlocked =
      payload.gameMode === 'creative' ? [...ALL_TECH_IDS] : [...payload.unlockedTechs];

    set((state) => ({
      screen: 'playing',
      activeSlotId: payload.slotId,
      settlementName: payload.settlementName,
      gameMode: payload.gameMode,
      cameraMode: 'strategic',
      pointerLocked: false,
      nearBaseHub: false,
      upgradeModalOpen: false,
      techModalOpen: false,
      backpackModalOpen: false,
      settingsModalOpen: false,
      pauseMenuOpen: false,
      autoSellEnabled: payload.autoSellEnabled,
      timeSpeed: 1,
      displayDay: payload.dayNumber,
      displayClock: formatClock(payload.timeOfDay),
      worldNodes: freshNodes,
      nodesVersion: state.nodesVersion + 1,
      inventory: { ...createEmptyInventory(), ...payload.inventory },
      storage: { ...createEmptyInventory(), ...payload.storage },
      money: payload.money,
      toolLevel: payload.gameMode === 'creative' ? 5 : payload.toolLevel,
      backpackLevel: payload.gameMode === 'creative' ? 5 : payload.backpackLevel,
      speedLevel: payload.speedLevel,
      unlockedTechs: unlocked,
    }));
  },
}));
