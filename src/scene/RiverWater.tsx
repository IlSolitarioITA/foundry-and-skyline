import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';
import { getTerrainHeight } from '../engine/terrain';
import { getWaterNormalMap } from '../assets/proceduralTextures';

/**
 * Superficie del fiume PBR traslucida con riflessi ambientali,
 * onde animate via doppio normal-scroll e variazione cromatica per profondità.
 */
export function RiverWater() {
  const timeUniformRef = useRef<{ value: number }>({ value: 0 });

  const geometry = useMemo(() => {
    const width = 76;
    const length = GAME_CONFIG.world.size;
    const centerX = 45;
    const waterY = GAME_CONFIG.world.waterLevel;

    const geo = new THREE.PlaneGeometry(width, length, 64, 160);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const depths = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = lx + centerX;
      const bedY = getTerrainHeight(wx, lz);
      depths[i] = Math.max(0, waterY - bedY);
    }

    geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
    geo.computeVertexNormals();
    geo.computeTangents();
    return geo;
  }, []);

  const material = useMemo(() => {
    const waterNormal = getWaterNormalMap();

    const mat = new THREE.MeshPhysicalMaterial({
      color: '#1b6d85',
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      reflectivity: 0.9,
      envMapIntensity: 1.4,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniformRef.current;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aDepth;
          varying float vDepth;
          varying vec3 vWaterWorldPos;
          uniform float uTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vDepth = aDepth;
          vec4 waterWp = modelMatrix * vec4(transformed, 1.0);
          float wave = sin(waterWp.z * 0.18 + uTime * 1.15) * 0.035
                     + cos(waterWp.x * 0.25 - uTime * 0.85) * 0.025;
          transformed.y += wave * smoothstep(0.0, 0.6, aDepth);
          vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vDepth;
          varying vec3 vWaterWorldPos;
          uniform float uTime;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 shallowCol = vec3(0.24, 0.56, 0.58);
          vec3 deepCol    = vec3(0.05, 0.21, 0.34);
          float depthT = smoothstep(0.15, 2.75, vDepth);
          vec3 waterCol = mix(shallowCol, deepCol, depthT);

          // Leggerissima schiuma naturale lungo il bagnasciuga
          float shoreFoam = (1.0 - smoothstep(0.02, 0.28, vDepth)) * smoothstep(0.0, 0.04, vDepth);
          waterCol = mix(waterCol, vec3(0.76, 0.86, 0.89), shoreFoam * 0.32);

          diffuseColor.rgb = waterCol;
          diffuseColor.a = mix(0.45, 0.90, smoothstep(0.02, 1.65, vDepth));`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#ifdef USE_NORMALMAP_TANGENTSPACE
            vec2 uvA = vWaterWorldPos.xz * 0.045 + vec2(uTime * 0.014, uTime * 0.042);
            vec2 uvB = vWaterWorldPos.xz * 0.072 + vec2(-uTime * 0.022, uTime * 0.031);
            vec3 nA = texture2D(normalMap, uvA).xyz * 2.0 - 1.0;
            vec3 nB = texture2D(normalMap, uvB).xyz * 2.0 - 1.0;
            vec3 mapN = normalize(vec3(nA.xy + nB.xy, nA.z * nB.z));
            mapN.xy *= normalScale;
            normal = normalize(tbn * mapN);
          #endif`
        );
    };

    mat.customProgramCacheKey = () => 'foundry-skyline-water-pbr-v1';
    return mat;
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    timeUniformRef.current.value += Math.min(delta, 0.05);
  });

  return (
    <mesh
      position={[45, GAME_CONFIG.world.waterLevel, 0]}
      geometry={geometry}
      material={material}
      receiveShadow
    />
  );
}
