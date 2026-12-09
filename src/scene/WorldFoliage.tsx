import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';
import { getDistanceToRiver, getTerrainHeight, getTerrainSlope } from '../engine/terrain';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { useSettingsStore, type FoliageDensity } from '../store/useSettingsStore';

const TREE_COUNTS: Record<FoliageDensity, number> = {
  low: 220,
  medium: 480,
  high: 820,
};

const ROCK_COUNTS: Record<FoliageDensity, number> = {
  low: 70,
  medium: 140,
  high: 230,
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
  tint: THREE.Color;
}

/**
 * Foreste perimetrali e rocce di cava renderizzate al 100% con InstancedMesh
 * (Regola 3 di ARCHITECTURE.md) e materiali PBR con normal/roughness procedurali.
 */
export function WorldFoliage() {
  const foliageDensity = useSettingsStore((s) => s.foliageDensity);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyLowRef = useRef<THREE.InstancedMesh>(null);
  const canopyHighRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);

  const { trees, rocks } = useMemo(() => {
    const rand = mulberry32(42197);
    const half = GAME_CONFIG.world.size * 0.5 - 5;
    const waterLevel = GAME_CONFIG.world.waterLevel;

    const targetTrees = TREE_COUNTS[foliageDensity];
    const targetRocks = ROCK_COUNTS[foliageDensity];

    const treeList: InstanceTransform[] = [];
    const rockList: InstanceTransform[] = [];

    let attempts = 0;
    while (treeList.length < targetTrees && attempts < targetTrees * 14) {
      attempts++;
      const x = (rand() * 2 - 1) * half;
      const z = (rand() * 2 - 1) * half;

      // Mantieni libera la vallata pianeggiante centrale per città e fabbriche
      const valleyDist = Math.hypot((x + 12) / 46, z / 50);
      if (valleyDist < 0.88) continue;

      const y = getTerrainHeight(x, z);
      if (y < waterLevel + 1.4 || y > 16.5) continue;

      const slope = getTerrainSlope(x, z);
      if (slope > 0.24) continue;

      if (getDistanceToRiver(x, z) < 14) continue;

      const s = 0.8 + rand() * 0.75;
      const shade = 0.84 + rand() * 0.32;
      treeList.push({
        x,
        y: y - 0.15,
        z,
        scaleX: s,
        scaleY: s * (0.9 + rand() * 0.3),
        scaleZ: s,
        rotY: rand() * Math.PI * 2,
        tint: new THREE.Color().setRGB(0.22 * shade, 0.39 * shade, 0.21 * shade),
      });
    }

    attempts = 0;
    while (rockList.length < targetRocks && attempts < targetRocks * 14) {
      attempts++;
      const x = (rand() * 2 - 1) * half;
      const z = (rand() * 2 - 1) * half;

      const valleyDist = Math.hypot((x + 12) / 50, z / 54);
      if (valleyDist < 0.82 && getDistanceToRiver(x, z) > 19) continue;

      const y = getTerrainHeight(x, z);
      if (y < waterLevel - 0.3) continue;

      const s = 0.65 + rand() * 1.85;
      const tone = 0.72 + rand() * 0.35;
      rockList.push({
        x,
        y: y - s * 0.25,
        z,
        scaleX: s * (0.85 + rand() * 0.5),
        scaleY: s * (0.55 + rand() * 0.45),
        scaleZ: s * (0.85 + rand() * 0.5),
        rotY: rand() * Math.PI * 2,
        tint: new THREE.Color().setRGB(tone, tone * 0.98, tone * 0.95),
      });
    }

    return { trees: treeList, rocks: rockList };
  }, [foliageDensity]);

  const { trunkGeo, canopyLowGeo, canopyHighGeo, rockGeo, trunkMat, canopyMat, rockMat } =
    useMemo(() => {
      const dirtPbr = getProceduralPBR('dirt');
      const grassPbr = getProceduralPBR('grass');
      const rockPbr = getProceduralPBR('rock');

      const tGeo = new THREE.CylinderGeometry(0.18, 0.3, 1.8, 7);
      tGeo.translate(0, 0.9, 0);

      const cLow = new THREE.ConeGeometry(1.55, 3.2, 8);
      cLow.translate(0, 2.8, 0);

      const cHigh = new THREE.ConeGeometry(1.1, 2.6, 8);
      cHigh.translate(0, 4.4, 0);

      const rGeo = new THREE.DodecahedronGeometry(1.0, 1);

      const tMat = new THREE.MeshStandardMaterial({
        color: '#6b4f3a',
        map: dirtPbr.map,
        normalMap: dirtPbr.normalMap,
        roughnessMap: dirtPbr.roughnessMap,
        roughness: 0.94,
        metalness: 0.0,
      });

      const cMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: grassPbr.map,
        normalMap: grassPbr.normalMap,
        roughnessMap: grassPbr.roughnessMap,
        roughness: 0.88,
        metalness: 0.0,
      });

      const rMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: rockPbr.map,
        normalMap: rockPbr.normalMap,
        roughnessMap: rockPbr.roughnessMap,
        roughness: 0.86,
        metalness: 0.04,
      });

      return {
        trunkGeo: tGeo,
        canopyLowGeo: cLow,
        canopyHighGeo: cHigh,
        rockGeo: rGeo,
        trunkMat: tMat,
        canopyMat: cMat,
        rockMat: rMat,
      };
    }, []);

  useEffect(() => {
    return () => {
      trunkGeo.dispose();
      canopyLowGeo.dispose();
      canopyHighGeo.dispose();
      rockGeo.dispose();
      trunkMat.dispose();
      canopyMat.dispose();
      rockMat.dispose();
    };
  }, [trunkGeo, canopyLowGeo, canopyHighGeo, rockGeo, trunkMat, canopyMat, rockMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (trunkRef.current && canopyLowRef.current && canopyHighRef.current) {
      trees.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scaleX, t.scaleY, t.scaleZ);
        dummy.updateMatrix();

        trunkRef.current!.setMatrixAt(i, dummy.matrix);
        canopyLowRef.current!.setMatrixAt(i, dummy.matrix);
        canopyHighRef.current!.setMatrixAt(i, dummy.matrix);
        canopyLowRef.current!.setColorAt(i, t.tint);
        canopyHighRef.current!.setColorAt(i, t.tint);
      });

      trunkRef.current.instanceMatrix.needsUpdate = true;
      canopyLowRef.current.instanceMatrix.needsUpdate = true;
      canopyHighRef.current.instanceMatrix.needsUpdate = true;
      if (canopyLowRef.current.instanceColor) {
        canopyLowRef.current.instanceColor.needsUpdate = true;
      }
      if (canopyHighRef.current.instanceColor) {
        canopyHighRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (rockRef.current) {
      rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(r.rotY * 0.3, r.rotY, r.rotY * 0.2);
        dummy.scale.set(r.scaleX, r.scaleY, r.scaleZ);
        dummy.updateMatrix();

        rockRef.current!.setMatrixAt(i, dummy.matrix);
        rockRef.current!.setColorAt(i, r.tint);
      });
      rockRef.current.instanceMatrix.needsUpdate = true;
      if (rockRef.current.instanceColor) {
        rockRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [trees, rocks]);

  return (
    <group name="world-foliage">
      <instancedMesh
        key={`trunks-${trees.length}`}
        ref={trunkRef}
        args={[trunkGeo, trunkMat, trees.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        key={`canopy-low-${trees.length}`}
        ref={canopyLowRef}
        args={[canopyLowGeo, canopyMat, trees.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        key={`canopy-high-${trees.length}`}
        ref={canopyHighRef}
        args={[canopyHighGeo, canopyMat, trees.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        key={`rocks-${rocks.length}`}
        ref={rockRef}
        args={[rockGeo, rockMat, rocks.length]}
        castShadow
        receiveShadow
      />
    </group>
  );
}
