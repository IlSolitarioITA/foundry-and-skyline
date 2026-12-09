/**
 * Stato temporale continuo (0..24 ore) mutato in `useFrame` senza useState (Regola 1).
 * 1 giorno di gioco = 8 minuti reali (480s) a velocità 1x.
 */
export const GAME_HOURS_PER_REAL_SEC = 24 / 480;

export const timeSyncState = {
  dayNumber: 1,
  timeOfDay: 10.5, // 10:30 del mattino all'avvio
  /** 0 = pieno giorno, 1 = piena notte (transizione morbida alba/tramonto) */
  nightFactor: 0,
  /** True quando timeOfDay < 6.5 || timeOfDay > 19.0 */
  isNight: false,
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function updateNightFactor(): void {
  const h = timeSyncState.timeOfDay;
  timeSyncState.isNight = h < 6.5 || h > 19.0;

  if (h >= 18.2 && h <= 19.8) {
    timeSyncState.nightFactor = smoothstep(18.2, 19.8, h);
  } else if (h >= 5.5 && h <= 7.0) {
    timeSyncState.nightFactor = 1 - smoothstep(5.5, 7.0, h);
  } else if (h > 19.8 || h < 5.5) {
    timeSyncState.nightFactor = 1;
  } else {
    timeSyncState.nightFactor = 0;
  }
}

export function formatClock(timeOfDay: number): string {
  const totalMinutes = Math.floor(((timeOfDay % 24) + 24) % 24 * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

updateNightFactor();
