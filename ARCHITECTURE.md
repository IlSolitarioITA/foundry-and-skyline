# Foundry & Skyline — Architettura Tecnica

Target primario: **PC Desktop ad alta fedeltà grafica** (Vite + React + TypeScript + Three.js / R3F).

## Struttura Rigorosa delle Cartelle

- `src/config/` — Costanti globali di gioco, titolo, parametri del mondo, illuminazione e griglia (`gameConfig.ts`).
- `src/store/` — Stato applicativo e impostazioni grafiche persistite con Zustand (`useSettingsStore.ts`, ecc.).
- `src/engine/` — Logica deterministica pura, indipendente da React/DOM: heightmap del terreno, griglia logica, simulazione.
- `src/scene/` — Componenti 3D React Three Fiber: terreno, acqua, cielo/luce, camera, post-processing, telemetria WebGL.
- `src/assets/` — Generatori procedurali PBR (diffuse, normal, roughness cached) e loader per futuri asset `.glb`.
- `src/ui/` — Interfaccia Desktop React + Tailwind (HUD, modali impostazioni, overlay telemetria).

## 3 Regole Inviolabili

1. **Zero `useState` nei loop 3D (`useFrame`):**
   Non invocare mai `setState` dentro `useFrame` o callback ad alta frequenza. Leggere lo stato con `useStore.getState()` e mutare direttamente `ref`, matrici `InstancedMesh` o uniform shader.
2. **Rendering nitido PBR:**
   Usare sempre `ACESFilmicToneMapping` con spazio colore sRGB corretto. Ogni superficie deve usare `MeshStandardMaterial` o `MeshPhysicalMaterial` con mappe normal/roughness procedurali o asset `.glb`; vietati colori piatti privi di shading.
3. **Instancing obbligatorio:**
   Ogni elemento ripetuto (alberi, rocce, erba, strade, nastri trasportatori, risorse) deve essere renderizzato tramite `InstancedMesh` o geometry merging per contenere le draw calls.
