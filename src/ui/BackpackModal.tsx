import { Archive, Backpack, Coins, Trash2, Warehouse, X } from 'lucide-react';
import {
  RESOURCE_DEFS,
  RESOURCE_ORDER,
  getBackpackConfig,
  getTotalInventoryCount,
} from '../config/resources';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';

/**
 * Modale Zaino / Inventario completo (tasto I o Tab, oppure click sull'indicatore Zaino nell'HUD).
 * Mostra capienza zaino, magazzino globale separato, valore unitario e azioni per singola risorsa o totali.
 */
export function BackpackModal() {
  const open = useGameStore((s) => s.backpackModalOpen);
  const setOpen = useGameStore((s) => s.setBackpackModalOpen);
  const gameMode = useGameStore((s) => s.gameMode);
  const money = useGameStore((s) => s.money);
  const inventory = useGameStore((s) => s.inventory);
  const storage = useGameStore((s) => s.storage);
  const backpackLevel = useGameStore((s) => s.backpackLevel);

  const depositAllToStorage = useGameStore((s) => s.depositAllToStorage);
  const sellAllInventory = useGameStore((s) => s.sellAllInventory);
  const discardAllInventory = useGameStore((s) => s.discardAllInventory);
  const depositSingleResource = useGameStore((s) => s.depositSingleResource);
  const sellSingleResource = useGameStore((s) => s.sellSingleResource);
  const discardResource = useGameStore((s) => s.discardResource);
  const getUnitSellPrice = useGameStore((s) => s.getUnitSellPrice);

  const marketSellBonus = useBuildStore((s) => s.cityStats.marketSellBonus);
  const sellMult = 1 + marketSellBonus;

  if (!open) return null;

  const isCreative = gameMode === 'creative';
  const capacity = getBackpackConfig(backpackLevel).capacity;
  const used = getTotalInventoryCount(inventory);
  const fillPct = Math.min(100, Math.round((used / capacity) * 100));
  const totalStorageCount = getTotalInventoryCount(storage);

  let expectedBackpackValue = 0;
  for (const res of RESOURCE_ORDER) {
    expectedBackpackValue += inventory[res] * getUnitSellPrice(res, sellMult);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="backpack-modal-title"
    >
      <div
        className="w-full max-w-4xl overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <Backpack className="h-4 w-4" />
            </div>
            <div>
              <h2 id="backpack-modal-title" className="text-sm font-semibold tracking-wide">
                Zaino &amp; Magazzino Globale
              </h2>
              <p className="text-xs text-slate-400">
                Gestisci risorse grezze e raffinate, deposita al Deposito Base o vendi sul campo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="Chiudi zaino"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Barre di stato Zaino + Magazzino + Azioni globali */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 bg-slate-950/45 px-6 py-3.5">
          <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Capienza Zaino:{' '}
                <strong className="font-mono text-slate-100">
                  {isCreative ? '∞' : `${used} / ${capacity}`}
                </strong>
              </span>
              <span className="flex items-center gap-3 font-mono text-xs">
                <span className="flex items-center gap-1 text-sky-300">
                  <Warehouse className="h-3.5 w-3.5" />
                  Magazzino: {totalStorageCount}
                </span>
                <span className="flex items-center gap-1 text-emerald-400">
                  <Coins className="h-3.5 w-3.5" />
                  {isCreative ? '$∞' : `$${money}`}
                </span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  fillPct >= 95
                    ? 'bg-rose-500'
                    : fillPct >= 75
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                }`}
                style={{ width: `${isCreative ? 100 : fillPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={used === 0}
              onClick={depositAllToStorage}
              className="flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-40"
            >
              <Archive className="h-3.5 w-3.5" />
              Deposita Tutto
            </button>
            <button
              type="button"
              disabled={used === 0}
              onClick={() => sellAllInventory(sellMult)}
              className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Coins className="h-3.5 w-3.5" />
              Vendi Tutto (+${expectedBackpackValue})
            </button>
            <button
              type="button"
              disabled={used === 0}
              onClick={discardAllInventory}
              className="flex items-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Svuota
            </button>
          </div>
        </div>

        {/* Griglia Risorse (Grezze + Raffinate) */}
        <div className="grid max-h-[60vh] grid-cols-1 gap-3 overflow-y-auto p-6 sm:grid-cols-2 lg:grid-cols-3">
          {RESOURCE_ORDER.map((res) => {
            const def = RESOURCE_DEFS[res];
            const invQty = inventory[res];
            const stQty = storage[res];
            const unitPrice = getUnitSellPrice(res, sellMult);
            const rowValue = invQty * unitPrice;

            return (
              <div
                key={res}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-3 w-3 shrink-0 ${def.isRefined ? 'rotate-45 rounded-[2px]' : 'rounded-full'}`}
                        style={{ backgroundColor: def.uiColor }}
                      />
                      <span className="text-sm font-semibold text-slate-100">{def.name}</span>
                    </div>
                    <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      ${unitPrice}/u
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-800/80 bg-slate-900/70 p-2 font-mono text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">Zaino</div>
                      <div className="text-sm font-bold text-slate-100">{invQty}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Magazzino</div>
                      <div className="text-sm font-bold text-sky-300">
                        {isCreative ? '∞' : stQty}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={invQty === 0}
                    onClick={() => depositSingleResource(res)}
                    className="rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-200 transition hover:bg-sky-500/20 disabled:opacity-35"
                    title="Trasferisci nel Magazzino Base"
                  >
                    Deposita
                  </button>
                  <button
                    type="button"
                    disabled={invQty === 0}
                    onClick={() => sellSingleResource(res, sellMult)}
                    className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-35"
                    title={`Vendi per +$${rowValue}`}
                  >
                    +${rowValue}
                  </button>
                  <button
                    type="button"
                    disabled={invQty === 0}
                    onClick={() => discardResource(res)}
                    className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-35"
                    title="Scarta dallo zaino"
                  >
                    Scarta
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
