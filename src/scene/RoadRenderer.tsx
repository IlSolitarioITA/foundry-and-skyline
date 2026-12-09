import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { getRoadTileInfo } from '../engine/cityEngine';
import { timeSyncState } from '../store/timeState';
import { factorySim, useBuildStore } from '../store/useBuildStore';

const MAX_ROADS = 900;
const MAX_CURBS = 2400;
const MAX_MARKINGS = 1800;
const MAX_LAMPS = 450;

const dummy = new THREE.Object3D();

/**
 * Strade Modulari Auto-Tiling PBR al 100% in InstancedMesh (Regole 2 & 3):
 * - Asfalto PBR con normal/roughness
 * - Marciapiedi rialzati automatici sui lati non connessi (rettilinei, curve, T, incroci, vicoli ciechi)
 * - Strisce di mezzeria e strisce pedonali bianche agli incroci
 * - Lampioni stradali PBR con lampada calda emissiva (Bloom)
 */
export function RoadRenderer() {
  const buildingsVersion = useBuildStore((s) => s.buildingsVersion);

  const deckRef = useRef<THREE.InstancedMesh>(null);
  const curbRef = useRef<THREE.InstancedMesh>(null);
  const markingRef = useRef<THREE.InstancedMesh>(null);
  const lampPoleRef = useRef<THREE.InstancedMesh>(null);
  const lampBulbRef = useRef<THREE.InstancedMesh>(null);

  const assets = useMemo(() => {
    const asphalt = getProceduralPBR('asphalt');
    const rock = getProceduralPBR('rock');

    const deckGeo = new THREE.BoxGeometry(2.02, 0.1, 2.02);
    deckGeo.translate(0, 0.05, 0);

    const curbGeo = new THREE.BoxGeometry(2.02, 0.18, 0.24);
    curbGeo.translate(0, 0.1, 0);

    const markingGeo = new THREE.BoxGeometry(0.11, 0.015, 0.62);
    markingGeo.translate(0, 0.11, 0);

    const poleGeo = new THREE.CylinderGeometry(0.04, 0.055, 2.15, 6);
    poleGeo.translate(0, 1.1, 0);

    const bulbGeo = new THREE.SphereGeometry(0.13, 8, 8);
    bulbGeo.translate(0, 2.22, 0);

    const asphaltMat = new THREE.MeshStandardMaterial({
      color: '#2d333b',
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: '#9aa4b0',
      map: rock.map,
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
    });

    const markingMat = new THREE.MeshStandardMaterial({
      color: '#e5edf5',
      roughness: 0.72,
      metalness: 0.02,
    });

    const poleMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      normalMap: rock.normalMap,
      roughness: 0.45,
      metalness: 0.8,
    });

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 1.75,
      roughness: 0.2,
      toneMapped: false,
    });

    return {
      deckGeo,
      curbGeo,
      markingGeo,
      poleGeo,
      bulbGeo,
      asphaltMat,
      curbMat,
      markingMat,
      poleMat,
      bulbMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.deckGeo.dispose();
      assets.curbGeo.dispose();
      assets.markingGeo.dispose();
      assets.poleGeo.dispose();
      assets.bulbGeo.dispose();
      assets.asphaltMat.dispose();
      assets.curbMat.dispose();
      assets.markingMat.dispose();
      assets.poleMat.dispose();
      assets.bulbMat.dispose();
    };
  }, [assets]);

  useEffect(() => {
    const deckMesh = deckRef.current;
    const curbMesh = curbRef.current;
    const markMesh = markingRef.current;
    const poleMesh = lampPoleRef.current;
    const bulbMesh = lampBulbRef.current;
    if (!deckMesh || !curbMesh || !markMesh || !poleMesh || !bulbMesh) return;

    let deckCount = 0;
    let curbCount = 0;
    let markCount = 0;
    let lampCount = 0;

    const pushCurb = (x: number, y: number, z: number, rotY: number) => {
      if (curbCount >= MAX_CURBS) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      curbMesh.setMatrixAt(curbCount++, dummy.matrix);
    };

    const pushMarking = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      sx = 1,
      sz = 1
    ) => {
      if (markCount >= MAX_MARKINGS) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(sx, 1, sz);
      dummy.updateMatrix();
      markMesh.setMatrixAt(markCount++, dummy.matrix);
    };

    const pushLamp = (x: number, y: number, z: number) => {
      if (lampCount >= MAX_LAMPS) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(lampCount, dummy.matrix);
      bulbMesh.setMatrixAt(lampCount, dummy.matrix);
      lampCount++;
    };

    const list = factorySim.uniqueBuildings;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.type !== 'road' || deckCount >= MAX_ROADS) continue;

      const info = getRoadTileInfo(b.gx, b.gz, factorySim.buildings);
      const { x, y, z } = b;

      // 1. Manto asfaltato
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, info.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      deckMesh.setMatrixAt(deckCount++, dummy.matrix);

      // 2. Marciapiedi rialzati sui lati privi di connessione (N=1, E=2, S=4, W=8)
      const hasN = (info.mask & 1) !== 0;
      const hasE = (info.mask & 2) !== 0;
      const hasS = (info.mask & 4) !== 0;
      const hasW = (info.mask & 8) !== 0;

      if (!hasN) pushCurb(x, y, z - 0.88, 0);
      if (!hasS) pushCurb(x, y, z + 0.88, 0);
      if (!hasE) pushCurb(x + 0.88, y, z, Math.PI / 2);
      if (!hasW) pushCurb(x - 0.88, y, z, Math.PI / 2);

      // 3. Segnaletica orizzontale bianca
      if (info.shape === 'straight') {
        pushMarking(x, y, z, info.rotY, 1, 1.4);
      } else if (info.shape === 'deadend') {
        pushMarking(x, y, z, info.rotY, 1, 0.8);
      } else if (info.shape === 't_junction' || info.shape === 'cross') {
        // Strisce pedonali / stop ai margini degli ingressi connessi
        if (hasN) pushMarking(x, y, z - 0.72, Math.PI / 2, 1.3, 1.5);
        if (hasS) pushMarking(x, y, z + 0.72, Math.PI / 2, 1.3, 1.5);
        if (hasE) pushMarking(x + 0.72, y, z, 0, 1.3, 1.5);
        if (hasW) pushMarking(x - 0.72, y, z, 0, 1.3, 1.5);
      } else if (info.shape === 'corner') {
        pushMarking(x, y, z, info.rotY + Math.PI / 4, 1, 0.75);
      }

      // 4. Lampioni stradali su 1 cella ogni 2 lungo un marciapiede libero
      if ((b.gx + b.gz) % 2 === 0) {
        if (!hasN) pushLamp(x, y, z - 0.88);
        else if (!hasW) pushLamp(x - 0.88, y, z);
        else if (!hasS) pushLamp(x, y, z + 0.88);
        else if (!hasE) pushLamp(x + 0.88, y, z);
      }
    }

    deckMesh.count = deckCount;
    curbMesh.count = curbCount;
    markMesh.count = markCount;
    poleMesh.count = lampCount;
    bulbMesh.count = lampCount;

    deckMesh.instanceMatrix.needsUpdate = true;
    curbMesh.instanceMatrix.needsUpdate = true;
    markMesh.instanceMatrix.needsUpdate = true;
    poleMesh.instanceMatrix.needsUpdate = true;
    bulbMesh.instanceMatrix.needsUpdate = true;
  }, [buildingsVersion]);

  // Accensione automatica lampioni al calare della sera (zero PointLight extra, Bloom calibrato)
  useFrame(() => {
    assets.bulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 2.65, timeSyncState.nightFactor);
  });

  return (
    <group name="road-network">
      <instancedMesh
        ref={deckRef}
        args={[assets.deckGeo, assets.asphaltMat, MAX_ROADS]}
        count={0}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={curbRef}
        args={[assets.curbGeo, assets.curbMat, MAX_CURBS]}
        count={0}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={markingRef}
        args={[assets.markingGeo, assets.markingMat, MAX_MARKINGS]}
        count={0}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={lampPoleRef}
        args={[assets.poleGeo, assets.poleMat, MAX_LAMPS]}
        count={0}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={lampBulbRef}
        args={[assets.bulbGeo, assets.bulbMat, MAX_LAMPS]}
        count={0}
        frustumCulled={false}
      />
    </group>
  );
}
