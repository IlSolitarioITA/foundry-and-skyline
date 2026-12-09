import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';
import { getTerrainHeight, getTerrainSlope } from '../engine/terrain';
import { getProceduralPBR } from '../assets/proceduralTextures';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const BEDROCK_BOTTOM_Y = -18;

/**
 * Costruisce i 4 fianchi verticali rocciosi (Bedrock Skirt) lungo il perimetro 200x200m
 * fino a y = -18 così la mappa appare come un blocco diorama solido e pulito.
 */
function buildBedrockSkirtGeometry(size: number, segs: number): THREE.BufferGeometry {
  const half = size * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  const pushSide = (getEdgePoint: (t: number) => [number, number], flipWinding: boolean) => {
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const [x, z] = getEdgePoint(t);
      const topY = getTerrainHeight(x, z);

      // Vertice superiore (bordo terreno) e inferiore (base diorama)
      positions.push(x, topY, z);
      uvs.push(t * 14, (topY - BEDROCK_BOTTOM_Y) * 0.08);

      positions.push(x, BEDROCK_BOTTOM_Y, z);
      uvs.push(t * 14, 0);
    }

    for (let i = 0; i < segs; i++) {
      const a = vertexOffset + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (flipWinding) {
        indices.push(a, c, b, c, d, b);
      } else {
        indices.push(a, b, c, c, b, d);
      }
    }

    vertexOffset += (segs + 1) * 2;
  };

  // Nord (z = -half, normale -Z)
  pushSide((t) => [-half + t * size, -half], true);
  // Sud (z = +half, normale +Z)
  pushSide((t) => [-half + t * size, half], false);
  // Ovest (x = -half, normale -X)
  pushSide((t) => [-half, -half + t * size], false);
  // Est (x = +half, normale +X)
  pushSide((t) => [half, -half + t * size], true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Terreno continuo PBR 200x200 unità con blending multi-strato
 * (Sabbia vicino all'acqua, Erba in pianura, Terra nelle transizioni, Roccia sui pendii ripidi)
 * mediante `onBeforeCompile` su `MeshStandardMaterial`.
 */
export function Terrain() {
  const geometry = useMemo(() => {
    const size = GAME_CONFIG.world.size;
    const segs = GAME_CONFIG.world.terrainSegments;
    const waterLevel = GAME_CONFIG.world.waterLevel;

    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const splatWeights = new Float32Array(count * 4); // x: grass, y: sand, z: rock, w: dirt

    for (let i = 0; i < count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const slope = getTerrainSlope(x, z);

      // Peso sabbia: fondale e rive del fiume
      const sandW = 1 - smoothstep(waterLevel + 0.55, waterLevel + 2.35, y);

      // Peso roccia: pendii ripidi e cime rocciose
      const slopeRock = smoothstep(0.11, 0.34, slope);
      const altitudeRock = smoothstep(10.5, 19.5, y) * 0.72;
      const rockW = Math.min(1, Math.max(slopeRock, altitudeRock));

      // Peso terra: lieve transizione organica sui pendii moderati e attorno alla sabbia
      const dirtW =
        smoothstep(0.06, 0.16, slope) * (1 - smoothstep(0.18, 0.32, slope)) * 0.6 +
        smoothstep(waterLevel + 1.6, waterLevel + 2.5, y) *
          (1 - smoothstep(waterLevel + 2.5, waterLevel + 3.6, y)) *
          0.35;

      // Erba domina la vallata centrale e le colline morbide
      const grassW = Math.max(0.001, 1 - Math.min(1, sandW + rockW * 0.9 + dirtW * 0.6));

      const sum = grassW + sandW + rockW + dirtW;
      const base = i * 4;
      splatWeights[base] = grassW / sum;
      splatWeights[base + 1] = sandW / sum;
      splatWeights[base + 2] = rockW / sum;
      splatWeights[base + 3] = dirtW / sum;
    }

    pos.needsUpdate = true;
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splatWeights, 4));
    geo.computeVertexNormals();
    geo.computeTangents();
    return geo;
  }, []);

  const material = useMemo(() => {
    const grass = getProceduralPBR('grass');
    const sand = getProceduralPBR('sand');
    const rock = getProceduralPBR('rock');
    const dirt = getProceduralPBR('dirt');

    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: grass.map,
      normalMap: grass.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: grass.roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.32,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassMap = { value: grass.map };
      shader.uniforms.uSandMap = { value: sand.map };
      shader.uniforms.uRockMap = { value: rock.map };
      shader.uniforms.uDirtMap = { value: dirt.map };

      shader.uniforms.uGrassNormal = { value: grass.normalMap };
      shader.uniforms.uSandNormal = { value: sand.normalMap };
      shader.uniforms.uRockNormal = { value: rock.normalMap };
      shader.uniforms.uDirtNormal = { value: dirt.normalMap };

      shader.uniforms.uGrassRough = { value: grass.roughnessMap };
      shader.uniforms.uSandRough = { value: sand.roughnessMap };
      shader.uniforms.uRockRough = { value: rock.roughnessMap };
      shader.uniforms.uDirtRough = { value: dirt.roughnessMap };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aSplat;
          varying vec4 vSplat;
          varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSplat = aSplat;
          vec4 terrainWp = modelMatrix * vec4(transformed, 1.0);
          vTerrainWorldPos = terrainWp.xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec4 vSplat;
          varying vec3 vTerrainWorldPos;
          uniform sampler2D uGrassMap;
          uniform sampler2D uSandMap;
          uniform sampler2D uRockMap;
          uniform sampler2D uDirtMap;
          uniform sampler2D uGrassNormal;
          uniform sampler2D uSandNormal;
          uniform sampler2D uRockNormal;
          uniform sampler2D uDirtNormal;
          uniform sampler2D uGrassRough;
          uniform sampler2D uSandRough;
          uniform sampler2D uRockRough;
          uniform sampler2D uDirtRough;

          float hashMacro(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }

          float macroNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hashMacro(i), hashMacro(i + vec2(1.0, 0.0)), u.x),
              mix(hashMacro(i + vec2(0.0, 1.0)), hashMacro(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }`
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec2 wUv = vTerrainWorldPos.xz * 0.14;
            vec2 detailUv = vTerrainWorldPos.xz * 0.56;
            vec2 rockUv = vTerrainWorldPos.xz * 0.095;

            vec4 cGrass = mix(texture2D(uGrassMap, wUv), texture2D(uGrassMap, detailUv), 0.34);
            vec4 cSand  = mix(texture2D(uSandMap, wUv * 1.15), texture2D(uSandMap, detailUv * 0.85), 0.25);
            vec4 cRock  = texture2D(uRockMap, rockUv);
            vec4 cDirt  = mix(texture2D(uDirtMap, wUv * 1.05), texture2D(uDirtMap, detailUv * 0.9), 0.25);

            vec4 w = vSplat;
            vec3 blendedColor = cGrass.rgb * w.x + cSand.rgb * w.y + cRock.rgb * w.z + cDirt.rgb * w.w;

            // Variazione cromatica macro per spezzare il tiling a lunga distanza
            float macro = macroNoise(vTerrainWorldPos.xz * 0.025);
            float microBreak = macroNoise(vTerrainWorldPos.xz * 0.09);
            float tint = 0.89 + macro * 0.16 + (microBreak - 0.5) * 0.06;
            diffuseColor.rgb *= blendedColor * tint;
          #endif`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            vec2 rUv = vTerrainWorldPos.xz * 0.12;
            float rGrass = texture2D(uGrassRough, rUv).g;
            float rSand  = texture2D(uSandRough, rUv * 1.15).g;
            float rRock  = texture2D(uRockRough, vTerrainWorldPos.xz * 0.085).g;
            float rDirt  = texture2D(uDirtRough, rUv * 1.05).g;
            float blendedRough = rGrass * vSplat.x + rSand * vSplat.y + rRock * vSplat.z + rDirt * vSplat.w;
            roughnessFactor *= blendedRough;
          #endif`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#ifdef USE_NORMALMAP_TANGENTSPACE
            vec2 nUv = vTerrainWorldPos.xz * 0.12;
            vec3 nGrass = texture2D(uGrassNormal, nUv).xyz * 2.0 - 1.0;
            vec3 nSand  = texture2D(uSandNormal, nUv * 1.15).xyz * 2.0 - 1.0;
            vec3 nRock  = texture2D(uRockNormal, vTerrainWorldPos.xz * 0.085).xyz * 2.0 - 1.0;
            vec3 nDirt  = texture2D(uDirtNormal, nUv * 1.05).xyz * 2.0 - 1.0;
            vec3 mapN = normalize(nGrass * vSplat.x + nSand * vSplat.y + nRock * vSplat.z + nDirt * vSplat.w);
            mapN.xy *= normalScale;
            normal = normalize(tbn * mapN);
          #endif`
        );
    };

    mat.customProgramCacheKey = () => 'foundry-skyline-terrain-pbr-v1';
    return mat;
  }, []);

  const skirtGeometry = useMemo(
    () => buildBedrockSkirtGeometry(GAME_CONFIG.world.size, GAME_CONFIG.world.terrainSegments),
    []
  );

  const skirtMaterial = useMemo(() => {
    const rock = getProceduralPBR('rock');
    return new THREE.MeshStandardMaterial({
      color: '#4e545d',
      map: rock.map,
      normalMap: rock.normalMap,
      roughnessMap: rock.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
    });
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      skirtGeometry.dispose();
      skirtMaterial.dispose();
    };
  }, [geometry, material, skirtGeometry, skirtMaterial]);

  return (
    <group name="terrain-diorama">
      <mesh name="terrain-surface" geometry={geometry} material={material} receiveShadow castShadow />
      <mesh geometry={skirtGeometry} material={skirtMaterial} receiveShadow />
    </group>
  );
}
