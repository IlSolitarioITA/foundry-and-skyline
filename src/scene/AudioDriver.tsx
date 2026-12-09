import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { audioEngine } from '../engine/audioEngine';
import { getDistanceToRiver } from '../engine/terrain';
import { timeSyncState } from '../store/timeState';
import { useSettingsStore } from '../store/useSettingsStore';

/**
 * Collega AudioContext allo sblocco sul primo gesto utente, sincronizza volumi
 * e aggiorna l'audio ambientale (fiume, vento, fauna giorno/notte) in useFrame senza useState.
 */
export function AudioDriver() {
  const { camera } = useThree();
  const audioMuted = useSettingsStore((s) => s.audioMuted);
  const masterVolume = useSettingsStore((s) => s.masterVolume);
  const ambientVolume = useSettingsStore((s) => s.ambientVolume);
  const sfxVolume = useSettingsStore((s) => s.sfxVolume);

  useEffect(() => {
    const unlock = () => audioEngine.ensureUnlocked();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    audioEngine.updateSettings({
      muted: audioMuted,
      master: masterVolume,
      ambient: ambientVolume,
      sfx: sfxVolume,
    });
  }, [audioMuted, masterVolume, ambientVolume, sfxVolume]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const riverDist = getDistanceToRiver(camera.position.x, camera.position.z);
    audioEngine.updateAmbience(dt, riverDist, timeSyncState.nightFactor);
  });

  return null;
}
