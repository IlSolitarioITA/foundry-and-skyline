import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { audioEngine } from '../engine/audioEngine';
import { getTerrainHeight } from '../engine/terrain';
import {
  emitHarvestBurst,
  subscribeFallingTree,
} from '../store/harvestFeedback';

const MAX_FALLING_TREES = 16;
const TARGET_FALL_ANGLE = THREE.MathUtils.degToRad(88);

type FallPhase = 'falling' | 'bouncing' | 'settled' | 'dissolving';

interface FallingTreeSlot {
  active: boolean;
  phase: FallPhase;
  x: number;
  y: number;
  z: number;
  scale: number;
  scaleY: number;
  fallYaw: number;
  fallDirX: number;
  fallDirZ: number;
  tiltAngle: number;
  angularVel: number;
  rollAngle: number;
  rollVel: number;
  lateralSlide: number;
  phaseTimer: number;
  canopyShade: number;
}

const dummy = new THREE.Object3D();
const tempColor = new THREE.Color();
const fallQuat = new THREE.Quaternion();
const yawQuat = new THREE.Quaternion();
const tiltQuat = new THREE.Quaternion();
const rollQuat = new THREE.Quaternion();
const yAxis = new THREE.Vector3(0, 1, 0);
const xAxis = new THREE.Vector3(1, 0, 0);

/**
 * Animazione fisica reale di abbattimento alberi in InstancedMesh (zero useState in useFrame):
 * caduta con accelerazione gravitazionale fino a ~88°, impatto col terreno (tonfo + sbuffo foglie),
 * rimbalzo/rotolamento, riposo a terra per 2.2s e dissolvenza morbida.
 */
export function FallingTrees() {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyLowRef = useRef<THREE.InstancedMesh>(null);
  const canopyHighRef = useRef<THREE.InstancedMesh>(null);
  const cursorRef = useRef(0);

  const poolRef = useRef<FallingTreeSlot[]>(
    Array.from({ length: MAX_FALLING_TREES }, () => ({
      active: false,
      phase: 'falling',
      x: 0,
      y: -999,
      z: 0,
      scale: 1,
      scaleY: 1,
      fallYaw: 0,
      fallDirX: 1,
      fallDirZ: 0,
      tiltAngle: 0,
      angularVel: 0,
      rollAngle: 0,
      rollVel: 0,
      lateralSlide: 0,
      phaseTimer: 0,
      canopyShade: 1,
    }))
  );

  const assets = useMemo(() => {
    const dirt = getProceduralPBR('dirt');
    const foliage = getProceduralPBR('foliage');

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.55, 7);
    trunkGeo.translate(0, 0.78, 0);

    const canopyLowGeo = new THREE.ConeGeometry(1.55, 3.2, 8);
    canopyLowGeo.translate(0, 2.55, 0);

    const canopyHighGeo = new THREE.ConeGeometry(1.08, 2.55, 8);
    canopyHighGeo.translate(0, 4.15, 0);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#6b4f3a',
      map: dirt.map,
      normalMap: dirt.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: dirt.roughnessMap,
      roughness: 0.94,
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: foliage.map,
      normalMap: foliage.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: foliage.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });

    return { trunkGeo, canopyLowGeo, canopyHighGeo, trunkMat, canopyMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.trunkGeo.dispose();
      assets.canopyLowGeo.dispose();
      assets.canopyHighGeo.dispose();
      assets.trunkMat.dispose();
      assets.canopyMat.dispose();
    };
  }, [assets]);

  useEffect(() => {
    return subscribeFallingTree((ev) => {
      const idx = cursorRef.current;
      cursorRef.current = (cursorRef.current + 1) % MAX_FALLING_TREES;
      const slot = poolRef.current[idx];

      slot.active = true;
      slot.phase = 'falling';
      slot.x = ev.x;
      slot.y = ev.y + 0.34 * ev.scale;
      slot.z = ev.z;
      slot.scale = ev.scale;
      slot.scaleY = ev.scaleY;
      slot.fallDirX = ev.fallDirX;
      slot.fallDirZ = ev.fallDirZ;
      slot.fallYaw = Math.atan2(ev.fallDirX, ev.fallDirZ);
      slot.tiltAngle = 0.04;
      slot.angularVel = 0.55;
      slot.rollAngle = 0;
      slot.rollVel = (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.8);
      slot.lateralSlide = 0;
      slot.phaseTimer = 0;
      slot.canopyShade = ev.canopyShade;
    });
  }, []);

  useFrame((_, delta) => {
    const tMesh = trunkRef.current;
    const cLowMesh = canopyLowRef.current;
    const cHighMesh = canopyHighRef.current;
    if (!tMesh || !cLowMesh || !cHighMesh) return;

    const dt = Math.min(delta, 0.05);
    const pool = poolRef.current;
    let activeCount = 0;

    for (let i = 0; i < MAX_FALLING_TREES; i++) {
      const s = pool[i];
      if (!s.active) continue;

      let sinkOffset = 0;
      let shrink = 1;

      if (s.phase === 'falling') {
        s.angularVel += (2.4 + Math.sin(s.tiltAngle) * 5.8) * dt;
        s.tiltAngle += s.angularVel * dt;

        if (s.tiltAngle >= TARGET_FALL_ANGLE) {
          s.tiltAngle = TARGET_FALL_ANGLE;
          s.angularVel = -s.angularVel * 0.24;
          s.phase = 'bouncing';
          s.phaseTimer = 0;

          // Impatto al suolo: tonfo audio + sbuffo di foglie e polvere lungo la chioma
          audioEngine.playTreeThud();
          const crownDist = 3.1 * s.scaleY;
          const cx = s.x + s.fallDirX * crownDist;
          const cz = s.z + s.fallDirZ * crownDist;
          const cy = getTerrainHeight(cx, cz) + 0.45;
          emitHarvestBurst({ x: cx, y: cy, z: cz, color: '#4c8c42', count: 16 });
          emitHarvestBurst({ x: cx, y: cy - 0.15, z: cz, color: '#8f7a62', count: 8 });
        }
      } else if (s.phase === 'bouncing') {
        s.phaseTimer += dt;
        s.angularVel += 12.5 * dt;
        s.tiltAngle += s.angularVel * dt;
        if (s.tiltAngle > TARGET_FALL_ANGLE) {
          s.tiltAngle = TARGET_FALL_ANGLE;
          s.angularVel = -s.angularVel * 0.25;
        }
        s.rollAngle += s.rollVel * dt;
        s.rollVel *= Math.exp(-3.6 * dt);
        s.lateralSlide += s.rollVel * 0.16 * dt;

        if (s.phaseTimer >= 0.55) {
          s.tiltAngle = TARGET_FALL_ANGLE;
          s.phase = 'settled';
          s.phaseTimer = 0;
        }
      } else if (s.phase === 'settled') {
        s.phaseTimer += dt;
        if (s.phaseTimer >= 2.2) {
          s.phase = 'dissolving';
          s.phaseTimer = 0;
        }
      } else {
        // dissolving (0.85s)
        s.phaseTimer += dt;
        const p = Math.min(1, s.phaseTimer / 0.85);
        sinkOffset = -p * 0.55;
        shrink = 1 - p;
        if (p >= 1) {
          s.active = false;
          continue;
        }
      }

      // Direzione laterale per il piccolo rotolamento sul terreno
      const sideX = -s.fallDirZ;
      const sideZ = s.fallDirX;
      const px = s.x + sideX * s.lateralSlide;
      const pz = s.z + sideZ * s.lateralSlide;
      const py = s.y + sinkOffset;

      yawQuat.setFromAxisAngle(yAxis, s.fallYaw);
      tiltQuat.setFromAxisAngle(xAxis, s.tiltAngle);
      rollQuat.setFromAxisAngle(yAxis, s.rollAngle);
      fallQuat.copy(yawQuat).multiply(tiltQuat).multiply(rollQuat);

      dummy.position.set(px, py, pz);
      dummy.quaternion.copy(fallQuat);
      dummy.scale.set(s.scale * shrink, s.scaleY * shrink, s.scale * shrink);
      dummy.updateMatrix();

      tMesh.setMatrixAt(activeCount, dummy.matrix);
      cLowMesh.setMatrixAt(activeCount, dummy.matrix);
      cHighMesh.setMatrixAt(activeCount, dummy.matrix);

      tempColor.setRGB(0.22 * s.canopyShade, 0.4 * s.canopyShade, 0.21 * s.canopyShade);
      cLowMesh.setColorAt(activeCount, tempColor);
      cHighMesh.setColorAt(activeCount, tempColor);

      activeCount++;
    }

    tMesh.count = activeCount;
    cLowMesh.count = activeCount;
    cHighMesh.count = activeCount;
    tMesh.instanceMatrix.needsUpdate = true;
    cLowMesh.instanceMatrix.needsUpdate = true;
    cHighMesh.instanceMatrix.needsUpdate = true;
    if (cLowMesh.instanceColor) cLowMesh.instanceColor.needsUpdate = true;
    if (cHighMesh.instanceColor) cHighMesh.instanceColor.needsUpdate = true;
  });

  return (
    <group name="falling-trees">
      <instancedMesh
        ref={trunkRef}
        args={[assets.trunkGeo, assets.trunkMat, MAX_FALLING_TREES]}
        count={0}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={canopyLowRef}
        args={[assets.canopyLowGeo, assets.canopyMat, MAX_FALLING_TREES]}
        count={0}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={canopyHighRef}
        args={[assets.canopyHighGeo, assets.canopyMat, MAX_FALLING_TREES]}
        count={0}
        castShadow
        frustumCulled={false}
      />
    </group>
  );
}
