export interface ParticleBurstEvent {
  x: number;
  y: number;
  z: number;
  color: string;
  count: number;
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
type PopupListener = (ev: FloatingPopupEvent) => void;
type AlertListener = (ev: AlertToastEvent) => void;

const burstListeners = new Set<BurstListener>();
const popupListeners = new Set<PopupListener>();
const alertListeners = new Set<AlertListener>();

let nextEventId = 1;

/** Stato mutabile per animazioni 3D ad alta frequenza (zero useState in useFrame). */
export const toolAnimState = {
  /** 0 = fermo, >0 = fase di colpo/vibrazione in corso (secondi residui) */
  swingTimer: 0,
  swingDuration: 0.28,
  /** True mentre l'utente tiene premuto per scavare (utile per trivella/laser) */
  isMiningHeld: false,
  /** Ultimo nodo colpito (per leggero tremolio locale) */
  shakingNodeId: null as string | null,
  shakeTimer: 0,
};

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
