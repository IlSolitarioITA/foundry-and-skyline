import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { getTerrainHeight } from '../engine/terrain';
import { subscribeFractureBurst } from '../store/harvestFeedback';

const MAX_DEBRIS = 120;

interface DebrisSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  grounded: boolean;
  restTimer: number;
  color: string;
}

const dummy = new THREE.Object3D();
const tempColor = new THREE.Color();

/**
 * Frammenti rocciosi e detriti di demolizione in un unico InstancedMesh PBR
 * con fisica balistica reale, rimbalzo su getTerrainHeight(x, z) e riposo ~1.5s prima di svanire.
 */
export function FractureDebris() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const cursorRef = useRef(0);

  const poolRef = useRef<DebrisSlot[]>(
    Array.from({ length: MAX_DEBRIS }, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      scale: 0.25,
      grounded: false,
      restTimer: 0,
      color: '#94a3b8',
    }))
  );

  const { geometry, material } = useMemo(() => {
    const rock = getProceduralPBR('rock');
    const geo = new THREE.DodecahedronGeometry(0.28, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: rock.map,
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.82,
      metalness: 0.16,
    });
    return { geometry: geo, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useEffect(() => {
    return subscribeFractureBurst((ev) => {
      const pool = poolRef.current;
      const spread = ev.spread ?? 1.0;

      for (let k = 0; k < ev.count; k++) {
        const idx = cursorRef.current;
        cursorRef.current = (cursorRef.current + 1) % MAX_DEBRIS;
        const p = pool[idx];

        const angle = (k / Math.max(1, ev.count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
        const horizSpeed = (1.8 + Math.random() * 2.8) * spread;

        p.active = true;
        p.x = ev.x + Math.cos(angle) * 0.35;
        p.y = ev.y + Math.random() * 0.4;
        p.z = ev.z + Math.sin(angle) * 0.35;
        p.vx = Math.cos(angle) * horizSpeed;
        p.vy = 2.8 + Math.random() * 3.6;
        p.vz = Math.sin(angle) * horizSpeed;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.rz = Math.random() * Math.PI;
        p.vrx = (Math.random() - 0.5) * 11;
        p.vry = (Math.random() - 0.5) * 11;
        p.vrz = (Math.random() - 0.5) * 9;
        p.scale = 0.65 + Math.random() * 0.85;
        p.grounded = false;
        p.restTimer = 0;
        p.color = ev.color;
      }
    });
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);
    const pool = poolRef.current;
    let activeCount = 0;

    for (let i = 0; i < MAX_DEBRIS; i++) {
      const p = pool[i];
      if (!p.active) continue;

      if (!p.grounded) {
        p.vy -= 18.0 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;

        const floorY = getTerrainHeight(p.x, p.z) + 0.16 * p.scale;
        if (p.y <= floorY) {
          p.y = floorY;
          if (Math.abs(p.vy) > 1.2) {
            p.vy = -p.vy * 0.36;
            p.vx *= 0.62;
            p.vz *= 0.62;
            p.vrx *= 0.55;
            p.vry *= 0.55;
            p.vrz *= 0.55;
          } else {
            p.vy = 0;
            p.vx = 0;
            p.vz = 0;
            p.grounded = true;
          }
        }
      } else {
        p.restTimer += dt;
        if (p.restTimer >= 2.0) {
          p.active = false;
          continue;
        }
      }

      // Resta a terra ~1.5s poi svanisce negli ultimi 0.5s
      const fade = p.grounded && p.restTimer > 1.5 ? Math.max(0, 1 - (p.restTimer - 1.5) / 0.5) : 1;
      const finalScale = p.scale * fade;

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(finalScale, finalScale * 0.78, finalScale);
      dummy.updateMatrix();

      mesh.setMatrixAt(activeCount, dummy.matrix);
      tempColor.set(p.color);
      mesh.setColorAt(activeCount, tempColor);
      activeCount++;
    }

    mesh.count = activeCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, MAX_DEBRIS]}
      count={0}
      castShadow
      frustumCulled={false}
    />
  );
}
