import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { runtimeStats } from '../store/runtimeStats';
import { useGameStore } from '../store/useGameStore';

/**
 * Calcola FPS reali, Draw Calls e Triangoli effettivi della scena 3D (immuni dal reset
 * di `gl.info` del pass finale di EffectComposer) + Nodi Risorse attivi.
 * Zero useState nel loop 3D (Regola 1 di ARCHITECTURE.md).
 */
export function StatsTracker() {
  const { gl, scene } = useThree();
  const framesRef = useRef(0);
  const elapsedRef = useRef(0);
  const sceneScanAccumRef = useRef(0.5);

  useFrame((_, delta) => {
    framesRef.current += 1;
    elapsedRef.current += delta;
    sceneScanAccumRef.current += delta;

    if (elapsedRef.current >= 0.25) {
      const fps = framesRef.current / elapsedRef.current;
      runtimeStats.fps = Math.round(fps);
      runtimeStats.frameTimeMs = Number(((elapsedRef.current / framesRef.current) * 1000).toFixed(1));
      runtimeStats.geometries = gl.info.memory.geometries;
      runtimeStats.textures = gl.info.memory.textures;

      framesRef.current = 0;
      elapsedRef.current = 0;
    }

    if (sceneScanAccumRef.current >= 0.5) {
      sceneScanAccumRef.current = 0;

      let drawCalls = 0;
      let triangles = 0;

      scene.traverse((obj) => {
        if (!obj.visible) return;
        if (obj instanceof THREE.InstancedMesh) {
          drawCalls += 1;
          const geo = obj.geometry;
          const triPerInstance = geo.index
            ? geo.index.count / 3
            : (geo.attributes.position?.count ?? 0) / 3;
          triangles += Math.round(triPerInstance * obj.count);
        } else if (obj instanceof THREE.Mesh) {
          drawCalls += 1;
          const geo = obj.geometry;
          const tri = geo.index
            ? geo.index.count / 3
            : (geo.attributes.position?.count ?? 0) / 3;
          triangles += Math.round(tri);
        }
      });

      const nodes = useGameStore.getState().worldNodes;
      let aliveCount = 0;
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].alive) aliveCount++;
      }

      runtimeStats.drawCalls = drawCalls;
      runtimeStats.triangles = triangles;
      runtimeStats.activeNodes = aliveCount;
    }
  });

  return null;
}
