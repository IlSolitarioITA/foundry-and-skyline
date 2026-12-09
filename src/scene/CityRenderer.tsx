import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import type { GridRotation } from '../config/buildings';
import type { PlacedBuilding } from '../engine/factoryEngine';
import { buildingSpawnTimestamps } from '../store/harvestFeedback';
import { timeSyncState } from '../store/timeState';
import { factorySim, useBuildStore } from '../store/useBuildStore';

function rotToRadY(rot: GridRotation): number {
  switch (rot) {
    case 0:
      return 0;
    case 90:
      return Math.PI / 2;
    case 180:
      return Math.PI;
    case 270:
      return -Math.PI / 2;
  }
}

/**
 * Rendering 3D PBR degli edifici cittadini 2x2 celle (4x4m):
 * Casa Residenziale, Palazzo Residenziale, Parco Urbano e Mercato/Emporio,
 * con badge visivo 3D per le abitazioni scollegate dalla rete stradale.
 */
export function CityRenderer() {
  const buildingsVersion = useBuildStore((s) => s.buildingsVersion);
  const disconnectedCount = useBuildStore((s) => s.cityStats.disconnectedHouses);
  const cityGroupRefs = useRef<Map<string, THREE.Group>>(new Map());

  const cityBuildings = useMemo(() => {
    void buildingsVersion;
    void disconnectedCount;
    const list: PlacedBuilding[] = [];
    for (let i = 0; i < factorySim.uniqueBuildings.length; i++) {
      const b = factorySim.uniqueBuildings[i];
      if (
        b.type === 'house_small' ||
        b.type === 'apartment' ||
        b.type === 'park' ||
        b.type === 'market'
      ) {
        list.push(b);
      }
    }
    return list;
  }, [buildingsVersion, disconnectedCount]);

  const mats = useMemo(() => {
    const concreteTex = getProceduralPBR('concrete');
    const steelTex = getProceduralPBR('brushed_steel');
    const dirt = getProceduralPBR('dirt');
    const grass = getProceduralPBR('grass');
    const foliage = getProceduralPBR('foliage');

    const concrete = new THREE.MeshStandardMaterial({
      color: '#b4bcc6',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: concreteTex.roughnessMap,
      roughness: 0.9,
    });

    const houseWall = new THREE.MeshStandardMaterial({
      color: '#ede5da',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: concreteTex.roughnessMap,
      roughness: 0.88,
    });

    const houseRoof = new THREE.MeshStandardMaterial({
      color: '#a84a36',
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.82,
    });

    const aptWall = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: concreteTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.06,
    });

    const aptAccent = new THREE.MeshStandardMaterial({
      color: '#3e5169',
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.52,
      metalness: 0.45,
    });

    const warmWindow = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 1.3,
      roughness: 0.2,
      toneMapped: false,
    });

    const wood = new THREE.MeshStandardMaterial({
      color: '#7c5333',
      map: dirt.map,
      normalMap: dirt.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: dirt.roughnessMap,
      roughness: 0.92,
    });

    const parkLawn = new THREE.MeshStandardMaterial({
      color: '#5ca34b',
      map: grass.map,
      normalMap: grass.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: grass.roughnessMap,
      roughness: 0.94,
      envMapIntensity: 0.25,
    });

    const treeCanopy = new THREE.MeshStandardMaterial({
      color: '#3b823f',
      map: foliage.map,
      normalMap: foliage.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughnessMap: foliage.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });

    const marketAwningA = new THREE.MeshStandardMaterial({
      color: '#d97706',
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.15, 0.15),
      roughness: 0.78,
    });

    const marketAwningB = new THREE.MeshStandardMaterial({
      color: '#0284c7',
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.15, 0.15),
      roughness: 0.78,
    });

    const warningBeacon = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      emissive: new THREE.Color('#f43f5e'),
      emissiveIntensity: 2.0,
      roughness: 0.2,
      toneMapped: false,
    });

    return {
      concrete,
      houseWall,
      houseRoof,
      aptWall,
      aptAccent,
      warmWindow,
      wood,
      parkLawn,
      treeCanopy,
      marketAwningA,
      marketAwningB,
      warningBeacon,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // Finestre calde notturne + animazione elastica di posa 0.25s (zero useState)
  useFrame(() => {
    mats.warmWindow.emissiveIntensity = THREE.MathUtils.lerp(0.2, 2.25, timeSyncState.nightFactor);

    if (buildingSpawnTimestamps.size > 0) {
      const nowPerf = performance.now();
      cityGroupRefs.current.forEach((grp, id) => {
        const spawnTs = buildingSpawnTimestamps.get(id);
        if (spawnTs === undefined) return;
        const elapsed = (nowPerf - spawnTs) / 250;
        if (elapsed >= 1) {
          grp.scale.set(1, 1, 1);
          buildingSpawnTimestamps.delete(id);
        } else {
          const overshoot = 1 + Math.sin(elapsed * Math.PI) * 0.14;
          grp.scale.set(1, Math.max(0.15, elapsed * overshoot), 1);
        }
      });
    }
  });

  return (
    <group name="city-buildings">
      {cityBuildings.map((b) => {
        const rotY = rotToRadY(b.rotation);
        const disconnected =
          (b.type === 'house_small' || b.type === 'apartment') && b.connectedToRoad === false;

        return (
          <group
            key={b.id}
            ref={(el) => {
              if (el) cityGroupRefs.current.set(b.id, el);
              else cityGroupRefs.current.delete(b.id);
            }}
            position={[b.x, b.y, b.z]}
            rotation={[0, rotY, 0]}
          >
            {/* Casa Residenziale (2x2 celle = 4x4m) */}
            {b.type === 'house_small' && (
              <group>
                <mesh material={mats.parkLawn} position={[0, 0.06, 0]} receiveShadow>
                  <boxGeometry args={[3.85, 0.12, 3.85]} />
                </mesh>
                <mesh material={mats.concrete} position={[0, 0.22, -0.1]} receiveShadow castShadow>
                  <boxGeometry args={[2.8, 0.28, 2.6]} />
                </mesh>
                <mesh material={mats.houseWall} position={[0, 1.15, -0.1]} castShadow receiveShadow>
                  <boxGeometry args={[2.65, 1.65, 2.45]} />
                </mesh>
                {/* Tetto a falde */}
                <mesh
                  material={mats.houseRoof}
                  position={[0, 2.42, -0.1]}
                  rotation={[0, Math.PI / 4, 0]}
                  castShadow
                >
                  <coneGeometry args={[2.18, 1.05, 4]} />
                </mesh>
                {/* Porta e finestre calde */}
                <mesh material={mats.wood} position={[0, 0.72, 1.14]}>
                  <boxGeometry args={[0.52, 0.92, 0.06]} />
                </mesh>
                <mesh material={mats.warmWindow} position={[-0.75, 1.18, 1.14]}>
                  <boxGeometry args={[0.48, 0.48, 0.06]} />
                </mesh>
                <mesh material={mats.warmWindow} position={[0.75, 1.18, 1.14]}>
                  <boxGeometry args={[0.48, 0.48, 0.06]} />
                </mesh>
              </group>
            )}

            {/* Palazzo Residenziale (2x2 celle = 4x4m) */}
            {b.type === 'apartment' && (
              <group>
                <mesh material={mats.concrete} position={[0, 0.14, 0]} receiveShadow castShadow>
                  <boxGeometry args={[3.8, 0.28, 3.8]} />
                </mesh>
                <mesh material={mats.aptWall} position={[0, 2.7, 0]} castShadow receiveShadow>
                  <boxGeometry args={[3.15, 4.9, 3.15]} />
                </mesh>
                {/* Fasce marcapiano */}
                {[1.4, 2.7, 4.0, 5.18].map((py, idx) => (
                  <mesh key={idx} material={mats.aptAccent} position={[0, py, 0]} castShadow>
                    <boxGeometry args={[3.32, 0.16, 3.32]} />
                  </mesh>
                ))}
                {/* Finestre illuminate fronte/retro */}
                {[1.9, 3.2, 4.5].map((wy, row) => (
                  <group key={row}>
                    {[-0.85, 0, 0.85].map((wx, col) => (
                      <mesh key={col} material={mats.warmWindow} position={[wx, wy, 1.59]}>
                        <boxGeometry args={[0.48, 0.56, 0.05]} />
                      </mesh>
                    ))}
                  </group>
                ))}
                {/* Unità tecnica sul tetto */}
                <mesh material={mats.aptAccent} position={[0.6, 5.45, -0.5]} castShadow>
                  <boxGeometry args={[0.95, 0.45, 0.95]} />
                </mesh>
              </group>
            )}

            {/* Parco Urbano (2x2 celle = 4x4m) */}
            {b.type === 'park' && (
              <group>
                <mesh material={mats.parkLawn} position={[0, 0.08, 0]} receiveShadow>
                  <boxGeometry args={[3.9, 0.16, 3.9]} />
                </mesh>
                {/* Vialetti incrociati */}
                <mesh material={mats.concrete} position={[0, 0.17, 0]} receiveShadow>
                  <boxGeometry args={[0.72, 0.04, 3.8]} />
                </mesh>
                <mesh material={mats.concrete} position={[0, 0.17, 0]} receiveShadow>
                  <boxGeometry args={[3.8, 0.04, 0.72]} />
                </mesh>
                {/* Piazzetta / fontana centrale */}
                <mesh material={mats.concrete} position={[0, 0.34, 0]} castShadow>
                  <cylinderGeometry args={[0.58, 0.68, 0.32, 10]} />
                </mesh>
                {/* 3 Alberi ornamentali */}
                {[
                  [-1.25, -1.2],
                  [1.25, -1.15],
                  [-1.15, 1.25],
                ].map(([tx, tz], idx) => (
                  <group key={idx} position={[tx, 0.16, tz]}>
                    <mesh material={mats.wood} position={[0, 0.55, 0]} castShadow>
                      <cylinderGeometry args={[0.1, 0.14, 1.1, 6]} />
                    </mesh>
                    <mesh material={mats.treeCanopy} position={[0, 1.38, 0]} castShadow>
                      <dodecahedronGeometry args={[0.65, 1]} />
                    </mesh>
                  </group>
                ))}
                {/* Panchina in legno */}
                <mesh material={mats.wood} position={[1.15, 0.36, 1.05]} castShadow>
                  <boxGeometry args={[0.85, 0.22, 0.34]} />
                </mesh>
              </group>
            )}

            {/* Mercato / Emporio (2x2 celle = 4x4m) */}
            {b.type === 'market' && (
              <group>
                <mesh material={mats.concrete} position={[0, 0.12, 0]} receiveShadow castShadow>
                  <boxGeometry args={[3.85, 0.24, 3.85]} />
                </mesh>
                {/* Edificio emporio sul retro */}
                <mesh material={mats.houseWall} position={[0, 1.1, -0.8]} castShadow receiveShadow>
                  <boxGeometry args={[3.3, 1.8, 1.6]} />
                </mesh>
                <mesh material={mats.aptAccent} position={[0, 2.08, -0.8]} castShadow>
                  <boxGeometry args={[3.5, 0.18, 1.8]} />
                </mesh>
                {/* Insegna calda */}
                <mesh material={mats.warmWindow} position={[0, 1.65, 0.02]}>
                  <boxGeometry args={[1.6, 0.34, 0.06]} />
                </mesh>
                {/* 2 Bancarelle con tendalini colorati */}
                <group position={[-0.95, 0.24, 0.9]}>
                  <mesh material={mats.wood} position={[0, 0.42, 0]} castShadow>
                    <boxGeometry args={[1.25, 0.72, 0.8]} />
                  </mesh>
                  <mesh material={mats.marketAwningA} position={[0, 1.25, 0]} rotation={[0.18, 0, 0]} castShadow>
                    <boxGeometry args={[1.38, 0.12, 1.05]} />
                  </mesh>
                </group>
                <group position={[0.95, 0.24, 0.9]}>
                  <mesh material={mats.wood} position={[0, 0.42, 0]} castShadow>
                    <boxGeometry args={[1.25, 0.72, 0.8]} />
                  </mesh>
                  <mesh material={mats.marketAwningB} position={[0, 1.25, 0]} rotation={[0.18, 0, 0]} castShadow>
                    <boxGeometry args={[1.38, 0.12, 1.05]} />
                  </mesh>
                </group>
              </group>
            )}

            {/* Indicatore 3D rosso-ambra se casa/palazzo scollegato dalla strada */}
            {disconnected && (
              <mesh
                material={mats.warningBeacon}
                position={[0, b.type === 'apartment' ? 6.15 : 3.55, 0]}
              >
                <octahedronGeometry args={[0.32, 0]} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
