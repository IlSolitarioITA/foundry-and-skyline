import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { getRoadTileInfo } from '../engine/cityEngine';
import { timeSyncState } from '../store/timeState';
import { factorySim, useBuildStore } from '../store/useBuildStore';

const MAX_ROADS = 900;
const MAX_CURBS = 2400;
const MAX_MARKINGS = 1200;
const MAX_LAMPS = 450;

const dummy = new THREE.Object3D();

/**
 * Strade Modulari Auto-Tiling PBR al 100% in InstancedMesh (Regole 2 & 3):
 * - Asfalto grigio-scuro opaco pulito (roughness 0.88)
 * - Marciapiedi ben definiti solo sui lati liberi
 * - Singola linea tratteggiata centrale solo sui rettilinei (e celle singole orientate con R);
 *   incroci e piazzali restano puliti senza scacchiere di strisce sovrapposte
 * - Lampioni PBR con accensione notturna automatica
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
    const concrete = getProceduralPBR('concrete');
    const steel = getProceduralPBR('brushed_steel');

    const deckGeo = new THREE.BoxGeometry(2.02, 0.1, 2.02);
    deckGeo.translate(0, 0.05, 0);

    const curbGeo = new THREE.BoxGeometry(2.02, 0.17, 0.24);
    curbGeo.translate(0, 0.095, 0);

    const markingGeo = new THREE.BoxGeometry(0.1, 0.012, 0.88);
    markingGeo.translate(0, 0.108, 0);

    const poleGeo = new THREE.CylinderGeometry(0.04, 0.055, 2.25, 6);
    poleGeo.translate(0, 1.15, 0);

    const bulbGeo = new THREE.SphereGeometry(0.13, 8, 8);
    bulbGeo.translate(0, 2.32, 0);

    const asphaltMat = new THREE.MeshStandardMaterial({
      color: '#343a42',
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.3,
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: '#b0b8c2',
      map: concrete.map,
      normalMap: concrete.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: concrete.roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
    });

    const markingMat = new THREE.MeshStandardMaterial({
      color: '#e5edf5',
      roughness: 0.8,
      metalness: 0.0,
    });

    const poleMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.48,
      metalness: 0.72,
    });

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 0.2,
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

    const pushMarking = (x: number, y: number, z: number, rotY: number) => {
      if (markCount >= MAX_MARKINGS) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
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

      // Orientamento esplicito del giocatore (usato per celle isolate/rettilinee)
      const explicitRotY = b.rotation === 90 || b.rotation === 270 ? Math.PI / 2 : 0;
      const tileRotY = info.shape === 'isolated' ? explicitRotY : info.rotY;

      // 1. Manto asfaltato pulito
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, tileRotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      deckMesh.setMatrixAt(deckCount++, dummy.matrix);

      // 2. Marciapiedi rialzati solo sui lati liberi (N=1, E=2, S=4, W=8)
      const hasN = (info.mask & 1) !== 0;
      const hasE = (info.mask & 2) !== 0;
      const hasS = (info.mask & 4) !== 0;
      const hasW = (info.mask & 8) !== 0;

      if (!hasN) pushCurb(x, y, z - 0.88, 0);
      if (!hasS) pushCurb(x, y, z + 0.88, 0);
      if (!hasE) pushCurb(x + 0.88, y, z, Math.PI / 2);
      if (!hasW) pushCurb(x - 0.88, y, z, Math.PI / 2);

      // 3. Singola striscia tratteggiata centrale SOLO sui rettilinei o celle singole (mai sugli incroci/piazzali)
      if (info.shape === 'straight') {
        pushMarking(x, y, z, info.rotY);
      } else if (info.shape === 'isolated' || info.shape === 'deadend') {
        pushMarking(x, y, z, tileRotY);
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
