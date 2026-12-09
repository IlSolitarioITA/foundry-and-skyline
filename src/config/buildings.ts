import type { UpgradeCost } from './resources';

export type BuildingCategory = 'industry' | 'city';

export type IndustryBuildingType =
  | 'conveyor'
  | 'miner'
  | 'sawmill'
  | 'furnace'
  | 'coal_generator'
  | 'solar_panel';

export type CityBuildingType = 'road' | 'house_small' | 'apartment' | 'park' | 'market';

export type BuildingType = IndustryBuildingType | CityBuildingType;

/** Rotazione discreta in gradi (0 = +Z Sud, 90 = +X Est, 180 = -Z Nord, 270 = -X Ovest). */
export type GridRotation = 0 | 90 | 180 | 270;

export interface BuildingDefinition {
  id: BuildingType;
  category: BuildingCategory;
  name: string;
  shortName: string;
  hotkey: string;
  description: string;
  /** Dimensione in celle logiche 2x2m (1 = 2x2m, 2 = 4x4m, 3 = 6x6m, 4 = 8x8m). */
  footprint: 1 | 2 | 3 | 4;
  powerDrawKw: number;
  powerGenKw: number;
  workersRequired: number;
  residentsCapacity: number;
  baseTaxPer10s: number;
  pollutionAmount: number;
  pollutionRadius: number;
  hasDirection: boolean;
  requiresMineralNode?: boolean;
  accentColor: string;
  cost: UpgradeCost;
}

export const INDUSTRY_BUILDING_ORDER: IndustryBuildingType[] = [
  'conveyor',
  'miner',
  'sawmill',
  'furnace',
  'coal_generator',
  'solar_panel',
];

export const CITY_BUILDING_ORDER: CityBuildingType[] = [
  'road',
  'house_small',
  'apartment',
  'park',
  'market',
];

export const BUILDING_ORDER: BuildingType[] = [
  ...INDUSTRY_BUILDING_ORDER,
  ...CITY_BUILDING_ORDER,
];

export const BUILDING_DEFS: Record<BuildingType, BuildingDefinition> = {
  // --- INDUSTRIA ---
  conveyor: {
    id: 'conveyor',
    category: 'industry',
    name: 'Nastro Trasportatore',
    shortName: 'Nastro',
    hotkey: '1',
    description: 'Trasporta risorse verso la cella successiva. Trascina per pose continue.',
    footprint: 1,
    powerDrawKw: 0,
    powerGenKw: 0,
    workersRequired: 0,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: true,
    accentColor: '#38bdf8',
    cost: {
      money: 4,
      resources: { stone: 1 },
    },
  },
  miner: {
    id: 'miner',
    category: 'industry',
    name: 'Trivella Automatica',
    shortName: 'Trivella',
    hotkey: '2',
    description: 'Piazza su/vicino a un giacimento: estrae 1 minerale ogni 2.5s (-10 kW, 3 operai).',
    footprint: 1,
    powerDrawKw: 10,
    powerGenKw: 0,
    workersRequired: 3,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 6,
    pollutionRadius: 10,
    hasDirection: true,
    requiresMineralNode: true,
    accentColor: '#f59e0b',
    cost: {
      money: 55,
      resources: { wood: 6, stone: 8 },
    },
  },
  sawmill: {
    id: 'sawmill',
    category: 'industry',
    name: 'Segheria Automatica',
    shortName: 'Segheria',
    hotkey: '3',
    description: 'Vicino agli alberi estrae Legno o converte Legno → Assi ($10) (-8 kW, 2 operai).',
    footprint: 1,
    powerDrawKw: 8,
    powerGenKw: 0,
    workersRequired: 2,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 4,
    pollutionRadius: 8,
    hasDirection: true,
    accentColor: '#4ade80',
    cost: {
      money: 45,
      resources: { wood: 10, stone: 6 },
    },
  },
  furnace: {
    id: 'furnace',
    category: 'industry',
    name: 'Fornace Industriale',
    shortName: 'Fornace',
    hotkey: '4',
    description: 'Fonde Ferro/Rame in Lingotti ($45/$55) (-15 kW, 4 operai, inquinamento).',
    footprint: 1,
    powerDrawKw: 15,
    powerGenKw: 0,
    workersRequired: 4,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 22,
    pollutionRadius: 18,
    hasDirection: true,
    accentColor: '#fb7185',
    cost: {
      money: 75,
      resources: { stone: 12, coal: 4 },
    },
  },
  coal_generator: {
    id: 'coal_generator',
    category: 'industry',
    name: 'Generatore a Carbone',
    shortName: 'Gen. Carbone',
    hotkey: '5',
    description: 'Brucia Carbone generando +50 kW (2 operai, inquinamento locale).',
    footprint: 1,
    powerDrawKw: 0,
    powerGenKw: 50,
    workersRequired: 2,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 18,
    pollutionRadius: 16,
    hasDirection: false,
    accentColor: '#facc15',
    cost: {
      money: 65,
      resources: { stone: 10, coal: 4 },
    },
  },
  solar_panel: {
    id: 'solar_panel',
    category: 'industry',
    name: 'Pannello Solare',
    shortName: 'Solare',
    hotkey: '6',
    description: 'Genera +20 kW puliti senza carburante né inquinamento.',
    footprint: 1,
    powerDrawKw: 0,
    powerGenKw: 20,
    workersRequired: 0,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: false,
    accentColor: '#60a5fa',
    cost: {
      money: 130,
      resources: { copper: 6, crystal: 2, iron: 4 },
    },
  },

  // --- CITTÀ ---
  road: {
    id: 'road',
    category: 'city',
    name: 'Strada Asfaltata',
    shortName: 'Strada',
    hotkey: '1',
    description: 'Ruota con R o trascina per pose continue. Auto-connessione pulita con lampioni.',
    footprint: 1,
    powerDrawKw: 0,
    powerGenKw: 0,
    workersRequired: 0,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: true,
    accentColor: '#94a3b8',
    cost: {
      money: 5,
      resources: { stone: 1 },
    },
  },
  house_small: {
    id: 'house_small',
    category: 'city',
    name: 'Casa Residenziale',
    shortName: 'Casa',
    hotkey: '2',
    description: '3×3 celle (6×6m): +8 Abitanti, +$6/10s se collegata a una strada (-5 kW).',
    footprint: 3,
    powerDrawKw: 5,
    powerGenKw: 0,
    workersRequired: 0,
    residentsCapacity: 8,
    baseTaxPer10s: 6,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: true,
    accentColor: '#38bdf8',
    cost: {
      money: 45,
      resources: { plank: 6, stone: 6 },
    },
  },
  apartment: {
    id: 'apartment',
    category: 'city',
    name: 'Palazzo Residenziale',
    shortName: 'Palazzo',
    hotkey: '3',
    description: '4×4 celle (8×8m, 5 piani): +24 Abitanti, +$18/10s se collegato a una strada (-15 kW).',
    footprint: 4,
    powerDrawKw: 15,
    powerGenKw: 0,
    workersRequired: 0,
    residentsCapacity: 24,
    baseTaxPer10s: 18,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: true,
    accentColor: '#818cf8',
    cost: {
      money: 140,
      resources: { plank: 10, stone: 12, iron_ingot: 6 },
    },
  },
  park: {
    id: 'park',
    category: 'city',
    name: 'Parco Urbano',
    shortName: 'Parco',
    hotkey: '4',
    description: '2×2 celle: riduce inquinamento industriale locale e aumenta la Felicità.',
    footprint: 2,
    powerDrawKw: 0,
    powerGenKw: 0,
    workersRequired: 0,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: false,
    accentColor: '#22c55e',
    cost: {
      money: 55,
      resources: { wood: 8, stone: 4 },
    },
  },
  market: {
    id: 'market',
    category: 'city',
    name: 'Mercato / Emporio',
    shortName: 'Mercato',
    hotkey: '5',
    description: '2×2 celle: +35% tasse alle case vicine e +15% valore di vendita risorse (-6 kW).',
    footprint: 2,
    powerDrawKw: 6,
    powerGenKw: 0,
    workersRequired: 2,
    residentsCapacity: 0,
    baseTaxPer10s: 0,
    pollutionAmount: 0,
    pollutionRadius: 0,
    hasDirection: true,
    accentColor: '#f59e0b',
    cost: {
      money: 110,
      resources: { plank: 8, iron_ingot: 4, copper_ingot: 4 },
    },
  },
};

/** Converte la rotazione discreta in offset griglia (dgx, dgz) di uscita. */
export function rotationToDelta(rot: GridRotation): readonly [number, number] {
  switch (rot) {
    case 0:
      return [0, 1]; // Sud (+Z)
    case 90:
      return [1, 0]; // Est (+X)
    case 180:
      return [0, -1]; // Nord (-Z)
    case 270:
      return [-1, 0]; // Ovest (-X)
  }
}

/** Converte un delta griglia unitario nella GridRotation corrispondente. */
export function deltaToRotation(dgx: number, dgz: number): GridRotation {
  if (Math.abs(dgx) >= Math.abs(dgz)) {
    return dgx >= 0 ? 90 : 270;
  }
  return dgz >= 0 ? 0 : 180;
}
