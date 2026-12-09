import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { runtimeStats } from '../store/runtimeStats';

/**
 * Legge gl.info e FPS reali nel loop 3D scrivendo su `runtimeStats`
 * senza mai invocare useState (Regola 1 di ARCHITECTURE.md).
 */
export function StatsTracker() {
  const framesRef = useRef(0);
  const elapsedRef = useRef(0);

  useFrame(({ gl }, delta) => {
    framesRef.current += 1;
    elapsedRef.current += delta;

    if (elapsedRef.current >= 0.25) {
      const fps = framesRef.current / elapsedRef.current;
      runtimeStats.fps = Math.round(fps);
      runtimeStats.frameTimeMs = Number(((elapsedRef.current / framesRef.current) * 1000).toFixed(1));
      runtimeStats.drawCalls = gl.info.render.calls;
      runtimeStats.triangles = gl.info.render.triangles;
      runtimeStats.geometries = gl.info.memory.geometries;
      runtimeStats.textures = gl.info.memory.textures;

      framesRef.current = 0;
      elapsedRef.current = 0;
    }
  });

  return null;
}
