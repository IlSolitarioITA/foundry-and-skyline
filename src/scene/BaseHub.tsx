import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { getTerrainHeight } from '../engine/terrain';
import { cameraSyncState } from '../store/targetingState';
import { useGameStore } from '../store/useGameStore';

export const BASE_HUB_POSITION: readonly [number, number] = [0, 0];
const HUB_INTERACT_RADIUS = 11.5;

/**
 * Deposito Base 3D PBR al centro della vallata pianeggiante (x=0, z=0):
 * piazzola asfaltata, tettoia industriale in acciaio, container cargo,
 * luci calde emissive (Bloom) e zona di scarico interattiva.
 */
export function BaseHub() {
  const groundY = useMemo(() => getTerrainHeight(BASE_HUB_POSITION[0], BASE_HUB_POSITION[1]), []);
  const beaconRingRef = useRef<THREE.Mesh>(null);
  const pulseRef = useRef(0);

  const materials = useMemo(() => {
    const asphalt = getProceduralPBR('asphalt');
    const rock = getProceduralPBR('rock');
    const dirt = getProceduralPBR('dirt');

    const padMat = new THREE.MeshStandardMaterial({
      color: '#464d56',
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.85,
      metalness: 0.05,
    });

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#9aa3ad',
      map: rock.map,
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.9,
      metalness: 0.02,
    });

    const steelDarkMat = new THREE.MeshStandardMaterial({
      color: '#2b3440',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.42,
      metalness: 0.78,
    });

    const roofMat = new THREE.MeshStandardMaterial({
      color: '#4c5b6b',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.48,
      metalness: 0.65,
    });

    const containerMat = new THREE.MeshStandardMaterial({
      color: '#1e5b88',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.5,
      metalness: 0.58,
    });

    const crateMat = new THREE.MeshStandardMaterial({
      color: '#8f653e',
      map: dirt.map,
      normalMap: dirt.normalMap,
      roughnessMap: dirt.roughnessMap,
      roughness: 0.88,
      metalness: 0.0,
    });

    const safetyStripeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      normalMap: asphalt.normalMap,
      roughness: 0.6,
      metalness: 0.1,
    });

    const warmLampMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 2.1,
      roughness: 0.2,
      toneMapped: false,
    });

    const terminalScreenMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: new THREE.Color('#0ea5e9'),
      emissiveIntensity: 1.7,
      roughness: 0.15,
      toneMapped: false,
    });

    return {
      padMat,
      concreteMat,
      steelDarkMat,
      roofMat,
      containerMat,
      crateMat,
      safetyStripeMat,
      warmLampMat,
      terminalScreenMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  // Controllo prossimità giocatore al Deposito Base + pulsazione zona scarico (zero useState)
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    pulseRef.current += dt * 2.2;

    if (beaconRingRef.current) {
      const s = 1 + Math.sin(pulseRef.current) * 0.035;
      beaconRingRef.current.scale.set(s, s, 1);
    }

    const state = useGameStore.getState();
    if (state.cameraMode === 'first_person') {
      const dx = cameraSyncState.playerX - BASE_HUB_POSITION[0];
      const dz = cameraSyncState.playerZ - BASE_HUB_POSITION[1];
      const near = dx * dx + dz * dz <= HUB_INTERACT_RADIUS * HUB_INTERACT_RADIUS;
      if (state.nearBaseHub !== near) {
        state.setNearBaseHub(near);
      }
    } else if (state.nearBaseHub) {
      state.setNearBaseHub(false);
    }
  });

  return (
    <group
      name="base-hub"
      position={[BASE_HUB_POSITION[0], groundY, BASE_HUB_POSITION[1]]}
      onClick={(e) => {
        if (useGameStore.getState().cameraMode === 'strategic') {
          e.stopPropagation();
          useGameStore.getState().setUpgradeModalOpen(true);
        }
      }}
    >
      {/* Fondazione in cemento (affonda nel terreno per evitare fessure su lievi pendenze) */}
      <mesh material={materials.concreteMat} position={[0, -0.35, 0]} receiveShadow castShadow>
        <boxGeometry args={[12.8, 1.1, 10.8]} />
      </mesh>

      {/* Piazzola asfaltata superiore */}
      <mesh material={materials.padMat} position={[0, 0.22, 0]} receiveShadow>
        <boxGeometry args={[12.0, 0.08, 10.0]} />
      </mesh>

      {/* 4 Pilastri portanti in acciaio della tettoia */}
      {[
        [-5.1, -3.9],
        [5.1, -3.9],
        [-5.1, 1.3],
        [5.1, 1.3],
      ].map(([px, pz], idx) => (
        <mesh
          key={idx}
          material={materials.steelDarkMat}
          position={[px, 2.35, pz]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.34, 4.2, 0.34]} />
        </mesh>
      ))}

      {/* Travi orizzontali */}
      <mesh material={materials.steelDarkMat} position={[0, 4.35, -3.9]} castShadow>
        <boxGeometry args={[10.6, 0.28, 0.32]} />
      </mesh>
      <mesh material={materials.steelDarkMat} position={[0, 4.35, 1.3]} castShadow>
        <boxGeometry args={[10.6, 0.28, 0.32]} />
      </mesh>

      {/* Tettoia industriale leggermente inclinata */}
      <mesh
        material={materials.roofMat}
        position={[0, 4.65, -1.3]}
        rotation={[0.07, 0, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[11.4, 0.24, 6.4]} />
      </mesh>

      {/* Fascia di sicurezza arancione sul bordo tettoia */}
      <mesh material={materials.safetyStripeMat} position={[0, 4.46, 1.85]} castShadow>
        <boxGeometry args={[11.4, 0.14, 0.12]} />
      </mesh>

      {/* Container cargo industriale sotto la tettoia */}
      <mesh material={materials.containerMat} position={[-2.6, 1.55, -2.0]} castShadow receiveShadow>
        <boxGeometry args={[4.6, 2.6, 2.4]} />
      </mesh>
      {/* Nerbature metalliche container */}
      {[-4.2, -3.2, -2.2, -1.2, -0.6].map((rx, idx) => (
        <mesh key={idx} material={materials.steelDarkMat} position={[rx, 1.55, -0.78]}>
          <boxGeometry args={[0.12, 2.45, 0.08]} />
        </mesh>
      ))}

      {/* Casse di stoccaggio e banco officina */}
      <mesh material={materials.crateMat} position={[2.8, 0.85, -2.4]} castShadow receiveShadow>
        <boxGeometry args={[1.3, 1.2, 1.3]} />
      </mesh>
      <mesh material={materials.crateMat} position={[4.1, 0.72, -1.9]} castShadow receiveShadow>
        <boxGeometry args={[1.0, 0.95, 1.0]} />
      </mesh>

      {/* Terminale Officina / Vendita con schermo emissivo */}
      <group position={[3.6, 0.25, 0.6]}>
        <mesh material={materials.steelDarkMat} position={[0, 0.75, 0]} castShadow>
          <boxGeometry args={[1.1, 1.5, 0.65]} />
        </mesh>
        <mesh material={materials.terminalScreenMat} position={[0, 1.05, 0.34]}>
          <planeGeometry args={[0.78, 0.48]} />
        </mesh>
      </group>

      {/* 2 Lampade industriali calde sotto la tettoia (Bloom) */}
      <mesh material={materials.warmLampMat} position={[-2.4, 4.38, -0.6]}>
        <boxGeometry args={[1.4, 0.12, 0.32]} />
      </mesh>
      <mesh material={materials.warmLampMat} position={[2.4, 4.38, -0.6]}>
        <boxGeometry args={[1.4, 0.12, 0.32]} />
      </mesh>

      {/* Luce calda locale morbida */}
      <pointLight position={[0, 3.8, -0.4]} color="#ffcf86" intensity={5.5} distance={15} decay={2} />

      {/* Piazzola di scarico anteriore evidenziata */}
      <mesh
        ref={beaconRingRef}
        position={[0, 0.28, 3.3]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={materials.safetyStripeMat}
      >
        <ringGeometry args={[1.35, 1.62, 32]} />
      </mesh>
    </group>
  );
}
