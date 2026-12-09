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

/** Finestra architettonica incassata con telaio bianco, davanzale e vetro PBR (riflettente di giorno, caldo di notte). */
function FramedWindow({
  position,
  rotationY = 0,
  width = 0.82,
  height = 0.96,
  frameMat,
  glassMat,
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  frameMat: THREE.Material;
  glassMat: THREE.Material;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Cornice bianca */}
      <mesh material={frameMat} position={[0, 0, 0.015]}>
        <boxGeometry args={[width + 0.14, height + 0.14, 0.06]} />
      </mesh>
      {/* Davanzale sporgente */}
      <mesh material={frameMat} position={[0, -height * 0.5 - 0.07, 0.06]}>
        <boxGeometry args={[width + 0.22, 0.08, 0.14]} />
      </mesh>
      {/* Vetro */}
      <mesh material={glassMat} position={[0, 0, 0.048]}>
        <boxGeometry args={[width, height, 0.025]} />
      </mesh>
      {/* Traverso centrale */}
      <mesh material={frameMat} position={[0, 0, 0.065]}>
        <boxGeometry args={[0.04, height, 0.02]} />
      </mesh>
    </group>
  );
}

/**
 * Rendering 3D PBR degli edifici cittadini realistici e proporzionati:
 * - Casa Residenziale (3x3 celle = 6x6m, altezza ~5.6m)
 * - Palazzo Residenziale (4x4 celle = 8x8m, 5 piani veri, altezza ~15.4m)
 * - Parco Urbano (2x2 celle) e Mercato/Emporio (2x2 celle)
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
    const roofTex = getProceduralPBR('roof_tiles');
    const dirt = getProceduralPBR('dirt');
    const grass = getProceduralPBR('grass');
    const foliage = getProceduralPBR('foliage');

    const concrete = new THREE.MeshStandardMaterial({
      color: '#aeb6c0',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: concreteTex.roughnessMap,
      roughness: 0.9,
    });

    const stonePlinth = new THREE.MeshStandardMaterial({
      color: '#7d8590',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.92,
    });

    const housePlasterWarm = new THREE.MeshStandardMaterial({
      color: '#f2e6d5',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughnessMap: concreteTex.roughnessMap,
      roughness: 0.88,
    });

    const houseRoofTiles = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: roofTex.map,
      normalMap: roofTex.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: roofTex.roughnessMap,
      roughness: 0.84,
    });

    const whiteTrim = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.65,
      metalness: 0.05,
    });

    const aptWall = new THREE.MeshStandardMaterial({
      color: '#e6e2da',
      map: concreteTex.map,
      normalMap: concreteTex.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: concreteTex.roughnessMap,
      roughness: 0.84,
      metalness: 0.04,
    });

    const aptAccent = new THREE.MeshStandardMaterial({
      color: '#3f5166',
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.5,
      metalness: 0.52,
    });

    const steelDark = new THREE.MeshStandardMaterial({
      color: '#28323e',
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.45,
      metalness: 0.72,
    });

    // Vetro finestre: riflettente blu-grigio di giorno, caldo acceso di notte
    const windowGlassLit = new THREE.MeshPhysicalMaterial({
      color: '#6b8aa8',
      emissive: new THREE.Color('#ffbe55'),
      emissiveIntensity: 0.15,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
      toneMapped: false,
    });

    const windowGlassDark = new THREE.MeshPhysicalMaterial({
      color: '#46617d',
      emissive: new THREE.Color('#ffbe55'),
      emissiveIntensity: 0.0,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
    });

    const brass = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.3,
      metalness: 0.88,
    });

    const wood = new THREE.MeshStandardMaterial({
      color: '#7c5333',
      map: dirt.map,
      normalMap: dirt.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: dirt.roughnessMap,
      roughness: 0.9,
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
      stonePlinth,
      housePlasterWarm,
      houseRoofTiles,
      whiteTrim,
      aptWall,
      aptAccent,
      steelDark,
      windowGlassLit,
      windowGlassDark,
      brass,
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

  // Accensione automatica finestre di notte + animazione elastica posa 0.25s (zero useState)
  useFrame(() => {
    mats.windowGlassLit.emissiveIntensity = THREE.MathUtils.lerp(
      0.04,
      1.95,
      timeSyncState.nightFactor
    );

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
            {/* CASA RESIDENZIALE REALISTICA (3x3 celle = 6x6m, altezza ~5.6m) */}
            {b.type === 'house_small' && (
              <group>
                {/* Giardino e vialetto d'ingresso */}
                <mesh material={mats.parkLawn} position={[0, 0.06, 0]} receiveShadow>
                  <boxGeometry args={[5.85, 0.12, 5.85]} />
                </mesh>
                <mesh material={mats.concrete} position={[0, 0.13, 2.35]} receiveShadow>
                  <boxGeometry args={[1.25, 0.04, 1.15]} />
                </mesh>
                {/* Siepe perimetrale bassa */}
                <mesh material={mats.treeCanopy} position={[-2.75, 0.36, 0]} castShadow>
                  <boxGeometry args={[0.3, 0.56, 5.6]} />
                </mesh>
                <mesh material={mats.treeCanopy} position={[2.75, 0.36, 0]} castShadow>
                  <boxGeometry args={[0.3, 0.56, 5.6]} />
                </mesh>
                <mesh material={mats.treeCanopy} position={[0, 0.36, -2.75]} castShadow>
                  <boxGeometry args={[5.6, 0.56, 0.3]} />
                </mesh>

                {/* Zoccolo in pietra + Muri in intonaco chiaro caldo */}
                <mesh material={mats.stonePlinth} position={[0, 0.36, -0.2]} receiveShadow castShadow>
                  <boxGeometry args={[4.6, 0.52, 4.1]} />
                </mesh>
                <mesh material={mats.housePlasterWarm} position={[0, 2.1, -0.2]} castShadow receiveShadow>
                  <boxGeometry args={[4.45, 3.05, 3.95]} />
                </mesh>

                {/* Tetto a falde sporgente con tegole PBR + comignolo */}
                <mesh
                  material={mats.houseRoofTiles}
                  position={[0, 4.45, -1.35]}
                  rotation={[-0.58, 0, 0]}
                  castShadow
                >
                  <boxGeometry args={[5.1, 0.16, 2.85]} />
                </mesh>
                <mesh
                  material={mats.houseRoofTiles}
                  position={[0, 4.45, 0.95]}
                  rotation={[0.58, 0, 0]}
                  castShadow
                >
                  <boxGeometry args={[5.1, 0.16, 2.85]} />
                </mesh>
                {/* Colmo del tetto e frontoni laterali */}
                <mesh material={mats.houseRoofTiles} position={[0, 5.22, -0.2]} castShadow>
                  <boxGeometry args={[5.12, 0.18, 0.24]} />
                </mesh>
                <mesh material={mats.housePlasterWarm} position={[0, 4.35, -0.2]} castShadow>
                  <cylinderGeometry args={[0.04, 2.75, 1.62, 4]} />
                </mesh>
                {/* Comignolo */}
                <mesh material={mats.stonePlinth} position={[1.45, 5.05, -0.95]} castShadow>
                  <boxGeometry args={[0.52, 1.3, 0.52]} />
                </mesh>

                {/* Porta d'ingresso dettagliata con portichetto, cornice e maniglia */}
                <mesh material={mats.concrete} position={[0, 0.28, 1.98]} castShadow receiveShadow>
                  <boxGeometry args={[1.45, 0.32, 0.55]} />
                </mesh>
                <mesh material={mats.whiteTrim} position={[0, 1.48, 1.78]}>
                  <boxGeometry args={[1.18, 2.15, 0.08]} />
                </mesh>
                <mesh material={mats.wood} position={[0, 1.45, 1.82]}>
                  <boxGeometry args={[0.98, 1.98, 0.06]} />
                </mesh>
                <mesh material={mats.brass} position={[0.32, 1.42, 1.87]}>
                  <sphereGeometry args={[0.055, 8, 8]} />
                </mesh>
                {/* Pensilina ingresso */}
                <mesh material={mats.houseRoofTiles} position={[0, 2.66, 2.08]} rotation={[0.22, 0, 0]} castShadow>
                  <boxGeometry args={[1.55, 0.1, 0.72]} />
                </mesh>

                {/* Finestre incassate con cornice bianca su tutti e 4 i lati */}
                <FramedWindow position={[-1.35, 2.05, 1.77]} frameMat={mats.whiteTrim} glassMat={mats.windowGlassLit} />
                <FramedWindow position={[1.35, 2.05, 1.77]} frameMat={mats.whiteTrim} glassMat={mats.windowGlassLit} />
                <FramedWindow position={[-1.1, 2.05, -2.17]} rotationY={Math.PI} frameMat={mats.whiteTrim} glassMat={mats.windowGlassLit} />
                <FramedWindow position={[1.1, 2.05, -2.17]} rotationY={Math.PI} frameMat={mats.whiteTrim} glassMat={mats.windowGlassDark} />
                <FramedWindow position={[2.22, 2.05, -0.2]} rotationY={Math.PI / 2} frameMat={mats.whiteTrim} glassMat={mats.windowGlassLit} />
                <FramedWindow position={[-2.22, 2.05, -0.2]} rotationY={-Math.PI / 2} frameMat={mats.whiteTrim} glassMat={mats.windowGlassDark} />
              </group>
            )}

            {/* PALAZZO RESIDENZIALE REALISTICO (4x4 celle = 8x8m, 5 piani, altezza ~15.4m) */}
            {b.type === 'apartment' && (
              <group>
                {/* Piazzale base */}
                <mesh material={mats.concrete} position={[0, 0.18, 0]} receiveShadow castShadow>
                  <boxGeometry args={[7.8, 0.36, 7.8]} />
                </mesh>

                {/* Piano terra / Zoccolo architettonico */}
                <mesh material={mats.stonePlinth} position={[0, 1.55, 0]} castShadow receiveShadow>
                  <boxGeometry args={[6.9, 2.45, 6.9]} />
                </mesh>

                {/* Portone / Atrio d'ingresso con pensilina moderna */}
                <mesh material={mats.steelDark} position={[0, 1.48, 3.47]}>
                  <boxGeometry args={[2.2, 2.25, 0.12]} />
                </mesh>
                <mesh material={mats.windowGlassLit} position={[0, 1.48, 3.53]}>
                  <boxGeometry args={[1.9, 2.05, 0.04]} />
                </mesh>
                <mesh material={mats.aptAccent} position={[0, 2.72, 3.92]} castShadow>
                  <boxGeometry args={[2.8, 0.18, 0.95]} />
                </mesh>

                {/* Corpo principale 4 piani superiori (y = 2.78 -> 14.38) */}
                <mesh material={mats.aptWall} position={[0, 8.58, 0]} castShadow receiveShadow>
                  <boxGeometry args={[6.75, 11.6, 6.75]} />
                </mesh>

                {/* Fasce marcapiano orizzontali */}
                {[2.82, 5.72, 8.62, 11.52, 14.42].map((py, idx) => (
                  <mesh key={idx} material={mats.aptAccent} position={[0, py, 0]} castShadow>
                    <boxGeometry args={[7.0, 0.22, 7.0]} />
                  </mesh>
                ))}

                {/* Griglia ordinata di finestre reali con cornici su TUTTI E 4 I LATI (4 piani x 3 colonne) */}
                {[4.2, 7.1, 10.0, 12.9].map((fy, row) => (
                  <group key={row}>
                    {[-2.05, 0, 2.05].map((fx, col) => {
                      const litA = (row + col) % 2 === 0;
                      const litB = (row + col) % 3 !== 0;
                      return (
                        <group key={col}>
                          {/* Fronte (+Z) */}
                          <FramedWindow
                            position={[fx, fy, 3.38]}
                            width={1.1}
                            height={1.35}
                            frameMat={mats.whiteTrim}
                            glassMat={litA ? mats.windowGlassLit : mats.windowGlassDark}
                          />
                          {/* Retro (-Z) */}
                          <FramedWindow
                            position={[fx, fy, -3.38]}
                            rotationY={Math.PI}
                            width={1.1}
                            height={1.35}
                            frameMat={mats.whiteTrim}
                            glassMat={litB ? mats.windowGlassLit : mats.windowGlassDark}
                          />
                          {/* Destra (+X) */}
                          <FramedWindow
                            position={[3.38, fy, fx]}
                            rotationY={Math.PI / 2}
                            width={1.1}
                            height={1.35}
                            frameMat={mats.whiteTrim}
                            glassMat={litB ? mats.windowGlassLit : mats.windowGlassDark}
                          />
                          {/* Sinistra (-X) */}
                          <FramedWindow
                            position={[-3.38, fy, fx]}
                            rotationY={-Math.PI / 2}
                            width={1.1}
                            height={1.35}
                            frameMat={mats.whiteTrim}
                            glassMat={litA ? mats.windowGlassLit : mats.windowGlassDark}
                          />
                        </group>
                      );
                    })}

                    {/* Balconi sporgenti con ringhiere sul fronte (+Z) */}
                    {[-2.05, 2.05].map((bx, bIdx) => (
                      <group key={bIdx} position={[bx, fy - 0.88, 3.82]}>
                        <mesh material={mats.concrete} castShadow>
                          <boxGeometry args={[1.65, 0.14, 0.92]} />
                        </mesh>
                        <mesh material={mats.steelDark} position={[0, 0.45, 0.43]}>
                          <boxGeometry args={[1.62, 0.78, 0.05]} />
                        </mesh>
                        <mesh material={mats.steelDark} position={[-0.8, 0.45, 0]}>
                          <boxGeometry args={[0.05, 0.78, 0.9]} />
                        </mesh>
                        <mesh material={mats.steelDark} position={[0.8, 0.45, 0]}>
                          <boxGeometry args={[0.05, 0.78, 0.9]} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                ))}

                {/* Tetto piano con parapetto, unità HVAC e antenna */}
                <mesh material={mats.aptAccent} position={[0, 14.8, -3.28]} castShadow>
                  <boxGeometry args={[6.9, 0.65, 0.25]} />
                </mesh>
                <mesh material={mats.aptAccent} position={[0, 14.8, 3.28]} castShadow>
                  <boxGeometry args={[6.9, 0.65, 0.25]} />
                </mesh>
                <mesh material={mats.aptAccent} position={[-3.28, 14.8, 0]} castShadow>
                  <boxGeometry args={[0.25, 0.65, 6.8]} />
                </mesh>
                <mesh material={mats.aptAccent} position={[3.28, 14.8, 0]} castShadow>
                  <boxGeometry args={[0.25, 0.65, 6.8]} />
                </mesh>
                <mesh material={mats.steelDark} position={[1.2, 15.0, -1.1]} castShadow>
                  <boxGeometry args={[1.8, 1.0, 1.6]} />
                </mesh>
                <mesh material={mats.steelDark} position={[-1.4, 15.75, -1.2]}>
                  <cylinderGeometry args={[0.05, 0.08, 2.4, 6]} />
                </mesh>
              </group>
            )}

            {/* PARCO URBANO (2x2 celle = 4x4m) */}
            {b.type === 'park' && (
              <group>
                <mesh material={mats.parkLawn} position={[0, 0.08, 0]} receiveShadow>
                  <boxGeometry args={[3.9, 0.16, 3.9]} />
                </mesh>
                <mesh material={mats.concrete} position={[0, 0.17, 0]} receiveShadow>
                  <boxGeometry args={[0.72, 0.04, 3.8]} />
                </mesh>
                <mesh material={mats.concrete} position={[0, 0.17, 0]} receiveShadow>
                  <boxGeometry args={[3.8, 0.04, 0.72]} />
                </mesh>
                <mesh material={mats.concrete} position={[0, 0.34, 0]} castShadow>
                  <cylinderGeometry args={[0.58, 0.68, 0.32, 10]} />
                </mesh>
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
                <mesh material={mats.wood} position={[1.15, 0.36, 1.05]} castShadow>
                  <boxGeometry args={[0.85, 0.22, 0.34]} />
                </mesh>
              </group>
            )}

            {/* MERCATO / EMPORIO (2x2 celle = 4x4m) */}
            {b.type === 'market' && (
              <group>
                <mesh material={mats.concrete} position={[0, 0.12, 0]} receiveShadow castShadow>
                  <boxGeometry args={[3.85, 0.24, 3.85]} />
                </mesh>
                <mesh material={mats.housePlasterWarm} position={[0, 1.15, -0.8]} castShadow receiveShadow>
                  <boxGeometry args={[3.3, 1.9, 1.6]} />
                </mesh>
                <mesh material={mats.aptAccent} position={[0, 2.18, -0.8]} castShadow>
                  <boxGeometry args={[3.5, 0.18, 1.8]} />
                </mesh>
                <mesh material={mats.windowGlassLit} position={[0, 1.68, 0.02]}>
                  <boxGeometry args={[1.6, 0.34, 0.06]} />
                </mesh>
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

            {/* Segnalatore 3D se casa/palazzo scollegato dalla strada */}
            {disconnected && (
              <mesh
                material={mats.warningBeacon}
                position={[0, b.type === 'apartment' ? 16.9 : 6.4, 0]}
              >
                <octahedronGeometry args={[0.38, 0]} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
