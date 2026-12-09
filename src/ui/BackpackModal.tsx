import { useState } from 'react';
import { Archive, Backpack, Coins, Trash2, Warehouse, X } from 'lucide-react';
import {
  RESOURCE_DEFS,
  RESOURCE_ORDER,
  getBackpackConfig,
  getTotalInventoryCount,
  type ResourceType,
} from '../config/resources';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';
import { ResourceIcon } from './ResourceIcon';

const TOTAL_SLOTS = 27; // Griglia 9x3 stile Minecraft

type GridTab = 'backpack' | 'storage';

/**
 * Inventario / Zaino a griglia quadrata stile Minecraft (9x3 = 27 slot)
 * con switch rapido Zaino / Magazzino Globale e pannello ispezione/azioni per lo slot selezionato.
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

  const [tab, setTab] = useState<GridTab>('backpack');
  const [selectedRes, setSelectedRes] = useState<ResourceType | null>(null);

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

  // Costruisce gli slot occupati per il tab attivo (fino a 27 slot 9x3)
  const activeSource = tab === 'backpack' ? inventory : storage;
  const occupiedItems: Array<{ res: ResourceType; qty: number }> = [];
  for (const res of RESOURCE_ORDER) {
    const qty = activeSource[res];
    if (qty > 0 || (tab === 'storage' && isCreative)) {
      occupiedItems.push({ res, qty });
    }
  }

  const slots: Array<{ res: ResourceType; qty: number } | null> = Array.from(
    { length: TOTAL_SLOTS },
    (_, i) => occupiedItems[i] ?? null
  );

  // Selezione corrente (auto-deseleziona se svuotato)
  const effectiveSelected =
    selectedRes && (activeSource[selectedRes] > 0 || (tab === 'storage' && isCreative))
      ? selectedRes
      : occupiedItems[0]?.res ?? null;

  const selectedDef = effectiveSelected ? RESOURCE_DEFS[effectiveSelected] : null;
  const selectedQty = effectiveSelected ? activeSource[effectiveSelected] : 0;
  const selectedUnitPrice = effectiveSelected ? getUnitSellPrice(effectiveSelected, sellMult) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="backpack-modal-title"
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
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
                Seleziona uno slot nella griglia 9×3 per depositare, vendere o scartare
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

        {/* Switch Tab Zaino / Magazzino + Barra Capienza */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-slate-950/50 px-6 py-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTab('backpack');
                setSelectedRes(null);
              }}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'backpack'
                  ? 'border-sky-400/80 bg-sky-500/20 text-sky-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Backpack className="h-3.5 w-3.5" />
              <span>Zaino ({isCreative ? '∞' : `${used}/${capacity}`})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTab('storage');
                setSelectedRes(null);
              }}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'storage'
                  ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Warehouse className="h-3.5 w-3.5" />
              <span>Magazzino Globale ({isCreative ? '∞' : totalStorageCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-32">
              <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400">
                <span>Riempimento</span>
                <span>{isCreative ? '∞' : `${fillPct}%`}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    fillPct >= 95 ? 'bg-rose-500' : fillPct >= 75 ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${isCreative ? 100 : fillPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300">
              <ResourceIcon type="money" size={15} />
              <span>{isCreative ? '∞' : `$${money}`}</span>
            </div>
          </div>
        </div>

        {/* Griglia 9x3 stile Minecraft */}
        <div className="p-6">
          <div className="grid grid-cols-9 gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 shadow-inner">
            {slots.map((slot, idx) => {
              const isSelected = slot !== null && slot.res === effectiveSelected;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!slot}
                  onClick={() => slot && setSelectedRes(slot.res)}
                  title={
                    slot
                      ? `${RESOURCE_DEFS[slot.res].name} · Quantità: ${tab === 'storage' && isCreative ? '∞' : slot.qty}`
                      : 'Slot vuoto'
                  }
                  className={`relative flex aspect-square items-center justify-center rounded-lg border-2 transition ${
                    slot
                      ? isSelected
                        ? 'border-sky-400 bg-sky-500/20 shadow-[0_0_12px_rgba(56,189,248,0.28)]'
                        : 'border-slate-700/90 bg-slate-800/85 hover:border-slate-500 hover:bg-slate-800'
                      : 'cursor-default border-slate-800/70 bg-slate-950/70'
                  }`}
                >
                  {slot && (
                    <>
                      <ResourceIcon type={slot.res} size={34} />
                      <span className="pointer-events-none absolute right-1 bottom-0.5 rounded bg-slate-950/85 px-1 font-mono text-[11px] font-bold leading-tight text-white shadow">
                        {tab === 'storage' && isCreative ? '∞' : slot.qty}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {/* Pannello Ispezione & Azioni Slot Selezionato */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
            {selectedDef && effectiveSelected ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-700 bg-slate-900">
                    <ResourceIcon type={effectiveSelected} size={32} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{selectedDef.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        {selectedDef.isRefined ? 'Raffinata' : 'Grezza'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-3 font-mono text-xs text-slate-400">
                      <span className="text-emerald-300">${selectedUnitPrice}/unità</span>
                      <span>
                        Zaino: <strong className="text-slate-200">{inventory[effectiveSelected]}</strong>
                      </span>
                      <span>
                        Magazzino:{' '}
                        <strong className="text-sky-300">
                          {isCreative ? '∞' : storage[effectiveSelected]}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                {tab === 'backpack' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={selectedQty === 0}
                      onClick={() => depositSingleResource(effectiveSelected)}
                      className="flex items-center gap-1.5 rounded-md border border-sky-500/45 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-40"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Deposita
                    </button>
                    <button
                      type="button"
                      disabled={selectedQty === 0}
                      onClick={() => sellSingleResource(effectiveSelected, sellMult)}
                      className="flex items-center gap-1.5 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      Vendi (+${selectedQty * selectedUnitPrice})
                    </button>
                    <button
                      type="button"
                      disabled={selectedQty === 0}
                      onClick={() => discardResource(effectiveSelected)}
                      className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Scarta
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">
                    Le risorse in Magazzino sono usate automaticamente per costruzioni, upgrade e ricerca.
                  </span>
                )}
              </>
            ) : (
              <div className="py-2 text-xs text-slate-400">
                {tab === 'backpack'
                  ? 'Lo zaino è vuoto. Scava giacimenti o abbatti alberi per raccogliere risorse.'
                  : 'Il Magazzino Globale è vuoto. Deposita dallo zaino o collega un nastro al Deposito Base.'}
              </div>
            )}
          </div>
        </div>

        {/* Footer Azioni Globali */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/60 px-6 py-3">
          <button
            type="button"
            disabled={used === 0}
            onClick={discardAllInventory}
            className="flex items-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Svuota Zaino
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={used === 0}
              onClick={depositAllToStorage}
              className="flex items-center gap-1.5 rounded-md border border-sky-500/45 bg-sky-500/15 px-3.5 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-35"
            >
              <Archive className="h-3.5 w-3.5" />
              Deposita Tutto
            </button>
            <button
              type="button"
              disabled={used === 0}
              onClick={() => sellAllInventory(sellMult)}
              className="flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-35"
            >
              <Coins className="h-3.5 w-3.5" />
              Vendi Tutto (+${expectedBackpackValue})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
