import { RESOURCE_ORDER, type UpgradeCost } from './resources';

export type GameMode = 'classic' | 'hard' | 'creative';

export interface GameModeConfig {
  id: GameMode;
  label: string;
  badge: string;
  description: string;
  costMultiplier: number;
  incomeMultiplier: number;
  pollutionMultiplier: number;
  powerDeficitPenalty: number;
}

export const GAME_MODE_DEFS: Record<GameMode, GameModeConfig> = {
  classic: {
    id: 'classic',
    label: 'Classico',
    badge: 'CLASSICO',
    description: 'Bilanciamento standard tra raccolta manuale, automazione industriale e crescita urbana.',
    costMultiplier: 1.0,
    incomeMultiplier: 1.0,
    pollutionMultiplier: 1.0,
    powerDeficitPenalty: 1.0,
  },
  hard: {
    id: 'hard',
    label: 'Difficile',
    badge: 'DIFFICILE',
    description: 'Costi +35%, tasse/vendite -20%, inquinamento e deficit energetico più severi.',
    costMultiplier: 1.35,
    incomeMultiplier: 0.8,
    pollutionMultiplier: 1.35,
    powerDeficitPenalty: 1.4,
  },
  creative: {
    id: 'creative',
    label: 'Creativa',
    badge: 'CREATIVA',
    description: 'Denaro infinito (∞), risorse gratuite, Attrezzo Tier 5 e tutte le tecnologie sbloccate.',
    costMultiplier: 0,
    incomeMultiplier: 1.0,
    pollutionMultiplier: 0.5,
    powerDeficitPenalty: 0.5,
  },
};

export function scaleCostForMode(cost: UpgradeCost, mode: GameMode): UpgradeCost {
  if (mode === 'creative') {
    return { money: 0, resources: {} };
  }
  const mult = GAME_MODE_DEFS[mode].costMultiplier;
  if (mult === 1) return cost;

  const scaledRes: UpgradeCost['resources'] = {};
  for (const res of RESOURCE_ORDER) {
    const req = cost.resources[res];
    if (req && req > 0) {
      scaledRes[res] = Math.ceil(req * mult);
    }
  }
  return {
    money: Math.ceil(cost.money * mult),
    resources: scaledRes,
  };
}

export type TechId =
  | 'advanced_automation'
  | 'fast_logistics'
  | 'high_yield_metallurgy'
  | 'clean_energy'
  | 'valley_expansion'
  | 'modern_urbanism'
  | 'efficient_metropolis';

export type TechBranch = 'industry' | 'energy' | 'city';

export interface TechDefinition {
  id: TechId;
  parentId: TechId | 'root';
  branch: TechBranch;
  /** Coordinate logiche nell'albero visuale (col: 1..3, row: 0..2). */
  col: 1 | 2 | 3;
  row: 0 | 1 | 2;
  name: string;
  shortEffect: string;
  description: string;
  accentColor: string;
  cost: UpgradeCost;
}

export const ALL_TECH_IDS: TechId[] = [
  'advanced_automation',
  'fast_logistics',
  'high_yield_metallurgy',
  'clean_energy',
  'valley_expansion',
  'modern_urbanism',
  'efficient_metropolis',
];

export const TECH_DEFS: Record<TechId, TechDefinition> = {
  // --- RAMO 1: INDUSTRIA & LOGISTICA ---
  advanced_automation: {
    id: 'advanced_automation',
    parentId: 'root',
    branch: 'industry',
    col: 1,
    row: 0,
    name: 'Automazione Avanzata',
    shortEffect: 'Trivelle & Segherie +25%',
    description: 'Aumenta del +25% la velocità operativa di Trivelle Automatiche e Segherie.',
    accentColor: '#f59e0b',
    cost: {
      money: 220,
      resources: { iron_ingot: 6, plank: 10 },
    },
  },
  fast_logistics: {
    id: 'fast_logistics',
    parentId: 'advanced_automation',
    branch: 'industry',
    col: 2,
    row: 0,
    name: 'Logistica Rapida',
    shortEffect: 'Nastri Trasportatori +35%',
    description: 'Rulli ad alta efficienza: aumenta del +35% la velocità dei Nastri Trasportatori.',
    accentColor: '#38bdf8',
    cost: {
      money: 300,
      resources: { iron_ingot: 8, copper_ingot: 6 },
    },
  },
  high_yield_metallurgy: {
    id: 'high_yield_metallurgy',
    parentId: 'fast_logistics',
    branch: 'industry',
    col: 3,
    row: 0,
    name: 'Metallurgia ad Alta Resa',
    shortEffect: 'Valore Lingotti & Quarzo +30%',
    description: 'Leghe raffinate e taglio cristalli: +30% valore di vendita per Lingotti e Quarzo.',
    accentColor: '#fb923c',
    cost: {
      money: 480,
      resources: { iron_ingot: 12, copper_ingot: 10, crystal: 5 },
    },
  },

  // --- RAMO 2: ENERGIA & RISORSE ---
  clean_energy: {
    id: 'clean_energy',
    parentId: 'root',
    branch: 'energy',
    col: 1,
    row: 1,
    name: 'Energia Pulita',
    shortEffect: 'Solare +50% · Fumi Fornaci -25%',
    description: 'Celle fotovoltaiche (+50% kW) e filtri fumi sulle Fornaci (-25% inquinamento).',
    accentColor: '#4ade80',
    cost: {
      money: 320,
      resources: { copper_ingot: 8, crystal: 3 },
    },
  },
  valley_expansion: {
    id: 'valley_expansion',
    parentId: 'clean_energy',
    branch: 'energy',
    col: 2,
    row: 1,
    name: 'Espansione Valle',
    shortEffect: 'Estrazione Vette +35% & Raggio',
    description: 'Estrazione ottimizzata (+35% velocità e raggio esteso) su Ferro, Rame e Quarzo.',
    accentColor: '#22d3ee',
    cost: {
      money: 540,
      resources: { iron_ingot: 12, copper_ingot: 10, crystal: 8 },
    },
  },

  // --- RAMO 3: CITTÀ ---
  modern_urbanism: {
    id: 'modern_urbanism',
    parentId: 'root',
    branch: 'city',
    col: 1,
    row: 2,
    name: 'Urbanistica Moderna',
    shortEffect: 'Abitanti +25% · Tasse +20%',
    description: 'Ottimizza la densità di Case e Palazzi (+25% abitanti) e le entrate fiscali (+20%).',
    accentColor: '#818cf8',
    cost: {
      money: 340,
      resources: { plank: 14, iron_ingot: 8, copper_ingot: 6 },
    },
  },
  efficient_metropolis: {
    id: 'efficient_metropolis',
    parentId: 'modern_urbanism',
    branch: 'city',
    col: 2,
    row: 2,
    name: 'Metropoli Efficiente',
    shortEffect: 'Consumi Città -20% · Felicità +10%',
    description: 'Reti urbane intelligenti: -20% consumo kW di Case/Palazzi/Mercati, +10% Felicità e +25% tasse.',
    accentColor: '#c084fc',
    cost: {
      money: 560,
      resources: { plank: 16, iron_ingot: 10, copper_ingot: 10, crystal: 6 },
    },
  },
};

export function isTechPrerequisiteMet(techId: TechId, unlockedTechs: TechId[]): boolean {
  const parent = TECH_DEFS[techId].parentId;
  if (parent === 'root') return true;
  return unlockedTechs.includes(parent);
}
