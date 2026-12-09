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
  | 'clean_energy'
  | 'modern_urbanism'
  | 'high_yield_metallurgy'
  | 'valley_expansion';

export interface TechDefinition {
  id: TechId;
  name: string;
  shortEffect: string;
  description: string;
  accentColor: string;
  cost: UpgradeCost;
}

export const ALL_TECH_IDS: TechId[] = [
  'advanced_automation',
  'fast_logistics',
  'clean_energy',
  'modern_urbanism',
  'high_yield_metallurgy',
  'valley_expansion',
];

export const TECH_DEFS: Record<TechId, TechDefinition> = {
  advanced_automation: {
    id: 'advanced_automation',
    name: 'Automazione Avanzata',
    shortEffect: 'Trivelle & Segherie +25%',
    description: 'Aumenta del +25% la velocità operativa di tutte le Trivelle Automatiche e Segherie.',
    accentColor: '#f59e0b',
    cost: {
      money: 240,
      resources: { iron_ingot: 6, plank: 10 },
    },
  },
  fast_logistics: {
    id: 'fast_logistics',
    name: 'Logistica Rapida',
    shortEffect: 'Nastri Trasportatori +35%',
    description: 'Rulli ad alta efficienza: aumenta del +35% la velocità di scorrimento dei Nastri.',
    accentColor: '#38bdf8',
    cost: {
      money: 280,
      resources: { iron_ingot: 8, copper_ingot: 6 },
    },
  },
  clean_energy: {
    id: 'clean_energy',
    name: 'Energia Pulita',
    shortEffect: 'Solare +50% · Fumi Fornaci -25%',
    description: 'Celle fotovoltaiche ad alto rendimento (+50% kW) e filtri fumi sulle Fornaci (-25% inquinamento).',
    accentColor: '#4ade80',
    cost: {
      money: 380,
      resources: { copper_ingot: 10, crystal: 4 },
    },
  },
  modern_urbanism: {
    id: 'modern_urbanism',
    name: 'Urbanistica Moderna',
    shortEffect: 'Abitanti +25% · Tasse +20%',
    description: 'Ottimizza la densità di Case e Palazzi (+25% abitanti) e incrementa le entrate fiscali (+20%).',
    accentColor: '#818cf8',
    cost: {
      money: 360,
      resources: { plank: 14, iron_ingot: 8, copper_ingot: 6 },
    },
  },
  high_yield_metallurgy: {
    id: 'high_yield_metallurgy',
    name: 'Metallurgia ad Alta Resa',
    shortEffect: 'Valore Lingotti & Quarzo +30%',
    description: 'Leghe raffinate e taglio cristalli di precisione: +30% valore di vendita per Lingotti e Quarzo.',
    accentColor: '#fb923c',
    cost: {
      money: 450,
      resources: { iron_ingot: 12, copper_ingot: 10, crystal: 5 },
    },
  },
  valley_expansion: {
    id: 'valley_expansion',
    name: 'Espansione Valle',
    shortEffect: 'Estrazione Vette +35% & Raggio Trivelle',
    description: 'Sblocca l’estrazione ottimizzata (+35% velocità e raggio esteso) sui giacimenti rari di Ferro, Rame e Quarzo.',
    accentColor: '#22d3ee',
    cost: {
      money: 620,
      resources: { iron_ingot: 14, copper_ingot: 12, crystal: 10 },
    },
  },
};
