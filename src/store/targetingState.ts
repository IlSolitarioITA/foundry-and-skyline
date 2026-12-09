import type { WorldNode } from '../engine/worldNodes';

/**
 * Stato mutabile ad alta frequenza per camera sync e nodo mirato.
 * Evita qualsiasi chiamata useState/setState nel loop 3D useFrame (Regola 1).
 */
export const cameraSyncState = {
  /** Ultimo punto osservato dalla camera strategica sul terreno. */
  strategicTargetX: 4,
  strategicTargetZ: 0,
  /** Ultima posizione del giocatore in prima persona. */
  playerX: 4,
  playerY: 2.3,
  playerZ: 0,
  playerYaw: 0,
};

type TargetListener = (node: WorldNode | null) => void;

let currentHoveredNode: WorldNode | null = null;
const listeners = new Set<TargetListener>();

export function setHoveredNode(node: WorldNode | null): void {
  const prevId = currentHoveredNode?.id ?? null;
  const nextId = node?.id ?? null;
  const prevHp = currentHoveredNode?.hp ?? -1;
  const nextHp = node?.hp ?? -1;

  if (prevId === nextId && prevHp === nextHp) return;

  currentHoveredNode = node;
  listeners.forEach((fn) => fn(node));
}

export function getHoveredNode(): WorldNode | null {
  return currentHoveredNode;
}

export function subscribeHoveredNode(listener: TargetListener): () => void {
  listeners.add(listener);
  listener(currentHoveredNode);
  return () => {
    listeners.delete(listener);
  };
}
