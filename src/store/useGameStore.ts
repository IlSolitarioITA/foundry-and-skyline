import { create } from 'zustand';
import { generateWorldNodes, type WorldNode } from '../engine/worldNodes';

export type CameraMode = 'strategic' | 'first_person';

interface GameState {
  cameraMode: CameraMode;
  pointerLocked: boolean;
  worldNodes: WorldNode[];
  nodesVersion: number;

  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setPointerLocked: (locked: boolean) => void;
  damageNode: (id: string, amount: number) => void;
}

const initialNodes = generateWorldNodes();

export const useGameStore = create<GameState>((set) => ({
  cameraMode: 'strategic',
  pointerLocked: false,
  worldNodes: initialNodes,
  nodesVersion: 0,

  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((state) => ({
      cameraMode: state.cameraMode === 'strategic' ? 'first_person' : 'strategic',
    })),

  setPointerLocked: (pointerLocked) => set({ pointerLocked }),

  damageNode: (id, amount) =>
    set((state) => {
      const idx = state.worldNodes.findIndex((n) => n.id === id);
      if (idx === -1) return state;
      const target = state.worldNodes[idx];
      if (!target.alive) return state;

      const nextHp = Math.max(0, target.hp - amount);
      const updated = state.worldNodes.slice();
      updated[idx] = {
        ...target,
        hp: nextHp,
        alive: nextHp > 0,
      };
      return {
        worldNodes: updated,
        nodesVersion: state.nodesVersion + 1,
      };
    }),
}));
