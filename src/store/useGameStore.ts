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
import { generateWorldNodes, type WorldNode } from '../engine/worldNodes';
import {
  emitAlertToast,
  emitFloatingPopup,
  emitHarvestBurst,
  triggerNodeShake,
} from './harvestFeedback';
import { setHoveredNode } from './targetingState';

export type CameraMode = 'strategic' | 'first_person';

export interface HitNodeResult {
  status: 'damaged' | 'destroyed' | 'tier_too_low' | 'backpack_full' | 'invalid';
  gained?: number;
}

const TREE_RESPAWN_MS = 55_000;

interface GameState {
  cameraMode: CameraMode;
  pointerLocked: boolean;
  nearBaseHub: boolean;
  upgradeModalOpen: boolean;
  autoSellEnabled: boolean;

  worldNodes: WorldNode[];
  nodesVersion: number;

  inventory: Record<ResourceType, number>;
  storage: Record<ResourceType, number>;
  money: number;

  toolLevel: number;
  backpackLevel: number;
  speedLevel: number;

  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setPointerLocked: (locked: boolean) => void;
  setNearBaseHub: (near: boolean) => void;
  setUpgradeModalOpen: (open: boolean) => void;
  toggleUpgradeModal: () => void;
  toggleAutoSell: () => void;

  hitNode: (id: string) => HitNodeResult;
  respawnExpiredTrees: (nowMs: number) => void;

  sellAllInventory: (sellMultiplier?: number) => void;
  depositAllToStorage: () => void;
  sellAllResources: (sellMultiplier?: number) => void;

  deliverResourceToBase: (resource: ResourceType, sellMultiplier?: number) => void;
  collectTaxes: (amount: number) => void;
  consumeCoalFromGlobal: () => boolean;
  canAffordCost: (cost: UpgradeCost) => boolean;
  spendCost: (cost: UpgradeCost) => boolean;
  refundCost: (cost: UpgradeCost) => void;

  buyToolUpgrade: () => boolean;
  buyBackpackUpgrade: () => boolean;
  buySpeedUpgrade: () => boolean;
}

const initialNodes = generateWorldNodes();

function canPayUpgrade(
  money: number,
  inventory: Record<ResourceType, number>,
  storage: Record<ResourceType, number>,
  cost: UpgradeCost | null
): boolean {
  if (!cost) return false;
  if (money < cost.money) return false;
  for (const res of RESOURCE_ORDER) {
    const req = cost.resources[res] ?? 0;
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
  cost: UpgradeCost
): {
  money: number;
  inventory: Record<ResourceType, number>;
  storage: Record<ResourceType, number>;
} {
  const nextInv = { ...inventory };
  const nextStorage = { ...storage };

  for (const res of RESOURCE_ORDER) {
    let remaining = cost.resources[res] ?? 0;
    if (remaining <= 0) continue;

    // Usa prima il magazzino del Deposito Base, poi lo zaino
    const fromStorage = Math.min(nextStorage[res], remaining);
    nextStorage[res] -= fromStorage;
    remaining -= fromStorage;

    if (remaining > 0) {
      const fromInv = Math.min(nextInv[res], remaining);
      nextInv[res] -= fromInv;
    }
  }

  return {
    money: money - cost.money,
    inventory: nextInv,
    storage: nextStorage,
  };
}

export const useGameStore = create<GameState>((set, get) => ({
  cameraMode: 'strategic',
  pointerLocked: false,
  nearBaseHub: false,
  upgradeModalOpen: false,
  autoSellEnabled: false,

  worldNodes: initialNodes,
  nodesVersion: 0,

  inventory: createEmptyInventory(),
  storage: createEmptyInventory(),
  money: 120,

  toolLevel: 1,
  backpackLevel: 1,
  speedLevel: 1,

  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((state) => ({
      cameraMode: state.cameraMode === 'strategic' ? 'first_person' : 'strategic',
    })),

  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setNearBaseHub: (nearBaseHub) =>
    set((state) => (state.nearBaseHub === nearBaseHub ? state : { nearBaseHub })),

  setUpgradeModalOpen: (upgradeModalOpen) => set({ upgradeModalOpen }),
  toggleUpgradeModal: () => set((state) => ({ upgradeModalOpen: !state.upgradeModalOpen })),
  toggleAutoSell: () => set((state) => ({ autoSellEnabled: !state.autoSellEnabled })),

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
    if (currentTotal >= capacity) {
      emitAlertToast('Zaino pieno! Torna al Deposito Base o potenzia lo zaino', 'warning');
      return { status: 'backpack_full' };
    }

    const nextHp = Math.max(0, target.hp - tool.damage);
    const destroyed = nextHp <= 0;

    // Feedback fisico 3D: schegge + tremolio del nodo
    const [nx, ny, nz] = target.position;
    emitHarvestBurst({
      x: nx,
      y: ny + (target.type === 'wood' ? 1.5 : 0.75) * target.scale,
      z: nz,
      color: def.particleColor,
      count: destroyed ? 18 : 8,
    });
    triggerNodeShake(target.id);

    const updatedNodes = state.worldNodes.slice();
    const updatedNode: WorldNode = {
      ...target,
      hp: nextHp,
      alive: !destroyed,
      respawnAt: destroyed && target.type === 'wood' ? Date.now() + TREE_RESPAWN_MS : undefined,
    };
    updatedNodes[idx] = updatedNode;

    if (!destroyed) {
      set({
        worldNodes: updatedNodes,
        nodesVersion: state.nodesVersion + 1,
      });
      setHoveredNode(updatedNode);
      return { status: 'damaged' };
    }

    const freeSpace = Math.max(0, capacity - currentTotal);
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
    if (currentTotal + gained >= capacity) {
      emitAlertToast('Zaino pieno! Torna al Deposito Base o potenzia lo zaino', 'warning');
    }

    return { status: 'destroyed', gained };
  },

  respawnExpiredTrees: (nowMs) => {
    const state = get();
    let changed = false;
    let nextNodes: WorldNode[] | null = null;

    for (let i = 0; i < state.worldNodes.length; i++) {
      const n = state.worldNodes[i];
      if (!n.alive && n.type === 'wood' && n.respawnAt !== undefined && nowMs >= n.respawnAt) {
        if (!nextNodes) nextNodes = state.worldNodes.slice();
        nextNodes[i] = {
          ...n,
          hp: n.maxHp,
          alive: true,
          respawnAt: undefined,
        };
        changed = true;
      }
    }

    if (changed && nextNodes) {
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
        earned += qty * RESOURCE_DEFS[res].sellValue;
        totalItems += qty;
      }
    }

    if (totalItems === 0) {
      emitAlertToast('Nessuna risorsa nello zaino da vendere', 'info');
      return;
    }

    const finalEarned = Math.round(earned * sellMultiplier);
    const bonusTag = sellMultiplier > 1 ? ' (+15% Mercato)' : '';
    set({
      inventory: createEmptyInventory(),
      money: state.money + finalEarned,
    });
    emitFloatingPopup(`+$${finalEarned} (${totalItems} risorse${bonusTag})`, '#34d399');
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
        earned += qty * RESOURCE_DEFS[res].sellValue;
        totalItems += qty;
      }
    }
    if (totalItems === 0) {
      emitAlertToast('Nessuna risorsa disponibile da vendere', 'info');
      return;
    }
    const finalEarned = Math.round(earned * sellMultiplier);
    set({
      inventory: createEmptyInventory(),
      storage: createEmptyInventory(),
      money: state.money + finalEarned,
    });
    emitFloatingPopup(`+$${finalEarned} (tutto venduto)`, '#34d399');
  },

  deliverResourceToBase: (resource, sellMultiplier = 1) => {
    const state = get();
    if (state.autoSellEnabled) {
      const value = Math.round(RESOURCE_DEFS[resource].sellValue * sellMultiplier);
      set({ money: state.money + value });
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
    set((state) => ({ money: state.money + amount }));
    emitFloatingPopup(`+$${amount} Tasse Cittadine`, '#34d399');
  },

  consumeCoalFromGlobal: () => {
    const state = get();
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
    return canPayUpgrade(state.money, state.inventory, state.storage, cost);
  },

  spendCost: (cost) => {
    const state = get();
    if (!canPayUpgrade(state.money, state.inventory, state.storage, cost)) return false;
    const paid = deductUpgradeCost(state.money, state.inventory, state.storage, cost);
    set(paid);
    return true;
  },

  refundCost: (cost) => {
    const state = get();
    const nextStorage = { ...state.storage };
    for (const res of RESOURCE_ORDER) {
      const amount = cost.resources[res] ?? 0;
      if (amount > 0) {
        nextStorage[res] += amount;
      }
    }
    set({
      money: state.money + cost.money,
      storage: nextStorage,
    });
  },

  buyToolUpgrade: () => {
    const state = get();
    if (state.toolLevel >= TOOL_TIERS.length) return false;
    const nextConfig = TOOL_TIERS[state.toolLevel];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, nextConfig.cost)) return false;

    const paid = deductUpgradeCost(state.money, state.inventory, state.storage, nextConfig.cost!);
    set({
      ...paid,
      toolLevel: nextConfig.level,
    });
    emitAlertToast(`Attrezzo potenziato: ${nextConfig.name}!`, 'success');
    return true;
  },

  buyBackpackUpgrade: () => {
    const state = get();
    if (state.backpackLevel >= BACKPACK_LEVELS.length) return false;
    const nextConfig = BACKPACK_LEVELS[state.backpackLevel];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, nextConfig.cost)) return false;

    const paid = deductUpgradeCost(state.money, state.inventory, state.storage, nextConfig.cost!);
    set({
      ...paid,
      backpackLevel: nextConfig.level,
    });
    emitAlertToast(`Zaino potenziato: capienza ${nextConfig.capacity}!`, 'success');
    return true;
  },

  buySpeedUpgrade: () => {
    const state = get();
    if (state.speedLevel >= SPEED_LEVELS.length) return false;
    const nextConfig = SPEED_LEVELS[state.speedLevel];
    if (!canPayUpgrade(state.money, state.inventory, state.storage, nextConfig.cost)) return false;

    const paid = deductUpgradeCost(state.money, state.inventory, state.storage, nextConfig.cost!);
    set({
      ...paid,
      speedLevel: nextConfig.level,
    });
    emitAlertToast(`Mobilità potenziata: ${nextConfig.name}!`, 'success');
    return true;
  },
}));
