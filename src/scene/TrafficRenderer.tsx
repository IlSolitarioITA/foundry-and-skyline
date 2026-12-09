import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getProceduralPBR } from '../assets/proceduralTextures';
import type { PlacedBuilding } from '../engine/factoryEngine';
import { MAX_TRAFFIC_VEHICLES, tickTraffic } from '../engine/trafficEngine';
import { timeSyncState } from '../store/timeState';
import { factorySim, useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';

const dummy = new THREE.Object3D();
const tempColor = new THREE.Color();

function buildWheelSetGeometry(): THREE.BufferGeometry {
  const positions: Array<[number, number, number]> = [
    [-0.28, 0.1, 0.3],
    [0.28, 0.1, 0.3],
    [-0.28, 0.1, -0.3],
    [0.28, 0.1, -0.3],
  ];
  const parts = positions.map(([wx, wy, wz]) => {
    const g = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8);
    g.rotateZ(Math.PI / 2);
    g.translate(wx, wy, wz);
    return g;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(0.6, 0.2, 0.6);
}

function buildLightPairGeometry(zPos: number): THREE.BufferGeometry {
  const left = new THREE.BoxGeometry(0.12, 0.08, 0.05);
  left.translate(-0.18, 0.22, zPos);
  const right = new THREE.BoxGeometry(0.12, 0.08, 0.05);
  right.translate(0.18, 0.22, zPos);
  const merged = mergeGeometries([left, right], false);
  left.dispose();
  right.dispose();
  return merged ?? new THREE.BoxGeometry(0.3, 0.08, 0.05);
}

/**
 * Traffico autonomo 3D sulle strade costruite dal giocatore.
 * 100% InstancedMesh (carrozzeria PBR, cabina, 4 ruote fuse, fari anteriori/posteriori emissivi)
 * aggiornato in useFrame senza useState (Regole 1, 2, 3).
 */
export function TrafficRenderer() {
  const buildingsVersion = useBuildStore((s) => s.buildingsVersion);

  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const cabinRef = useRef<THREE.InstancedMesh>(null);
  const wheelRef = useRef<THREE.InstancedMesh>(null);
  const headLightRef = useRef<THREE.InstancedMesh>(null);
  const tailLightRef = useRef<THREE.InstancedMesh>(null);

  const roadCellsRef = useRef<PlacedBuilding[]>([]);

  useEffect(() => {
    void buildingsVersion;
    const roads: PlacedBuilding[] = [];
    for (let i = 0; i < factorySim.uniqueBuildings.length; i++) {
      const b = factorySim.uniqueBuildings[i];
      if (b.type === 'road') roads.push(b);
    }
    roadCellsRef.current = roads;
  }, [buildingsVersion]);

  const assets = useMemo(() => {
    const rock = getProceduralPBR('rock');

    const bodyGeo = new THREE.BoxGeometry(0.56, 0.22, 1.05);
    bodyGeo.translate(0, 0.21, 0);

    const cabinGeo = new THREE.BoxGeometry(0.48, 0.2, 0.56);
    cabinGeo.translate(0, 0.4, -0.05);

    const wheelGeo = buildWheelSetGeometry();
    const headLightGeo = buildLightPairGeometry(0.53);
    const tailLightGeo = buildLightPairGeometry(-0.53);

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      normalMap: rock.normalMap,
      normalScale: new THREE.Vector2(0.08, 0.08),
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    });

    const cabinMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.22,
      metalness: 0.55,
    });

    const wheelMat = new THREE.MeshStandardMaterial({
      color: '#181c22',
      roughness: 0.88,
      metalness: 0.08,
    });

    const headLightMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: new THREE.Color('#fef08a'),
      emissiveIntensity: 2.0,
      roughness: 0.15,
      toneMapped: false,
    });

    const tailLightMat = new THREE.MeshStandardMaterial({
      color: '#fda4af',
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 1.9,
      roughness: 0.15,
      toneMapped: false,
    });

    return {
      bodyGeo,
      cabinGeo,
      wheelGeo,
      headLightGeo,
      tailLightGeo,
      bodyMat,
      cabinMat,
      wheelMat,
      headLightMat,
      tailLightMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.bodyGeo.dispose();
      assets.cabinGeo.dispose();
      assets.wheelGeo.dispose();
      assets.headLightGeo.dispose();
      assets.tailLightGeo.dispose();
      assets.bodyMat.dispose();
      assets.cabinMat.dispose();
      assets.wheelMat.dispose();
      assets.headLightMat.dispose();
      assets.tailLightMat.dispose();
    };
  }, [assets]);

  useFrame((_, delta) => {
    const game = useGameStore.getState();
    const simActive = game.screen === 'playing' && !game.pauseMenuOpen && game.timeSpeed > 0;
    const dt = simActive ? Math.min(delta, 0.05) * game.timeSpeed : 0;

    // Fari veicoli più intensi al tramonto/notte (Bloom)
    assets.headLightMat.emissiveIntensity = THREE.MathUtils.lerp(0.45, 2.8, timeSyncState.nightFactor);
    assets.tailLightMat.emissiveIntensity = THREE.MathUtils.lerp(0.45, 2.2, timeSyncState.nightFactor);

    if (dt > 0) {
      tickTraffic(
        factorySim.traffic,
        dt,
        factorySim.buildings,
        roadCellsRef.current,
        factorySim.city.residentialCount
      );
    }

    const bodyMesh = bodyRef.current;
    const cabinMesh = cabinRef.current;
    const wheelMesh = wheelRef.current;
    const headMesh = headLightRef.current;
    const tailMesh = tailLightRef.current;
    if (!bodyMesh || !cabinMesh || !wheelMesh || !headMesh || !tailMesh) return;

    const vehicles = factorySim.traffic.vehicles;
    const count = Math.min(vehicles.length, MAX_TRAFFIC_VEHICLES);

    for (let i = 0; i < count; i++) {
      const v = vehicles[i];
      const isTruck = v.kind === 'truck';

      dummy.position.set(v.wx, v.wy, v.wz);
      dummy.rotation.set(0, v.yaw, 0);
      dummy.scale.set(isTruck ? 1.12 : 0.95, isTruck ? 1.18 : 0.95, isTruck ? 1.24 : 0.95);
      dummy.updateMatrix();

      bodyMesh.setMatrixAt(i, dummy.matrix);
      wheelMesh.setMatrixAt(i, dummy.matrix);
      headMesh.setMatrixAt(i, dummy.matrix);
      tailMesh.setMatrixAt(i, dummy.matrix);

      // Cabina più grande per i camioncini cargo
      dummy.scale.set(isTruck ? 1.14 : 0.95, isTruck ? 1.45 : 0.95, isTruck ? 1.4 : 0.95);
      dummy.updateMatrix();
      cabinMesh.setMatrixAt(i, dummy.matrix);

      tempColor.set(v.color);
      bodyMesh.setColorAt(i, tempColor);
    }

    bodyMesh.count = count;
    cabinMesh.count = count;
    wheelMesh.count = count;
    headMesh.count = count;
    tailMesh.count = count;

    bodyMesh.instanceMatrix.needsUpdate = true;
    cabinMesh.instanceMatrix.needsUpdate = true;
    wheelMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    tailMesh.instanceMatrix.needsUpdate = true;
    if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
  });

  return (
    <group name="autonomous-traffic">
      <instancedMesh
        ref={bodyRef}
        args={[assets.bodyGeo, assets.bodyMat, MAX_TRAFFIC_VEHICLES]}
        count={0}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={cabinRef}
        args={[assets.cabinGeo, assets.cabinMat, MAX_TRAFFIC_VEHICLES]}
        count={0}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={wheelRef}
        args={[assets.wheelGeo, assets.wheelMat, MAX_TRAFFIC_VEHICLES]}
        count={0}
        frustumCulled={false}
      />
      <instancedMesh
        ref={headLightRef}
        args={[assets.headLightGeo, assets.headLightMat, MAX_TRAFFIC_VEHICLES]}
        count={0}
        frustumCulled={false}
      />
      <instancedMesh
        ref={tailLightRef}
        args={[assets.tailLightGeo, assets.tailLightMat, MAX_TRAFFIC_VEHICLES]}
        count={0}
        frustumCulled={false}
      />
    </group>
  );
}
