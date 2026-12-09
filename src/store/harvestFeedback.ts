export interface ParticleBurstEvent {
  x: number;
  y: number;
  z: number;
  color: string;
  count: number;
}

export interface FallingTreeEvent {
  x: number;
  y: number;
  z: number;
  scale: number;
  scaleY: number;
  rotationY: number;
  fallDirX: number;
  fallDirZ: number;
  canopyShade: number;
}

export interface FractureBurstEvent {
  x: number;
  y: number;
  z: number;
  color: string;
  count: number;
  spread?: number;
}

export interface FloatingPopupEvent {
  id: number;
  text: string;
  color: string;
}

export interface AlertToastEvent {
  id: number;
  message: string;
  tone: 'warning' | 'info' | 'success';
}

type BurstListener = (ev: ParticleBurstEvent) => void;
type FallingTreeListener = (ev: FallingTreeEvent) => void;
type FractureListener = (ev: FractureBurstEvent) => void;
type PopupListener = (ev: FloatingPopupEvent) => void;
type AlertListener = (ev: AlertToastEvent) => void;

const burstListeners = new Set<BurstListener>();
const fallingTreeListeners = new Set<FallingTreeListener>();
const fractureListeners = new Set<FractureListener>();
const popupListeners = new Set<PopupListener>();
const alertListeners = new Set<AlertListener>();

let nextEventId = 1;

/** Stato mutabile per animazioni 3D ad alta frequenza (zero useState in useFrame). */
export const toolAnimState = {
  swingTimer: 0,
  swingDuration: 0.28,
  isMiningHeld: false,
  shakingNodeId: null as string | null,
  shakeTimer: 0,
};

/** Mappa ID edificio -> timestamp performance.now() di posa per animazione elastica 0.25s. */
export const buildingSpawnTimestamps = new Map<string, number>();

export function markBuildingSpawned(buildingId: string): void {
  buildingSpawnTimestamps.set(buildingId, performance.now());
}

export function triggerToolSwing(duration = 0.26): void {
  toolAnimState.swingDuration = Math.max(0.12, duration);
  toolAnimState.swingTimer = toolAnimState.swingDuration;
}

export function triggerNodeShake(nodeId: string): void {
  toolAnimState.shakingNodeId = nodeId;
  toolAnimState.shakeTimer = 0.16;
}

export function emitHarvestBurst(ev: ParticleBurstEvent): void {
  burstListeners.forEach((fn) => fn(ev));
}

export function subscribeHarvestBurst(fn: BurstListener): () => void {
  burstListeners.add(fn);
  return () => burstListeners.delete(fn);
}

export function emitFallingTree(ev: FallingTreeEvent): void {
  fallingTreeListeners.forEach((fn) => fn(ev));
}

export function subscribeFallingTree(fn: FallingTreeListener): () => void {
  fallingTreeListeners.add(fn);
  return () => fallingTreeListeners.delete(fn);
}

export function emitFractureBurst(ev: FractureBurstEvent): void {
  fractureListeners.forEach((fn) => fn(ev));
}

export function subscribeFractureBurst(fn: FractureListener): () => void {
  fractureListeners.add(fn);
  return () => fractureListeners.delete(fn);
}

export function emitFloatingPopup(text: string, color: string): void {
  const ev: FloatingPopupEvent = { id: nextEventId++, text, color };
  popupListeners.forEach((fn) => fn(ev));
}

export function subscribeFloatingPopup(fn: PopupListener): () => void {
  popupListeners.add(fn);
  return () => popupListeners.delete(fn);
}

export function emitAlertToast(message: string, tone: AlertToastEvent['tone'] = 'warning'): void {
  const ev: AlertToastEvent = { id: nextEventId++, message, tone };
  alertListeners.forEach((fn) => fn(ev));
}

export function subscribeAlertToast(fn: AlertListener): () => void {
  alertListeners.add(fn);
  return () => alertListeners.delete(fn);
}
