export type RawResourceType = 'wood' | 'stone' | 'coal' | 'iron' | 'copper' | 'crystal';
export type RefinedResourceType = 'plank' | 'iron_ingot' | 'copper_ingot';
export type ResourceType = RawResourceType | RefinedResourceType;

export const RAW_RESOURCE_ORDER: RawResourceType[] = [
  'wood',
  'stone',
  'coal',
  'iron',
  'copper',
  'crystal',
];

export const REFINED_RESOURCE_ORDER: RefinedResourceType[] = [
  'plank',
  'iron_ingot',
  'copper_ingot',
];

export const RESOURCE_ORDER: ResourceType[] = [
  ...RAW_RESOURCE_ORDER,
  ...REFINED_RESOURCE_ORDER,
];

export interface ResourceDefinition {
  id: ResourceType;
  name: string;
  nodeLabel: string;
  isRefined: boolean;
  requiredTier: 1 | 2 | 3;
  sellValue: number;
  baseYield: number;
  maxHp: number;
  uiColor: string;
  particleColor: string;
}

export const RESOURCE_DEFS: Record<ResourceType, ResourceDefinition> = {
  wood: {
    id: 'wood',
    name: 'Legno',
    nodeLabel: 'Albero di Conifera',
    isRefined: false,
    requiredTier: 1,
    sellValue: 4,
    baseYield: 5,
    maxHp: 60,
    uiColor: '#4ade80',
    particleColor: '#8b5a2b',
  },
  stone: {
    id: 'stone',
    name: 'Pietra',
    nodeLabel: 'Masso di Pietra',
    isRefined: false,
    requiredTier: 1,
    sellValue: 6,
    baseYield: 5,
    maxHp: 90,
    uiColor: '#cbd5e1',
    particleColor: '#b9c2cc',
  },
  coal: {
    id: 'coal',
    name: 'Carbone',
    nodeLabel: 'Giacimento di Carbone',
    isRefined: false,
    requiredTier: 1,
    sellValue: 10,
    baseYield: 4,
    maxHp: 100,
    uiColor: '#94a3b8',
    particleColor: '#252930',
  },
  iron: {
    id: 'iron',
    name: 'Ferro',
    nodeLabel: 'Giacimento di Ferro',
    isRefined: false,
    requiredTier: 2,
    sellValue: 18,
    baseYield: 5,
    maxHp: 120,
    uiColor: '#fdba74',
    particleColor: '#9c735a',
  },
  copper: {
    id: 'copper',
    name: 'Rame',
    nodeLabel: 'Giacimento di Rame',
    isRefined: false,
    requiredTier: 2,
    sellValue: 22,
    baseYield: 5,
    maxHp: 110,
    uiColor: '#fb923c',
    particleColor: '#df7b38',
  },
  crystal: {
    id: 'crystal',
    name: 'Quarzo',
    nodeLabel: 'Cluster di Quarzo',
    isRefined: false,
    requiredTier: 3,
    sellValue: 60,
    baseYield: 3,
    maxHp: 150,
    uiColor: '#38bdf8',
    particleColor: '#43d2ff',
  },
  plank: {
    id: 'plank',
    name: 'Assi di Legno',
    nodeLabel: 'Assi di Legno',
    isRefined: true,
    requiredTier: 1,
    sellValue: 10,
    baseYield: 1,
    maxHp: 1,
    uiColor: '#eab308',
    particleColor: '#c99352',
  },
  iron_ingot: {
    id: 'iron_ingot',
    name: 'Lingotto Ferro',
    nodeLabel: 'Lingotto di Ferro',
    isRefined: true,
    requiredTier: 2,
    sellValue: 45,
    baseYield: 1,
    maxHp: 1,
    uiColor: '#e2e8f0',
    particleColor: '#cbd5e1',
  },
  copper_ingot: {
    id: 'copper_ingot',
    name: 'Lingotto Rame',
    nodeLabel: 'Lingotto di Rame',
    isRefined: true,
    requiredTier: 2,
    sellValue: 55,
    baseYield: 1,
    maxHp: 1,
    uiColor: '#f97316',
    particleColor: '#ea7029',
  },
};

export interface UpgradeCost {
  money: number;
  resources: Partial<Record<ResourceType, number>>;
}

export interface ToolTierConfig {
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  damage: number;
  cooldownSec: number;
  range: number;
  harvestTier: 1 | 2 | 3;
  description: string;
  cost: UpgradeCost | null;
}

export const TOOL_TIERS: ToolTierConfig[] = [
  {
    level: 1,
    name: 'Piccone di Pietra',
    damage: 15,
    cooldownSec: 0.42,
    range: 6.0,
    harvestTier: 1,
    description: 'Scava Legno, Pietra e Carbone (Tier 1).',
    cost: null,
  },
  {
    level: 2,
    name: 'Piccone di Ferro',
    damage: 30,
    cooldownSec: 0.36,
    range: 6.2,
    harvestTier: 2,
    description: 'Sblocca giacimenti di Ferro e Rame (Tier 2).',
    cost: {
      money: 120,
      resources: { wood: 12, stone: 14, coal: 6 },
    },
  },
  {
    level: 3,
    name: "Trivella d'Acciaio",
    damage: 55,
    cooldownSec: 0.28,
    range: 6.6,
    harvestTier: 3,
    description: 'Sblocca Quarzo e Cristalli sulle vette (Tier 3).',
    cost: {
      money: 380,
      resources: { iron: 16, copper: 12, coal: 10 },
    },
  },
  {
    level: 4,
    name: 'Trivella al Titanio',
    damage: 95,
    cooldownSec: 0.21,
    range: 7.4,
    harvestTier: 3,
    description: 'Raggio esteso e velocità di scavo industriale.',
    cost: {
      money: 980,
      resources: { iron: 24, copper: 20, crystal: 6 },
    },
  },
  {
    level: 5,
    name: 'Estrattore Laser',
    damage: 160,
    cooldownSec: 0.14,
    range: 8.5,
    harvestTier: 3,
    description: 'Raggio laser continuo ad alta energia: scavo istantaneo.',
    cost: {
      money: 2400,
      resources: { iron: 36, copper: 30, crystal: 15 },
    },
  },
];

export interface BackpackLevelConfig {
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  capacity: number;
  cost: UpgradeCost | null;
}

export const BACKPACK_LEVELS: BackpackLevelConfig[] = [
  { level: 1, name: 'Zaino Base', capacity: 50, cost: null },
  {
    level: 2,
    name: 'Zaino da Minatore',
    capacity: 120,
    cost: { money: 85, resources: { wood: 10, stone: 8 } },
  },
  {
    level: 3,
    name: 'Modulo Cargo Rinforzato',
    capacity: 250,
    cost: { money: 260, resources: { iron: 12, copper: 10 } },
  },
  {
    level: 4,
    name: 'Container Portatile Mk.II',
    capacity: 500,
    cost: { money: 680, resources: { iron: 22, copper: 16, crystal: 4 } },
  },
  {
    level: 5,
    name: 'Stiva Quantistica Industriale',
    capacity: 1000,
    cost: { money: 1550, resources: { iron: 32, copper: 24, crystal: 10 } },
  },
];

export interface SpeedLevelConfig {
  level: 1 | 2 | 3 | 4 | 5;
  name: string;
  multiplier: number;
  cost: UpgradeCost | null;
}

export const SPEED_LEVELS: SpeedLevelConfig[] = [
  { level: 1, name: 'Stivali da Cantiere', multiplier: 1.0, cost: null },
  {
    level: 2,
    name: 'Stivali Ammortizzati',
    multiplier: 1.18,
    cost: { money: 100, resources: { wood: 10, coal: 6 } },
  },
  {
    level: 3,
    name: 'Esoscheletro Leggero',
    multiplier: 1.36,
    cost: { money: 320, resources: { iron: 14, copper: 10 } },
  },
  {
    level: 4,
    name: 'Servomotori Industriali',
    multiplier: 1.56,
    cost: { money: 780, resources: { iron: 20, copper: 18, crystal: 5 } },
  },
  {
    level: 5,
    name: 'Propulsori Cinetici',
    multiplier: 1.8,
    cost: { money: 1750, resources: { iron: 28, copper: 24, crystal: 10 } },
  },
];

export function createEmptyInventory(): Record<ResourceType, number> {
  return {
    wood: 0,
    stone: 0,
    coal: 0,
    iron: 0,
    copper: 0,
    crystal: 0,
    plank: 0,
    iron_ingot: 0,
    copper_ingot: 0,
  };
}

export function getTotalInventoryCount(inv: Record<ResourceType, number>): number {
  let total = 0;
  for (let i = 0; i < RESOURCE_ORDER.length; i++) {
    total += inv[RESOURCE_ORDER[i]];
  }
  return total;
}

export function getToolConfig(level: number): ToolTierConfig {
  return TOOL_TIERS[Math.max(0, Math.min(TOOL_TIERS.length - 1, level - 1))];
}

export function getBackpackConfig(level: number): BackpackLevelConfig {
  return BACKPACK_LEVELS[Math.max(0, Math.min(BACKPACK_LEVELS.length - 1, level - 1))];
}

export function getSpeedConfig(level: number): SpeedLevelConfig {
  return SPEED_LEVELS[Math.max(0, Math.min(SPEED_LEVELS.length - 1, level - 1))];
}
