import type { UpgradeCost } from './resources';

export type BuildingType =
  | 'conveyor'
  | 'miner'
  | 'sawmill'
  | 'furnace'
  | 'coal_generator'
  | 'solar_panel';

/** Rotazione discreta in gradi (0 = +Z Sud, 90 = +X Est, 180 = -Z Nord, 270 = -X Ovest). */
export type GridRotation = 0 | 90 | 180 | 270;

export interface BuildingDefinition {
  id: BuildingType;
  name: string;
  shortName: string;
  hotkey: string;
  description: string;
  powerDrawKw: number;
  powerGenKw: number;
  hasDirection: boolean;
  requiresMineralNode?: boolean;
  accentColor: string;
  cost: UpgradeCost;
}

export const BUILDING_ORDER: BuildingType[] = [
  'conveyor',
  'miner',
  'sawmill',
  'furnace',
  'coal_generator',
  'solar_panel',
];

export const BUILDING_DEFS: Record<BuildingType, BuildingDefinition> = {
  conveyor: {
    id: 'conveyor',
    name: 'Nastro Trasportatore',
    shortName: 'Nastro',
    hotkey: '1',
    description: 'Trasporta risorse verso la cella successiva. Trascina per pose continue.',
    powerDrawKw: 0,
    powerGenKw: 0,
    hasDirection: true,
    accentColor: '#38bdf8',
    cost: {
      money: 4,
      resources: { stone: 1 },
    },
  },
  miner: {
    id: 'miner',
    name: 'Trivella Automatica',
    shortName: 'Trivella',
    hotkey: '2',
    description: 'Piazza su/vicino a un giacimento: estrae 1 minerale ogni 2.5s (-10 kW).',
    powerDrawKw: 10,
    powerGenKw: 0,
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
    name: 'Segheria Automatica',
    shortName: 'Segheria',
    hotkey: '3',
    description: 'Vicino agli alberi estrae Legno o converte Legno → Assi ($10) (-8 kW).',
    powerDrawKw: 8,
    powerGenKw: 0,
    hasDirection: true,
    accentColor: '#4ade80',
    cost: {
      money: 45,
      resources: { wood: 10, stone: 6 },
    },
  },
  furnace: {
    id: 'furnace',
    name: 'Fornace Industriale',
    shortName: 'Fornace',
    hotkey: '4',
    description: 'Fonde Ferro/Rame in Lingotti ($45/$55) con output sul lato frontale (-15 kW).',
    powerDrawKw: 15,
    powerGenKw: 0,
    hasDirection: true,
    accentColor: '#fb7185',
    cost: {
      money: 75,
      resources: { stone: 12, coal: 4 },
    },
  },
  coal_generator: {
    id: 'coal_generator',
    name: 'Generatore a Carbone',
    shortName: 'Gen. Carbone',
    hotkey: '5',
    description: 'Brucia Carbone (da nastro o magazzino) generando +50 kW puliti per la rete.',
    powerDrawKw: 0,
    powerGenKw: 50,
    hasDirection: false,
    accentColor: '#facc15',
    cost: {
      money: 65,
      resources: { stone: 10, coal: 4 },
    },
  },
  solar_panel: {
    id: 'solar_panel',
    name: 'Pannello Solare',
    shortName: 'Solare',
    hotkey: '6',
    description: 'Genera +20 kW continui senza carburante.',
    powerDrawKw: 0,
    powerGenKw: 20,
    hasDirection: false,
    accentColor: '#60a5fa',
    cost: {
      money: 130,
      resources: { copper: 6, crystal: 2, iron: 4 },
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
