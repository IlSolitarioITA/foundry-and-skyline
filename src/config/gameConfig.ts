export const GAME_CONFIG = {
  /** Titolo provvisorio del progetto (modificabile qui in qualsiasi momento). */
  title: 'Foundry & Skyline',
  version: '0.1.0-alpha',
  tagline: 'Industrial City & Logistics Sandbox',

  world: {
    /** Estensione totale del terreno in metri/unità world (200x200). */
    size: 200,
    /** Dimensione di ogni cella della griglia logica in metri (2x2m). */
    cellSize: 2,
    /** Risoluzione della griglia logica (100x100 celle). */
    gridResolution: 100,
    /** Suddivisione della mesh del terreno (alta fedeltà per pendii e rive). */
    terrainSegments: 200,
    /** Quota Y del pelo libero dell'acqua del fiume. */
    waterLevel: -1.65,
  },

  atmosphere: {
    /** Posizione del sole nello spazio mondo (tardo mattino nitido, ombre leggibili). */
    sunPosition: [95, 78, 62] as readonly [number, number, number],
    /** Densità della foschia esponenziale lontana (molto tenue per profondità). */
    fogColor: '#bfd4e8',
    fogDensity: 0.0022,
  },
} as const;
