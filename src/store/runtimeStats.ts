/**
 * Telemetria WebGL aggiornata direttamente dal loop 3D senza causare
 * re-render React (Regola 1 di ARCHITECTURE.md).
 */
export interface RuntimeStats {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  activeNodes: number;
  geometries: number;
  textures: number;
}

export const runtimeStats: RuntimeStats = {
  fps: 60,
  frameTimeMs: 16.6,
  drawCalls: 0,
  triangles: 0,
  activeNodes: 0,
  geometries: 0,
  textures: 0,
};
