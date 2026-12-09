import { useEffect, useState } from 'react';
import { Lock, Pickaxe } from 'lucide-react';
import { getToolConfig } from '../config/resources';
import { RESOURCE_NODE_META, type WorldNode } from '../engine/worldNodes';
import { subscribeHoveredNode } from '../store/targetingState';
import { useGameStore } from '../store/useGameStore';

/**
 * Tooltip discreto HUD per il nodo risorsa mirato (in 1ª persona entro raggio o hover in Strategica).
 */
export function NodeTargetTooltip() {
  const cameraMode = useGameStore((s) => s.cameraMode);
  const toolLevel = useGameStore((s) => s.toolLevel);
  const [node, setNode] = useState<WorldNode | null>(null);

  useEffect(() => {
    return subscribeHoveredNode(setNode);
  }, []);

  if (!node || !node.alive) return null;

  const meta = RESOURCE_NODE_META[node.type];
  const tool = getToolConfig(toolLevel);
  const lockedByTier = tool.harvestTier < meta.requiredTier;
  const hpPercent = Math.max(0, Math.min(100, Math.round((node.hp / node.maxHp) * 100)));

  const positionClass =
    cameraMode === 'first_person'
      ? 'top-[54%] left-1/2 -translate-x-1/2'
      : 'top-14 left-1/2 -translate-x-1/2';

  return (
    <div
      className={`pointer-events-none fixed ${positionClass} z-30 flex min-w-[230px] flex-col gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/85 px-3.5 py-2 text-xs text-slate-100 shadow-xl backdrop-blur-md`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full shadow-sm"
            style={{ backgroundColor: meta.badgeColor }}
          />
          <span className="font-semibold tracking-wide text-slate-100">{meta.label}</span>
        </div>
        <span className="flex items-center gap-1 font-mono text-[11px] text-slate-300">
          <Pickaxe className="h-3 w-3 text-slate-400" />
          HP {node.hp}/{node.maxHp}
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full transition-all duration-100"
          style={{ width: `${hpPercent}%`, backgroundColor: meta.badgeColor }}
        />
      </div>

      {lockedByTier && (
        <div className="flex items-center gap-1 text-[11px] font-medium text-amber-300">
          <Lock className="h-3 w-3" />
          Richiede Attrezzo Tier {meta.requiredTier} ({meta.requiredTier === 2 ? 'Ferro' : 'Acciaio'})
        </div>
      )}
    </div>
  );
}
