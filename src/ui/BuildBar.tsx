import {
  ArrowRight,
  Cog,
  Flame,
  Hammer,
  RotateCw,
  Sun,
  Trash2,
  Trees,
  Zap,
} from 'lucide-react';
import {
  BUILDING_DEFS,
  BUILDING_ORDER,
  type BuildingType,
} from '../config/buildings';
import { RESOURCE_DEFS, RESOURCE_ORDER } from '../config/resources';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';

function BuildingIcon({ type }: { type: BuildingType }) {
  switch (type) {
    case 'conveyor':
      return <ArrowRight className="h-4 w-4 text-sky-400" />;
    case 'miner':
      return <Cog className="h-4 w-4 text-amber-400" />;
    case 'sawmill':
      return <Trees className="h-4 w-4 text-emerald-400" />;
    case 'furnace':
      return <Flame className="h-4 w-4 text-rose-400" />;
    case 'coal_generator':
      return <Zap className="h-4 w-4 text-yellow-400" />;
    case 'solar_panel':
      return <Sun className="h-4 w-4 text-blue-400" />;
  }
}

/**
 * Barra Costruzione compatta in basso nell'HUD (B per aprire/chiudere, 1-6 per selezionare,
 * R per ruotare di 90°, X per Demolire con rimborso 100%, ESC/Dx per annullare).
 */
export function BuildBar() {
  const buildBarOpen = useBuildStore((s) => s.buildBarOpen);
  const selectedBuilding = useBuildStore((s) => s.selectedBuilding);
  const demolishMode = useBuildStore((s) => s.demolishMode);
  const rotation = useBuildStore((s) => s.rotation);

  const toggleBuildBar = useBuildStore((s) => s.toggleBuildBar);
  const selectBuilding = useBuildStore((s) => s.selectBuilding);
  const toggleDemolishMode = useBuildStore((s) => s.toggleDemolishMode);
  const rotateClockwise = useBuildStore((s) => s.rotateClockwise);
  const cancelBuildMode = useBuildStore((s) => s.cancelBuildMode);

  const money = useGameStore((s) => s.money);
  const inventory = useGameStore((s) => s.inventory);
  const storage = useGameStore((s) => s.storage);

  const canAfford = (type: BuildingType): boolean => {
    const cost = BUILDING_DEFS[type].cost;
    if (money < cost.money) return false;
    for (const res of RESOURCE_ORDER) {
      const req = cost.resources[res] ?? 0;
      if (req > 0 && inventory[res] + storage[res] < req) return false;
    }
    return true;
  };

  if (!buildBarOpen) {
    return (
      <div className="pointer-events-auto fixed bottom-3 left-1/2 z-30 -translate-x-1/2">
        <button
          type="button"
          onClick={toggleBuildBar}
          className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/85 px-4 py-2 text-xs font-semibold text-slate-100 shadow-xl backdrop-blur-md transition hover:border-sky-500/70 hover:bg-slate-900"
        >
          <Hammer className="h-3.5 w-3.5 text-sky-400" />
          <span>Costruisci</span>
          <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            B
          </kbd>
        </button>
      </div>
    );
  }

  const activeDef = selectedBuilding ? BUILDING_DEFS[selectedBuilding] : null;

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
      {/* Ribbon contestuale edificio selezionato / modalità demolisci */}
      {(activeDef || demolishMode) && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-slate-700/80 bg-slate-950/90 px-3.5 py-1.5 text-xs text-slate-200 shadow-xl backdrop-blur-md">
          {demolishMode ? (
            <>
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              <span className="font-semibold text-rose-300">Modalità Demolisci</span>
              <span className="text-slate-400">· Click su un edificio per rimborso 100%</span>
            </>
          ) : (
            activeDef && (
              <>
                <span className="font-semibold text-sky-300">{activeDef.name}</span>
                <span className="hidden text-slate-400 sm:inline">· {activeDef.description}</span>
                <span className="font-mono text-[11px] text-slate-300">
                  (${activeDef.cost.money}
                  {RESOURCE_ORDER.map((res) => {
                    const req = activeDef.cost.resources[res] ?? 0;
                    return req > 0 ? `, ${req} ${RESOURCE_DEFS[res].name}` : '';
                  }).join('')}
                  )
                </span>
              </>
            )
          )}
          <button
            type="button"
            onClick={cancelBuildMode}
            className="ml-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-slate-700"
          >
            ESC
          </button>
        </div>
      )}

      {/* Dock Costruzione */}
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/85 p-1.5 shadow-2xl backdrop-blur-md">
        {BUILDING_ORDER.map((type) => {
          const def = BUILDING_DEFS[type];
          const active = selectedBuilding === type;
          const affordable = canAfford(type);

          return (
            <button
              key={type}
              type="button"
              onClick={() => selectBuilding(active ? null : type)}
              title={`${def.name}: ${def.description}`}
              className={`group relative flex min-w-[78px] flex-col items-center gap-1 rounded-lg border px-2.5 py-1.5 text-center transition ${
                active
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100 shadow-inner'
                  : affordable
                    ? 'border-slate-800 bg-slate-900/80 text-slate-200 hover:border-slate-600 hover:bg-slate-800/90'
                    : 'border-slate-800/70 bg-slate-900/40 text-slate-500 hover:border-slate-700'
              }`}
            >
              <span className="absolute top-1 left-1.5 font-mono text-[9px] text-slate-500">
                {def.hotkey}
              </span>
              <BuildingIcon type={type} />
              <span className="text-[11px] font-medium leading-tight">{def.shortName}</span>
              <span className="font-mono text-[9px] text-slate-400">
                {def.powerGenKw > 0
                  ? `+${def.powerGenKw}kW`
                  : def.powerDrawKw > 0
                    ? `-${def.powerDrawKw}kW`
                    : `$${def.cost.money}`}
              </span>
            </button>
          );
        })}

        <div className="mx-1 h-9 w-px bg-slate-700/70" />

        {/* Ruota 90° */}
        <button
          type="button"
          onClick={rotateClockwise}
          disabled={!selectedBuilding}
          title="Ruota edificio di 90° (tasto R)"
          className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-40"
        >
          <RotateCw className="h-3.5 w-3.5 text-sky-400" />
          <span className="font-mono text-[10px]">{rotation}°</span>
          <span className="font-mono text-[9px] text-slate-400">[R]</span>
        </button>

        {/* Demolisci */}
        <button
          type="button"
          onClick={toggleDemolishMode}
          title="Modalità Demolisci con rimborso 100% (tasto X)"
          className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-2.5 py-1.5 transition ${
            demolishMode
              ? 'border-rose-500 bg-rose-500/20 text-rose-200'
              : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-rose-500/50 hover:text-rose-200'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span className="text-[10px] font-medium">Demolisci</span>
          <span className="font-mono text-[9px] text-slate-400">[X]</span>
        </button>
      </div>
    </div>
  );
}
