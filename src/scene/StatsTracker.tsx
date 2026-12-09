import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { runtimeStats } from '../store/runtimeStats';

/**
 * Legge FPS, Draw Calls e Triangoli reali della scena 3D intercettando il pass
 * `gl.render(scene, camera)` PRIMA che il pass finale di Post-Processing azzeri `gl.info`.
 * Zero useState nel loop 3D (Regola 1 di ARCHITECTURE.md).
 */
export function StatsTracker() {
  const { gl, scene } = useThree();
  const framesRef = useRef(0);
  const elapsedRef = useRef(0);
  const sceneRenderStatsRef = useRef({ calls: 0, triangles: 0 });

  useEffect(() => {
    const originalRender = gl.render.bind(gl);

    gl.render = (s, c) => {
      originalRender(s, c);
      if (s === scene) {
        sceneRenderStatsRef.current.calls = gl.info.render.calls;
        sceneRenderStatsRef.current.triangles = gl.info.render.triangles;
      }
    };

    return () => {
      gl.render = originalRender;
    };
  }, [gl, scene]);

  useFrame((_, delta) => {
    framesRef.current += 1;
    elapsedRef.current += delta;

    if (elapsedRef.current >= 0.25) {
      const fps = framesRef.current / elapsedRef.current;
      runtimeStats.fps = Math.round(fps);
      runtimeStats.frameTimeMs = Number(((elapsedRef.current / framesRef.current) * 1000).toFixed(1));
      runtimeStats.drawCalls = sceneRenderStatsRef.current.calls;
      runtimeStats.triangles = sceneRenderStatsRef.current.triangles;
      runtimeStats.geometries = gl.info.memory.geometries;
      runtimeStats.textures = gl.info.memory.textures;

      framesRef.current = 0;
      elapsedRef.current = 0;
    }
  });

  return null;
}
