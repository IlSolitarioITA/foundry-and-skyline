import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { subscribeHarvestBurst } from '../store/harvestFeedback';

const MAX_PARTICLES = 140;

interface ParticleSlot {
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
  life: number;
  maxLife: number;
  baseScale: number;
}

const dummy = new THREE.Object3D();
const tempColor = new THREE.Color();

/**
 * Schegge e particelle 3D PBR da scavo/abbattimento in un unico InstancedMesh.
 * Zero allocazioni per frame e zero useState in useFrame (Regole 1 & 3).
 */
export function HarvestParticles() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const cursorRef = useRef(0);

  const poolRef = useRef<ParticleSlot[]>(
    Array.from({ length: MAX_PARTICLES }, () => ({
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
      life: 0,
      maxLife: 0.6,
      baseScale: 0.14,
    }))
  );

  const { geometry, material } = useMemo(() => {
    const rock = getProceduralPBR('rock');
    const geo = new THREE.DodecahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.78,
      metalness: 0.12,
    });
    return { geometry: geo, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Nascondi tutti gli slot all'avvio
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    dummy.position.set(0, -999, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  // Ascolta gli eventi burst di mining/taglio
  useEffect(() => {
    return subscribeHarvestBurst((ev) => {
      const mesh = meshRef.current;
      const pool = poolRef.current;
      tempColor.set(ev.color);

      for (let k = 0; k < ev.count; k++) {
        const idx = cursorRef.current;
        cursorRef.current = (cursorRef.current + 1) % MAX_PARTICLES;

        const p = pool[idx];
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.6 + Math.random() * 3.4;

        p.active = true;
        p.x = ev.x + (Math.random() - 0.5) * 0.55;
        p.y = ev.y + (Math.random() - 0.5) * 0.45;
        p.z = ev.z + (Math.random() - 0.5) * 0.55;
        p.vx = Math.cos(angle) * speed;
        p.vy = 2.6 + Math.random() * 3.8;
        p.vz = Math.sin(angle) * speed;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.rz = Math.random() * Math.PI;
        p.vrx = (Math.random() - 0.5) * 10;
        p.vry = (Math.random() - 0.5) * 10;
        p.maxLife = 0.48 + Math.random() * 0.36;
        p.life = p.maxLife;
        p.baseScale = 0.7 + Math.random() * 0.85;

        if (mesh) {
          mesh.setColorAt(idx, tempColor);
        }
      }

      if (mesh && mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    });
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);
    const pool = poolRef.current;
    let dirty = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = pool[i];
      if (!p.active) continue;

      dirty = true;
      p.life -= dt;

      if (p.life <= 0) {
        p.active = false;
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      p.vy -= 15.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      const s = p.baseScale * Math.min(1, (p.life / p.maxLife) * 1.4);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, MAX_PARTICLES]}
      frustumCulled={false}
    />
  );
}
