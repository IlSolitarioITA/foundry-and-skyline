import { useEffect, useState } from 'react';
import { Activity, Layers, Trees, Triangle } from 'lucide-react';
import { runtimeStats, type RuntimeStats } from '../store/runtimeStats';
import { useSettingsStore } from '../store/useSettingsStore';

function formatTriangles(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
  return String(count);
}

/**
 * HUD discreto in alto a destra con FPS live, Draw Calls, Triangoli e Nodi Attivi.
 */
export function StatsOverlay() {
  const showStats = useSettingsStore((s) => s.showStats);
  const [snapshot, setSnapshot] = useState<RuntimeStats>(() => ({ ...runtimeStats }));

  useEffect(() => {
    if (!showStats) return;
    const id = window.setInterval(() => {
      setSnapshot({ ...runtimeStats });
    }, 250);
    return () => window.clearInterval(id);
  }, [showStats]);

  if (!showStats) return null;

  const fpsColor =
    snapshot.fps >= 55
      ? 'text-emerald-400'
      : snapshot.fps >= 35
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <aside
      aria-label="Telemetria grafica"
      className="pointer-events-none fixed top-14 right-4 z-20 flex items-center gap-3.5 rounded-lg border border-slate-700/70 bg-slate-950/75 px-3.5 py-2 text-xs font-mono text-slate-200 shadow-lg backdrop-blur-md"
    >
      <div className="flex items-center gap-1.5">
        <Activity className={`h-3.5 w-3.5 ${fpsColor}`} />
        <span className={`font-semibold tabular-nums ${fpsColor}`}>{snapshot.fps}</span>
        <span className="text-slate-400">FPS</span>
      </div>

      <div className="h-3.5 w-px bg-slate-700/80" />

      <div className="flex items-center gap-1.5" title="Draw Calls scena 3D">
        <Layers className="h-3.5 w-3.5 text-sky-400" />
        <span className="font-semibold tabular-nums text-slate-100">{snapshot.drawCalls}</span>
        <span className="text-slate-400">DC</span>
      </div>

      <div className="h-3.5 w-px bg-slate-700/80" />

      <div className="flex items-center gap-1.5" title="Triangoli scena 3D">
        <Triangle className="h-3.5 w-3.5 text-indigo-400" />
        <span className="font-semibold tabular-nums text-slate-100">
          {formatTriangles(snapshot.triangles)}
        </span>
        <span className="text-slate-400">TRI</span>
      </div>

      <div className="h-3.5 w-px bg-slate-700/80" />

      <div className="flex items-center gap-1.5" title="Nodi risorse attivi sulla mappa">
        <Trees className="h-3.5 w-3.5 text-emerald-400" />
        <span className="font-semibold tabular-nums text-slate-100">{snapshot.activeNodes}</span>
        <span className="text-slate-400">NODI</span>
      </div>
    </aside>
  );
}
