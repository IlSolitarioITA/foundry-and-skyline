import { GAME_CONFIG } from '../config/gameConfig';
import { getDistanceToRiver, getTerrainHeight, getTerrainSlope } from './terrain';

export type ResourceNodeType = 'wood' | 'stone' | 'coal' | 'iron' | 'copper' | 'crystal';

export interface WorldNode {
  id: string;
  type: ResourceNodeType;
  hp: number;
  maxHp: number;
  position: [number, number, number];
  scale: number;
  rotationY: number;
  alive: boolean;
  instanceIndex: number;
}

export interface ResourceNodeMeta {
  label: string;
  resourceName: string;
  maxHp: number;
  badgeColor: string;
}

export const RESOURCE_NODE_META: Record<ResourceNodeType, ResourceNodeMeta> = {
  wood: {
    label: 'Albero di Conifera',
    resourceName: 'Legno',
    maxHp: 60,
    badgeColor: '#4ade80',
  },
  stone: {
    label: 'Masso di Pietra',
    resourceName: 'Pietra',
    maxHp: 90,
    badgeColor: '#cbd5e1',
  },
  coal: {
    label: 'Giacimento di Carbone',
    resourceName: 'Carbone',
    maxHp: 100,
    badgeColor: '#94a3b8',
  },
  iron: {
    label: 'Giacimento di Ferro',
    resourceName: 'Ferro',
    maxHp: 120,
    badgeColor: '#fdba74',
  },
  copper: {
    label: 'Giacimento di Rame',
    resourceName: 'Rame',
    maxHp: 110,
    badgeColor: '#fb923c',
  },
  crystal: {
    label: 'Cluster di Quarzo',
    resourceName: 'Quarzo',
    maxHp: 150,
    badgeColor: '#38bdf8',
  },
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Genera deterministicamente tutti i nodi raccoglibili della mappa 200x200m:
 * - Alberi nelle foreste perimetrali (lasciando libera la vallata centrale)
 * - Giacimenti di Pietra, Carbone, Ferro, Rame su colline, pendii e pareti rocciose
 * - Cluster di Quarzo rari sulle vette rocciose
 */
export function generateWorldNodes(): WorldNode[] {
  const rand = mulberry32(84217);
  const half = GAME_CONFIG.world.size * 0.5 - 6;
  const waterLevel = GAME_CONFIG.world.waterLevel;
  const nodes: WorldNode[] = [];

  const placedCoords: Array<[number, number, number]> = [];
  const isTooClose = (x: number, z: number, minDist: number): boolean => {
    const minSq = minDist * minDist;
    for (let i = 0; i < placedCoords.length; i++) {
      const dx = placedCoords[i][0] - x;
      const dz = placedCoords[i][1] - z;
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  };

  const pushNode = (
    type: ResourceNodeType,
    instanceIndex: number,
    x: number,
    y: number,
    z: number,
    scale: number,
    minClearance: number
  ) => {
    const meta = RESOURCE_NODE_META[type];
    nodes.push({
      id: `${type}-${instanceIndex}`,
      type,
      hp: meta.maxHp,
      maxHp: meta.maxHp,
      position: [x, y, z],
      scale,
      rotationY: rand() * Math.PI * 2,
      alive: true,
      instanceIndex,
    });
    placedCoords.push([x, z, minClearance]);
  };

  // 1. Quarzo / Cristalli rari sulle vette rocciose (18 cluster)
  let count = 0;
  let attempts = 0;
  while (count < 18 && attempts < 2400) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const y = getTerrainHeight(x, z);
    const slope = getTerrainSlope(x, z);
    if (y < 9.5 || slope > 0.42) continue;
    if (isTooClose(x, z, 7.0)) continue;

    pushNode('crystal', count, x, y - 0.12, z, 0.85 + rand() * 0.65, 3.0);
    count++;
  }

  // 2. Ferro su pendii e pareti rocciose medio-alte (38 giacimenti)
  count = 0;
  attempts = 0;
  while (count < 38 && attempts < 3600) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const valleyDist = Math.hypot((x + 12) / 48, z / 52);
    if (valleyDist < 0.85) continue;

    const y = getTerrainHeight(x, z);
    const slope = getTerrainSlope(x, z);
    if (y < 3.2 || slope < 0.08 || slope > 0.42) continue;
    if (getDistanceToRiver(x, z) < 16) continue;
    if (isTooClose(x, z, 5.2)) continue;

    pushNode('iron', count, x, y - 0.2, z, 0.95 + rand() * 0.75, 2.8);
    count++;
  }

  // 3. Rame su colline soleggiate e rilievi pedemontani (34 giacimenti)
  count = 0;
  attempts = 0;
  while (count < 34 && attempts < 3600) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const valleyDist = Math.hypot((x + 12) / 46, z / 50);
    if (valleyDist < 0.82) continue;

    const y = getTerrainHeight(x, z);
    const slope = getTerrainSlope(x, z);
    if (y < 2.2 || y > 16.5 || slope < 0.05 || slope > 0.36) continue;
    if (getDistanceToRiver(x, z) < 15) continue;
    if (isTooClose(x, z, 5.0)) continue;

    pushNode('copper', count, x, y - 0.2, z, 0.9 + rand() * 0.7, 2.6);
    count++;
  }

  // 4. Carbone su affioramenti collinari e bordi cava (42 giacimenti)
  count = 0;
  attempts = 0;
  while (count < 42 && attempts < 3600) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const valleyDist = Math.hypot((x + 12) / 45, z / 49);
    if (valleyDist < 0.8) continue;

    const y = getTerrainHeight(x, z);
    const slope = getTerrainSlope(x, z);
    if (y < 1.6 || y > 15.0 || slope > 0.35) continue;
    if (getDistanceToRiver(x, z) < 15) continue;
    if (isTooClose(x, z, 4.6)) continue;

    pushNode('coal', count, x, y - 0.22, z, 0.9 + rand() * 0.75, 2.5);
    count++;
  }

  // 5. Pietra: massi chiari sfaccettati su pendii, rive e margini valle (92 nodi)
  count = 0;
  attempts = 0;
  while (count < 92 && attempts < 5000) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const valleyDist = Math.hypot((x + 12) / 44, z / 48);
    const nearRiver = getDistanceToRiver(x, z) < 19;
    if (valleyDist < 0.78 && !nearRiver) continue;

    const y = getTerrainHeight(x, z);
    if (y < waterLevel + 0.25) continue;
    if (isTooClose(x, z, 3.6)) continue;

    pushNode('stone', count, x, y - 0.24, z, 0.75 + rand() * 1.15, 2.2);
    count++;
  }

  // 6. Alberi (Legno): foreste perimetrali rigogliose (520 nodi)
  count = 0;
  attempts = 0;
  while (count < 520 && attempts < 10000) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;

    // Mantieni sgombra la vallata pianeggiante centrale per città e fabbriche
    const valleyDist = Math.hypot((x + 12) / 46, z / 50);
    if (valleyDist < 0.88) continue;

    const y = getTerrainHeight(x, z);
    if (y < waterLevel + 1.4 || y > 16.5) continue;

    const slope = getTerrainSlope(x, z);
    if (slope > 0.24) continue;
    if (getDistanceToRiver(x, z) < 14) continue;
    if (isTooClose(x, z, 2.9)) continue;

    pushNode('wood', count, x, y - 0.14, z, 0.8 + rand() * 0.75, 2.0);
    count++;
  }

  return nodes;
}
