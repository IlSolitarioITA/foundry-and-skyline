import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getProceduralPBR } from '../assets/proceduralTextures';
import { toolAnimState } from '../store/harvestFeedback';
import { useGameStore } from '../store/useGameStore';

const offsetVec = new THREE.Vector3();
const localEuler = new THREE.Euler();
const localQuat = new THREE.Quaternion();

/**
 * Attrezzo 3D impugnato in 1ª Persona nell'angolo in basso a destra.
 * Cambia forma e materiale PBR al salire di Tier (1..5):
 * 1: Piccone di Pietra · 2: Piccone di Ferro · 3: Trivella d'Acciaio
 * 4: Trivella al Titanio · 5: Estrattore Laser con punta emissiva (Bloom)
 */
export function FirstPersonTool() {
  const { camera } = useThree();
  const cameraMode = useGameStore((s) => s.cameraMode);
  const toolLevel = useGameStore((s) => s.toolLevel);

  const rootRef = useRef<THREE.Group>(null);
  const drillBitRef = useRef<THREE.Mesh>(null);
  const laserBeamRef = useRef<THREE.Mesh>(null);
  const clockRef = useRef(0);

  const materials = useMemo(() => {
    const dirt = getProceduralPBR('dirt');
    const rock = getProceduralPBR('rock');

    const woodHandle = new THREE.MeshStandardMaterial({
      color: '#7a5436',
      map: dirt.map,
      normalMap: dirt.normalMap,
      roughnessMap: dirt.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    });

    const gripDark = new THREE.MeshStandardMaterial({
      color: '#2c333d',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.72,
      metalness: 0.25,
    });

    const stoneHead = new THREE.MeshStandardMaterial({
      color: '#aeb7c2',
      map: rock.map,
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.85,
      metalness: 0.05,
    });

    const ironHead = new THREE.MeshStandardMaterial({
      color: '#6e7782',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.34,
      metalness: 0.84,
    });

    const steelBody = new THREE.MeshStandardMaterial({
      color: '#d98a2b',
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.42,
      metalness: 0.55,
    });

    const steelBit = new THREE.MeshStandardMaterial({
      color: '#9aa4b0',
      normalMap: rock.normalMap,
      roughness: 0.26,
      metalness: 0.9,
    });

    const titaniumBody = new THREE.MeshStandardMaterial({
      color: '#344152',
      normalMap: rock.normalMap,
      roughness: 0.32,
      metalness: 0.78,
    });

    const titaniumBit = new THREE.MeshStandardMaterial({
      color: '#dce8f5',
      normalMap: rock.normalMap,
      roughness: 0.16,
      metalness: 0.96,
    });

    const laserBody = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      normalMap: rock.normalMap,
      roughness: 0.28,
      metalness: 0.82,
    });

    const laserEmissive = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: 2.3,
      roughness: 0.15,
      metalness: 0.1,
      toneMapped: false,
    });

    const laserBeam = new THREE.MeshStandardMaterial({
      color: '#a5f3fc',
      emissive: new THREE.Color('#06b6d4'),
      emissiveIntensity: 2.8,
      roughness: 0.1,
      transparent: true,
      opacity: 0.78,
      toneMapped: false,
    });

    return {
      woodHandle,
      gripDark,
      stoneHead,
      ironHead,
      steelBody,
      steelBit,
      titaniumBody,
      titaniumBit,
      laserBody,
      laserEmissive,
      laserBeam,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((_, delta) => {
    const group = rootRef.current;
    if (!group) return;

    const mode = useGameStore.getState().cameraMode;
    if (mode !== 'first_person') {
      group.visible = false;
      return;
    }

    group.visible = true;
    const dt = Math.min(delta, 0.05);
    clockRef.current += dt;

    if (toolAnimState.swingTimer > 0) {
      toolAnimState.swingTimer = Math.max(0, toolAnimState.swingTimer - dt);
    }

    const level = useGameStore.getState().toolLevel;
    const t = clockRef.current;

    // Respiro morbido idle
    const idleX = Math.sin(t * 1.9) * 0.008;
    const idleY = Math.cos(t * 3.8) * 0.008;

    let animX = 0;
    let animY = 0;
    let animZ = 0;
    let pitchKick = 0;
    let yawKick = 0;

    if (toolAnimState.swingTimer > 0) {
      const progress = 1 - toolAnimState.swingTimer / toolAnimState.swingDuration;
      const strike = Math.sin(progress * Math.PI);

      if (level <= 2) {
        // Colpo deciso di piccone
        pitchKick = -strike * 0.85;
        yawKick = strike * 0.22;
        animZ = -strike * 0.14;
        animY = -strike * 0.08;
      } else if (level <= 4) {
        // Vibrazione ad alta frequenza della trivella
        animZ = -strike * 0.08 + Math.sin(t * 65) * 0.012;
        animX = Math.cos(t * 58) * 0.008;
        pitchKick = -strike * 0.12;
      } else {
        // Rinculo lieve del laser estrattore
        animZ = strike * 0.04;
        pitchKick = strike * 0.06;
      }
    }

    // Rotazione punta della trivella (Tier 3-4)
    if (drillBitRef.current) {
      const spinSpeed = toolAnimState.swingTimer > 0 || toolAnimState.isMiningHeld ? 26 : 2.2;
      drillBitRef.current.rotation.y += spinSpeed * dt;
    }

    // Fascio laser visibile durante l'estrazione (Tier 5)
    if (laserBeamRef.current) {
      laserBeamRef.current.visible = level === 5 && toolAnimState.swingTimer > 0;
    }

    // Posiziona l'attrezzo nello spazio camera (angolo basso-destra)
    offsetVec.set(0.36 + idleX + animX, -0.3 + idleY + animY, -0.62 + animZ);
    offsetVec.applyQuaternion(camera.quaternion);
    group.position.copy(camera.position).add(offsetVec);

    localEuler.set(0.18 + pitchKick, -0.28 + yawKick, 0.06, 'YXZ');
    localQuat.setFromEuler(localEuler);
    group.quaternion.copy(camera.quaternion).multiply(localQuat);
  });

  if (cameraMode !== 'first_person') return null;

  return (
    <group ref={rootRef} renderOrder={2}>
      {/* Tier 1 & 2: Piccone (Pietra / Ferro) */}
      {toolLevel <= 2 && (
        <group>
          <mesh material={toolLevel === 1 ? materials.woodHandle : materials.gripDark} position={[0, -0.06, 0]}>
            <cylinderGeometry args={[0.022, 0.028, 0.54, 8]} />
          </mesh>
          {/* Testa del piccone */}
          <mesh
            material={toolLevel === 1 ? materials.stoneHead : materials.ironHead}
            position={[0, 0.19, -0.02]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <boxGeometry args={[0.065, 0.34, 0.075]} />
          </mesh>
          {/* Punta anteriore affilata */}
          <mesh
            material={toolLevel === 1 ? materials.stoneHead : materials.ironHead}
            position={[0, 0.19, -0.24]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <coneGeometry args={[0.044, 0.16, 4]} />
          </mesh>
        </group>
      )}

      {/* Tier 3 & 4: Trivella Industriale (Acciaio / Titanio) */}
      {(toolLevel === 3 || toolLevel === 4) && (
        <group rotation={[0.12, 0, 0]}>
          {/* Corpo motore */}
          <mesh
            material={toolLevel === 3 ? materials.steelBody : materials.titaniumBody}
            position={[0, 0.02, 0.02]}
          >
            <boxGeometry args={[0.15, 0.14, 0.32]} />
          </mesh>
          {/* Impugnatura */}
          <mesh material={materials.gripDark} position={[0, -0.1, 0.1]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[0.06, 0.16, 0.08]} />
          </mesh>
          {/* Punta trivella rotante */}
          <mesh
            ref={drillBitRef}
            material={toolLevel === 3 ? materials.steelBit : materials.titaniumBit}
            position={[0, 0.02, -0.28]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <coneGeometry args={[0.068, 0.3, 6]} />
          </mesh>
          {toolLevel === 4 && (
            <mesh material={materials.laserEmissive} position={[0, 0.095, -0.02]}>
              <boxGeometry args={[0.08, 0.015, 0.18]} />
            </mesh>
          )}
        </group>
      )}

      {/* Tier 5: Estrattore Laser */}
      {toolLevel === 5 && (
        <group rotation={[0.08, 0, 0]}>
          <mesh material={materials.laserBody} position={[0, 0.02, 0.02]}>
            <boxGeometry args={[0.14, 0.13, 0.38]} />
          </mesh>
          <mesh material={materials.gripDark} position={[0, -0.1, 0.11]} rotation={[0.24, 0, 0]}>
            <boxGeometry args={[0.06, 0.15, 0.08]} />
          </mesh>
          {/* Nucleo emissivo */}
          <mesh material={materials.laserEmissive} position={[0, 0.05, -0.06]}>
            <cylinderGeometry args={[0.032, 0.032, 0.22, 10]} />
          </mesh>
          {/* Emettitore frontale */}
          <mesh
            material={materials.laserEmissive}
            position={[0, 0.02, -0.22]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.042, 0.052, 0.12, 10]} />
          </mesh>
          {/* Raggio laser attivo */}
          <mesh
            ref={laserBeamRef}
            material={materials.laserBeam}
            position={[0, 0.02, -2.6]}
            rotation={[Math.PI / 2, 0, 0]}
            visible={false}
          >
            <cylinderGeometry args={[0.016, 0.028, 4.6, 8]} />
          </mesh>
        </group>
      )}
    </group>
  );
}
