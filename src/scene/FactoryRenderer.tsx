import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { rotationToDelta, type GridRotation } from '../config/buildings';
import { RESOURCE_DEFS } from '../config/resources';
import {
  FACTORY_FIXED_DT,
  tickFactory,
  type PlacedBuilding,
} from '../engine/factoryEngine';
import { getTerrainHeight, gridToWorld } from '../engine/terrain';
import { buildingSpawnTimestamps } from '../store/harvestFeedback';
import { factorySim, useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';

const MAX_CONVEYORS = 600;
const MAX_BELT_ITEMS = 450;
const MAX_SMOKE_PUFFS = 80;

const dummy = new THREE.Object3D();
const tempColor = new THREE.Color();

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

/** Genera una texture procedurale 256x256 tileable per il tappeto del nastro con frecce direzionali. */
function createConveyorBeltTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base gomma industriale scura
  ctx.fillStyle = '#1e242c';
  ctx.fillRect(0, 0, size, size);

  // Scanalature trasversali dei rulli
  ctx.fillStyle = '#2a323d';
  for (let y = 0; y < size; y += 32) {
    ctx.fillRect(14, y, size - 28, 6);
  }

  // Bande laterali metalliche
  ctx.fillStyle = '#3c4654';
  ctx.fillRect(0, 0, 18, size);
  ctx.fillRect(size - 18, 0, 18, size);

  // Frecce direzionali verso +Z (che scorrono via UV offset)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let y = 48; y < size; y += 128) {
    ctx.beginPath();
    ctx.moveTo(size * 0.3, y - 16);
    ctx.lineTo(size * 0.5, y + 20);
    ctx.lineTo(size * 0.7, y - 16);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface SmokeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * Motore di rendering 3D PBR per la fabbrica + driver simulazione a 20 Hz:
 * - Nastri trasportatori in InstancedMesh con texture UV animata
 * - Oggetti/lingotti in movimento sui nastri in un unico InstancedMesh con curve morbide
 * - Edifici PBR dettagliati (Trivelle rotanti, Segherie, Fornaci incandescenti + fumo, Generatori, Solari)
 * Zero useState in useFrame (Regole 1, 2, 3).
 */
export function FactoryRenderer() {
  const buildingsVersion = useBuildStore((s) => s.buildingsVersion);

  const conveyorFrameRef = useRef<THREE.InstancedMesh>(null);
  const conveyorBeltRef = useRef<THREE.InstancedMesh>(null);
  const beltItemsRef = useRef<THREE.InstancedMesh>(null);
  const smokeRef = useRef<THREE.InstancedMesh>(null);

  // Refs per animazioni macchinari (posa elastica, punte trivelle, lame segherie, bocche fornaci, volani)
  const machineGroupRefs = useRef<Map<string, THREE.Group>>(new Map());
  const drillBitRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const sawBladeRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const furnaceGlowRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const coalFlywheelRefs = useRef<Map<string, THREE.Mesh>>(new Map());
  const animClockRef = useRef(0);

  const simAccumRef = useRef(0);
  const powerSyncAccumRef = useRef(0);
  const smokeSpawnAccumRef = useRef(0);
  const smokeCursorRef = useRef(0);

  const smokePoolRef = useRef<SmokeSlot[]>(
    Array.from({ length: MAX_SMOKE_PUFFS }, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vy: 0.9,
      life: 0,
      maxLife: 2.2,
    }))
  );

  // Elenco macchinari industriali (esclusi nastri, strade ed edifici cittadini)
  const machines = useMemo(() => {
    void buildingsVersion;
    const list: PlacedBuilding[] = [];
    for (let i = 0; i < factorySim.uniqueBuildings.length; i++) {
      const b = factorySim.uniqueBuildings[i];
      if (
        b.type === 'miner' ||
        b.type === 'sawmill' ||
        b.type === 'furnace' ||
        b.type === 'coal_generator' ||
        b.type === 'solar_panel'
      ) {
        list.push(b);
      }
    }
    return list;
  }, [buildingsVersion]);

  const assets = useMemo(() => {
    const asphalt = getProceduralPBR('asphalt');
    const steel = getProceduralPBR('brushed_steel');
    const concrete = getProceduralPBR('concrete');
    const solarPv = getProceduralPBR('solar_pv');
    const dirt = getProceduralPBR('dirt');
    const beltTex = createConveyorBeltTexture();

    const conveyorFrameGeo = new THREE.BoxGeometry(1.68, 0.24, 1.98);
    conveyorFrameGeo.translate(0, 0.14, 0);

    // Superficie piana superiore del nastro con UV univoci (v=1 a -Z, v=0 a +Z)
    const conveyorBeltGeo = new THREE.PlaneGeometry(1.42, 2.0);
    conveyorBeltGeo.rotateX(-Math.PI / 2);
    conveyorBeltGeo.translate(0, 0.275, 0);

    const beltItemGeo = new THREE.BoxGeometry(0.46, 0.24, 0.56);
    const smokeGeo = new THREE.DodecahedronGeometry(0.28, 0);

    const steelDarkMat = new THREE.MeshStandardMaterial({
      color: '#343e4c',
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: steel.roughnessMap,
      roughness: 0.48,
      metalness: 0.72,
    });

    const steelLightMat = new THREE.MeshStandardMaterial({
      color: '#b4c0ce',
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.34,
      metalness: 0.85,
    });

    const conveyorBeltMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: beltTex,
      normalMap: asphalt.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.82,
      metalness: 0.08,
    });

    const beltItemMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: steel.roughnessMap,
      roughness: 0.44,
      metalness: 0.38,
    });

    const minerYellowMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.46,
      metalness: 0.45,
    });

    const statusLedMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: new THREE.Color('#22c55e'),
      emissiveIntensity: 2.0,
      roughness: 0.2,
      toneMapped: false,
    });

    const sawmillAccentMat = new THREE.MeshStandardMaterial({
      color: '#2e8b57',
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.52,
      metalness: 0.35,
    });

    const timberMat = new THREE.MeshStandardMaterial({
      color: '#8c5e38',
      map: dirt.map,
      normalMap: dirt.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: dirt.roughnessMap,
      roughness: 0.9,
    });

    const furnaceBodyMat = new THREE.MeshStandardMaterial({
      color: '#4b4340',
      map: concrete.map,
      normalMap: concrete.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: concrete.roughnessMap,
      roughness: 0.86,
      metalness: 0.25,
    });

    const furnaceGlowMat = new THREE.MeshStandardMaterial({
      color: '#ff9b42',
      emissive: new THREE.Color('#ff5510'),
      emissiveIntensity: 2.5,
      roughness: 0.2,
      toneMapped: false,
    });

    const coalGenMat = new THREE.MeshStandardMaterial({
      color: '#4e5c6e',
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughness: 0.52,
      metalness: 0.58,
    });

    const solarPanelMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: solarPv.map,
      normalMap: solarPv.normalMap,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughnessMap: solarPv.roughnessMap,
      roughness: 0.15,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.7,
    });

    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    return {
      beltTex,
      conveyorFrameGeo,
      conveyorBeltGeo,
      beltItemGeo,
      smokeGeo,
      steelDarkMat,
      steelLightMat,
      conveyorBeltMat,
      beltItemMat,
      minerAccentMat: minerYellowMat,
      statusLedMat,
      sawmillAccentMat,
      timberMat,
      furnaceBodyMat,
      furnaceGlowMat,
      coalGenMat,
      solarPanelMat,
      smokeMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.beltTex.dispose();
      assets.conveyorFrameGeo.dispose();
      assets.conveyorBeltGeo.dispose();
      assets.beltItemGeo.dispose();
      assets.smokeGeo.dispose();
      assets.steelDarkMat.dispose();
      assets.steelLightMat.dispose();
      assets.conveyorBeltMat.dispose();
      assets.beltItemMat.dispose();
      assets.minerAccentMat.dispose();
      assets.statusLedMat.dispose();
      assets.sawmillAccentMat.dispose();
      assets.timberMat.dispose();
      assets.furnaceBodyMat.dispose();
      assets.furnaceGlowMat.dispose();
      assets.coalGenMat.dispose();
      assets.solarPanelMat.dispose();
      assets.smokeMat.dispose();
    };
  }, [assets]);

  // Aggiorna le matrici InstancedMesh dei nastri quando cambia la griglia
  useEffect(() => {
    const frameMesh = conveyorFrameRef.current;
    const beltMesh = conveyorBeltRef.current;
    if (!frameMesh || !beltMesh) return;

    let count = 0;
    factorySim.buildings.forEach((b) => {
      if (b.type !== 'conveyor' || count >= MAX_CONVEYORS) return;
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, rotToRadY(b.rotation), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      frameMesh.setMatrixAt(count, dummy.matrix);
      beltMesh.setMatrixAt(count, dummy.matrix);
      count++;
    });

    frameMesh.count = count;
    beltMesh.count = count;
    frameMesh.instanceMatrix.needsUpdate = true;
    beltMesh.instanceMatrix.needsUpdate = true;
  }, [buildingsVersion]);

  // Loop 3D: simulazione 20 Hz, animazione UV nastri, interpolazione oggetti, rotori e fumo (zero useState)
  useFrame((_, delta) => {
    const game = useGameStore.getState();
    const paused = game.screen !== 'playing' || game.pauseMenuOpen || game.timeSpeed === 0;
    const dt = paused ? 0 : Math.min(delta, 0.08) * game.timeSpeed;

    // 1. Simulazione fabbrica + città a timestep fisso 20 Hz
    if (dt > 0) {
      simAccumRef.current += dt;
      while (simAccumRef.current >= FACTORY_FIXED_DT) {
        simAccumRef.current -= FACTORY_FIXED_DT;
        const sellMult = 1 + factorySim.city.marketSellBonus;
        tickFactory(factorySim, FACTORY_FIXED_DT, {
          onDeliverToBase: (res) => game.deliverResourceToBase(res, sellMult),
          consumeCoalFromGlobal: game.consumeCoalFromGlobal,
          onCollectTaxes: game.collectTaxes,
          gameMode: game.gameMode,
          unlockedTechs: game.unlockedTechs,
        });
      }
    }

    // Sincronizza KPI energia e città verso HUD ogni 0.25s (solo se variati)
    powerSyncAccumRef.current += dt;
    if (powerSyncAccumRef.current >= 0.25) {
      powerSyncAccumRef.current = 0;
      useBuildStore.getState().syncSimulationStats();
    }

    // 2. Scroll UV continuo dei nastri trasportatori nella direzione corretta (+Z locale, allineato agli oggetti)
    const beltUvSpeed = game.unlockedTechs.includes('fast_logistics') ? 0.95 * 1.35 : 0.95;
    assets.beltTex.offset.y = (assets.beltTex.offset.y + dt * beltUvSpeed) % 1;

    // 3. Aggiornamento InstancedMesh degli oggetti in movimento sui nastri (con curve morbide)
    const itemMesh = beltItemsRef.current;
    if (itemMesh) {
      const items = factorySim.beltItems;
      const count = Math.min(items.length, MAX_BELT_ITEMS);

      for (let i = 0; i < count; i++) {
        const item = items[i];
        const center = gridToWorld(item.gx, item.gz);
        const from = gridToWorld(item.fromGx, item.fromGz);
        const belt = factorySim.buildings.get(`${item.gx},${item.gz}`);

        const entryX = (from.x + center.x) * 0.5;
        const entryZ = (from.z + center.z) * 0.5;

        let exitX = center.x;
        let exitZ = center.z;
        if (belt) {
          const [dgx, dgz] = rotationToDelta(belt.rotation);
          const next = gridToWorld(item.gx + dgx, item.gz + dgz);
          exitX = (center.x + next.x) * 0.5;
          exitZ = (center.z + next.z) * 0.5;
        }

        // Interpolazione quadratica di Bézier (ingresso → centro cella → uscita) per curve automatiche morbide
        const t = Math.max(0, Math.min(1, item.progress));
        const invT = 1 - t;
        const wx = invT * invT * entryX + 2 * invT * t * center.x + t * t * exitX;
        const wz = invT * invT * entryZ + 2 * invT * t * center.z + t * t * exitZ;
        const wy = getTerrainHeight(wx, wz) + 0.44;

        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(0, belt ? rotToRadY(belt.rotation) : 0, 0);
        const isRefined = RESOURCE_DEFS[item.resource].isRefined;
        dummy.scale.set(isRefined ? 1.05 : 0.88, isRefined ? 0.72 : 1.0, isRefined ? 1.15 : 0.88);
        dummy.updateMatrix();

        itemMesh.setMatrixAt(i, dummy.matrix);
        tempColor.set(RESOURCE_DEFS[item.resource].uiColor);
        itemMesh.setColorAt(i, tempColor);
      }

      itemMesh.count = count;
      itemMesh.instanceMatrix.needsUpdate = true;
      if (itemMesh.instanceColor) itemMesh.instanceColor.needsUpdate = true;
    }

    // 4. Animazioni posa elastica (0.25s) e macchinari vivi (trivelle, segherie, fornaci, generatori)
    animClockRef.current += dt;
    const nowPerf = performance.now();

    factorySim.buildings.forEach((b) => {
      const grp = machineGroupRefs.current.get(b.id);
      if (grp) {
        const spawnTs = buildingSpawnTimestamps.get(b.id);
        if (spawnTs !== undefined) {
          const elapsed = (nowPerf - spawnTs) / 250;
          if (elapsed >= 1) {
            grp.scale.set(1, 1, 1);
            buildingSpawnTimestamps.delete(b.id);
          } else {
            const overshoot = 1 + Math.sin(elapsed * Math.PI) * 0.16;
            const sy = Math.max(0.15, elapsed * overshoot);
            grp.scale.set(1, sy, 1);
          }
        }
      }

      if (b.type === 'miner') {
        const bit = drillBitRefs.current.get(b.id);
        if (bit && b.active) {
          bit.rotation.y += dt * 11 * factorySim.power.efficiency;
          bit.position.y = 0.42 + Math.sin(animClockRef.current * 44 + b.gx) * 0.045;
        }
      } else if (b.type === 'sawmill') {
        const blade = sawBladeRefs.current.get(b.id);
        if (blade && b.active) {
          blade.rotation.x += dt * 15 * factorySim.power.efficiency;
        }
      } else if (b.type === 'furnace') {
        const glow = furnaceGlowRefs.current.get(b.id);
        if (glow) {
          glow.visible = b.active;
        }
      } else if (b.type === 'coal_generator') {
        const wheel = coalFlywheelRefs.current.get(b.id);
        if (wheel && b.active) {
          wheel.rotation.x += dt * 9.5;
        }
      }
    });

    // 5. Fumo leggero dai camini di Fornaci e Generatori a Carbone attivi (InstancedMesh)
    smokeSpawnAccumRef.current += dt;
    if (smokeSpawnAccumRef.current >= 0.32) {
      smokeSpawnAccumRef.current = 0;
      const pool = smokePoolRef.current;

      factorySim.buildings.forEach((b) => {
        if (!b.active) return;
        if (b.type !== 'furnace' && b.type !== 'coal_generator') return;

        const slot = pool[smokeCursorRef.current];
        smokeCursorRef.current = (smokeCursorRef.current + 1) % MAX_SMOKE_PUFFS;
        slot.active = true;
        slot.x = b.x + (Math.random() - 0.5) * 0.2;
        slot.y = b.y + 2.75;
        slot.z = b.z + (Math.random() - 0.5) * 0.2;
        slot.vy = 0.85 + Math.random() * 0.45;
        slot.maxLife = 2.0 + Math.random() * 0.8;
        slot.life = slot.maxLife;
      });
    }

    const smokeMesh = smokeRef.current;
    if (smokeMesh) {
      const pool = smokePoolRef.current;
      let activeSmoke = 0;

      for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.y += p.vy * dt;
        p.x += 0.22 * dt;
        const progress = 1 - p.life / p.maxLife;
        const scale = 0.45 + progress * 1.15;

        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(progress * 2, progress * 1.4, 0);
        dummy.scale.setScalar(scale * (1 - progress * 0.35));
        dummy.updateMatrix();
        smokeMesh.setMatrixAt(activeSmoke, dummy.matrix);
        activeSmoke++;
      }

      smokeMesh.count = activeSmoke;
      smokeMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="factory-renderer">
      {/* Nastri Trasportatori (InstancedMesh) */}
      <instancedMesh
        ref={conveyorFrameRef}
        args={[assets.conveyorFrameGeo, assets.steelDarkMat, MAX_CONVEYORS]}
        count={0}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={conveyorBeltRef}
        args={[assets.conveyorBeltGeo, assets.conveyorBeltMat, MAX_CONVEYORS]}
        count={0}
        receiveShadow
        frustumCulled={false}
      />

      {/* Oggetti & Lingotti sui Nastri (unico InstancedMesh) */}
      <instancedMesh
        ref={beltItemsRef}
        args={[assets.beltItemGeo, assets.beltItemMat, MAX_BELT_ITEMS]}
        count={0}
        castShadow
        frustumCulled={false}
      />

      {/* Fumo camini (unico InstancedMesh) */}
      <instancedMesh
        ref={smokeRef}
        args={[assets.smokeGeo, assets.smokeMat, MAX_SMOKE_PUFFS]}
        count={0}
        frustumCulled={false}
      />

      {/* Macchinari PBR piazzati */}
      {machines.map((b) => {
        const rotY = rotToRadY(b.rotation);
        return (
          <group
            key={b.id}
            ref={(el) => {
              if (el) machineGroupRefs.current.set(b.id, el);
              else machineGroupRefs.current.delete(b.id);
            }}
            position={[b.x, b.y, b.z]}
            rotation={[0, rotY, 0]}
          >
            {/* TRIVELLA AUTOMATICA: traliccio metallico giallo-industriale + punta elicoidale rotante + motore + scarico + LED */}
            {b.type === 'miner' && (
              <group>
                {/* Telaio basamento aperto */}
                <mesh material={assets.steelDarkMat} position={[-0.75, 0.14, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.24, 0.28, 1.72]} />
                </mesh>
                <mesh material={assets.steelDarkMat} position={[0.75, 0.14, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.24, 0.28, 1.72]} />
                </mesh>
                <mesh material={assets.steelDarkMat} position={[0, 0.14, -0.75]} castShadow receiveShadow>
                  <boxGeometry args={[1.65, 0.28, 0.24]} />
                </mesh>
                {/* 4 Montanti traliccio giallo-industriale */}
                {[
                  [-0.68, -0.68],
                  [0.68, -0.68],
                  [-0.68, 0.68],
                  [0.68, 0.68],
                ].map(([px, pz], idx) => (
                  <mesh key={idx} material={assets.minerAccentMat} position={[px, 1.05, pz]} castShadow>
                    <boxGeometry args={[0.14, 1.85, 0.14]} />
                  </mesh>
                ))}
                {/* Ponte superiore con spia di stato */}
                <mesh material={assets.minerAccentMat} position={[0, 1.95, 0]} castShadow>
                  <boxGeometry args={[1.56, 0.22, 1.56]} />
                </mesh>
                <mesh material={assets.steelDarkMat} position={[0, 1.65, 0]} castShadow>
                  <cylinderGeometry args={[0.38, 0.42, 0.45, 10]} />
                </mesh>
                <mesh material={assets.statusLedMat} position={[0.55, 2.12, 0.55]}>
                  <sphereGeometry args={[0.1, 8, 8]} />
                </mesh>
                {/* Punta elicoidale/cono metallico rotante al centro */}
                <group
                  ref={(el) => {
                    if (el) drillBitRefs.current.set(b.id, el as unknown as THREE.Mesh);
                    else drillBitRefs.current.delete(b.id);
                  }}
                  position={[0, 0.42, 0]}
                >
                  <mesh material={assets.steelLightMat} position={[0, 0.45, 0]} rotation={[Math.PI, 0, 0]} castShadow>
                    <coneGeometry args={[0.42, 1.25, 8]} />
                  </mesh>
                  <mesh material={assets.steelDarkMat} position={[0, 0.65, 0]} rotation={[0.22, 0, 0]}>
                    <torusGeometry args={[0.34, 0.055, 6, 12]} />
                  </mesh>
                  <mesh material={assets.steelDarkMat} position={[0, 0.35, 0]} rotation={[0.22, 1.1, 0]}>
                    <torusGeometry args={[0.24, 0.05, 6, 12]} />
                  </mesh>
                </group>
                {/* Motore laterale */}
                <mesh material={assets.steelDarkMat} position={[-0.78, 0.92, -0.1]} castShadow>
                  <boxGeometry args={[0.42, 0.56, 0.72]} />
                </mesh>
                {/* Tubo / scivolo di scarico sul lato di uscita (+Z) */}
                <mesh material={assets.steelLightMat} position={[0, 0.58, 0.76]} rotation={[0.24, 0, 0]} castShadow>
                  <boxGeometry args={[0.64, 0.34, 0.56]} />
                </mesh>
              </group>
            )}

            {/* SEGHERIA: banco di taglio aperto + lama circolare ben visibile + catasta tronchi + tettoia parziale */}
            {b.type === 'sawmill' && (
              <group>
                {/* Banco di taglio in acciaio e legno */}
                <mesh material={assets.steelDarkMat} position={[0, 0.34, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.72, 0.68, 1.56]} />
                </mesh>
                <mesh material={assets.timberMat} position={[0, 0.71, 0]} receiveShadow>
                  <boxGeometry args={[1.66, 0.08, 1.48]} />
                </mesh>
                {/* Lama circolare metallica dentata ben visibile */}
                <mesh
                  ref={(el) => {
                    if (el) sawBladeRefs.current.set(b.id, el);
                    else sawBladeRefs.current.delete(b.id);
                  }}
                  material={assets.steelLightMat}
                  position={[0, 0.92, 0.12]}
                  rotation={[0, 0, Math.PI / 2]}
                  castShadow
                >
                  <cylinderGeometry args={[0.46, 0.46, 0.05, 16]} />
                </mesh>
                {/* Catasta di tronchi in ingresso (-Z) */}
                {[-0.36, 0, 0.36].map((lx, idx) => (
                  <mesh
                    key={idx}
                    material={assets.timberMat}
                    position={[lx, 0.88, -0.58]}
                    rotation={[Math.PI / 2, 0, 0]}
                    castShadow
                  >
                    <cylinderGeometry args={[0.13, 0.13, 0.68, 8]} />
                  </mesh>
                ))}
                {/* 2 Pilastri e tettoia inclinata parziale (lascia la lama in vista) */}
                <mesh material={assets.steelDarkMat} position={[-0.72, 1.18, -0.64]} castShadow>
                  <boxGeometry args={[0.12, 1.15, 0.12]} />
                </mesh>
                <mesh material={assets.steelDarkMat} position={[0.72, 1.18, -0.64]} castShadow>
                  <boxGeometry args={[0.12, 1.15, 0.12]} />
                </mesh>
                <mesh
                  material={assets.sawmillAccentMat}
                  position={[0, 1.72, -0.45]}
                  rotation={[0.24, 0, 0]}
                  castShadow
                >
                  <boxGeometry args={[1.76, 0.12, 0.95]} />
                </mesh>
              </group>
            )}

            {/* FORNACE: base in mattoni/acciaio + grata frontale incandescente + tubature + tramoggia + camino */}
            {b.type === 'furnace' && (
              <group>
                {/* Basamento e camera di combustione */}
                <mesh material={assets.steelDarkMat} position={[0, 0.16, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.82, 0.32, 1.82]} />
                </mesh>
                <mesh material={assets.furnaceBodyMat} position={[0, 0.95, -0.05]} castShadow receiveShadow>
                  <boxGeometry args={[1.56, 1.32, 1.52]} />
                </mesh>
                {/* Tramoggia superiore */}
                <mesh material={assets.steelDarkMat} position={[0, 1.82, -0.05]} castShadow>
                  <cylinderGeometry args={[0.64, 0.42, 0.42, 4]} />
                </mesh>
                {/* Camino metallico */}
                <mesh material={assets.steelDarkMat} position={[-0.38, 2.25, -0.35]} castShadow>
                  <cylinderGeometry args={[0.24, 0.32, 1.55, 10]} />
                </mesh>
                {/* Tubature laterali */}
                <mesh material={assets.steelLightMat} position={[0.84, 0.95, 0]} castShadow>
                  <cylinderGeometry args={[0.12, 0.12, 1.15, 8]} />
                </mesh>
                {/* Bocca incandescente (attiva Bloom quando la fornace fonde) */}
                <mesh
                  ref={(el) => {
                    if (el) furnaceGlowRefs.current.set(b.id, el);
                    else furnaceGlowRefs.current.delete(b.id);
                  }}
                  material={assets.furnaceGlowMat}
                  position={[0, 0.64, 0.72]}
                  visible={b.active}
                >
                  <boxGeometry args={[0.84, 0.56, 0.06]} />
                </mesh>
                {/* Grata metallica frontale davanti al fuoco */}
                {[-0.26, 0, 0.26].map((gx, idx) => (
                  <mesh key={idx} material={assets.steelDarkMat} position={[gx, 0.64, 0.76]}>
                    <boxGeometry args={[0.06, 0.6, 0.05]} />
                  </mesh>
                ))}
              </group>
            )}

            {b.type === 'coal_generator' && (
              <group>
                <mesh material={assets.steelDarkMat} position={[0, 0.22, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.82, 0.44, 1.82]} />
                </mesh>
                <mesh material={assets.coalGenMat} position={[0, 0.95, 0]} castShadow>
                  <boxGeometry args={[1.45, 1.05, 1.35]} />
                </mesh>
                <mesh material={assets.steelDarkMat} position={[-0.35, 2.0, -0.25]} castShadow>
                  <cylinderGeometry args={[0.24, 0.3, 1.35, 8]} />
                </mesh>
                <mesh material={assets.minerAccentMat} position={[0.4, 1.05, 0.68]}>
                  <boxGeometry args={[0.45, 0.35, 0.08]} />
                </mesh>
                {/* Volano rotante del generatore */}
                <mesh
                  ref={(el) => {
                    if (el) coalFlywheelRefs.current.set(b.id, el);
                    else coalFlywheelRefs.current.delete(b.id);
                  }}
                  material={assets.steelLightMat}
                  position={[0.78, 0.92, 0]}
                  rotation={[0, 0, Math.PI / 2]}
                  castShadow
                >
                  <cylinderGeometry args={[0.36, 0.36, 0.14, 10]} />
                </mesh>
              </group>
            )}

            {b.type === 'solar_panel' && (
              <group>
                <mesh material={assets.steelDarkMat} position={[0, 0.45, 0]} castShadow receiveShadow>
                  <cylinderGeometry args={[0.18, 0.28, 0.9, 8]} />
                </mesh>
                {/* Pannello fotovoltaico inclinato riflettente */}
                <group position={[0, 0.98, 0]} rotation={[0.42, 0, 0]}>
                  <mesh material={assets.steelLightMat} castShadow>
                    <boxGeometry args={[1.82, 0.08, 1.65]} />
                  </mesh>
                  <mesh material={assets.solarPanelMat} position={[0, 0.05, 0]}>
                    <boxGeometry args={[1.7, 0.03, 1.52]} />
                  </mesh>
                </group>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}
