import { useEffect } from 'react';
import {
  Archive,
  Backpack,
  Coins,
  Footprints,
  Pickaxe,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import {
  BACKPACK_LEVELS,
  RESOURCE_DEFS,
  RESOURCE_ORDER,
  SPEED_LEVELS,
  TOOL_TIERS,
  getBackpackConfig,
  getSpeedConfig,
  getToolConfig,
  getTotalInventoryCount,
  type ResourceType,
  type UpgradeCost,
} from '../config/resources';
import { scaleCostForMode } from '../config/techTree';
import { useBuildStore } from '../store/useBuildStore';
import { useGameStore } from '../store/useGameStore';
import { ResourceIcon } from './ResourceIcon';

export function UpgradeModal() {
  const open = useGameStore((s) => s.upgradeModalOpen);
  const setOpen = useGameStore((s) => s.setUpgradeModalOpen);
  const gameMode = useGameStore((s) => s.gameMode);
  const canAffordCost = useGameStore((s) => s.canAffordCost);
  const marketSellBonus = useBuildStore((s) => s.cityStats.marketSellBonus);
  const sellMultiplier = 1 + marketSellBonus;

  const money = useGameStore((s) => s.money);
  const inventory = useGameStore((s) => s.inventory);
  const storage = useGameStore((s) => s.storage);
  const toolLevel = useGameStore((s) => s.toolLevel);
  const backpackLevel = useGameStore((s) => s.backpackLevel);
  const speedLevel = useGameStore((s) => s.speedLevel);

  const depositAllToStorage = useGameStore((s) => s.depositAllToStorage);
  const sellAllInventory = useGameStore((s) => s.sellAllInventory);
  const sellAllResources = useGameStore((s) => s.sellAllResources);
  const buyToolUpgrade = useGameStore((s) => s.buyToolUpgrade);
  const buyBackpackUpgrade = useGameStore((s) => s.buyBackpackUpgrade);
  const buySpeedUpgrade = useGameStore((s) => s.buySpeedUpgrade);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  const currentTool = getToolConfig(toolLevel);
  const nextTool = toolLevel < TOOL_TIERS.length ? TOOL_TIERS[toolLevel] : null;

  const currentBackpack = getBackpackConfig(backpackLevel);
  const nextBackpack = backpackLevel < BACKPACK_LEVELS.length ? BACKPACK_LEVELS[backpackLevel] : null;

  const currentSpeed = getSpeedConfig(speedLevel);
  const nextSpeed = speedLevel < SPEED_LEVELS.length ? SPEED_LEVELS[speedLevel] : null;

  const backpackUsed = getTotalInventoryCount(inventory);
  const totalOwned = (res: ResourceType) => inventory[res] + storage[res];

  const canAfford = (cost: UpgradeCost | null): boolean => {
    if (!cost) return false;
    return canAffordCost(cost);
  };

  const scaledToolCost = nextTool?.cost ? scaleCostForMode(nextTool.cost, gameMode) : null;
  const scaledBackpackCost = nextBackpack?.cost ? scaleCostForMode(nextBackpack.cost, gameMode) : null;
  const scaledSpeedCost = nextSpeed?.cost ? scaleCostForMode(nextSpeed.cost, gameMode) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Wrench className="h-4 w-4" />
            </div>
            <div>
              <h2 id="upgrade-modal-title" className="text-sm font-semibold tracking-wide">
                Deposito Base &amp; Officina Upgrade
              </h2>
              <p className="text-xs text-slate-400">
                Usa soldi e risorse (Zaino + Magazzino) per sbloccare Tier e potenziamenti
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            aria-label="Chiudi officina"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Barra rapida Deposito / Vendita */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/45 px-6 py-3">
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 font-mono font-semibold text-emerald-400">
              <Coins className="h-3.5 w-3.5" />${money}
            </span>
            <span className="flex items-center gap-1.5 font-mono text-slate-300">
              <Backpack className="h-3.5 w-3.5 text-sky-400" />
              Zaino: {backpackUsed}/{currentBackpack.capacity}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={depositAllToStorage}
              className="flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
            >
              <Archive className="h-3.5 w-3.5" />
              Deposita Zaino
            </button>
            <button
              type="button"
              onClick={() => sellAllInventory(sellMultiplier)}
              className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Coins className="h-3.5 w-3.5" />
              Vendi Zaino{marketSellBonus > 0 ? ' (+15%)' : ''}
            </button>
            <button
              type="button"
              onClick={() => sellAllResources(sellMultiplier)}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700"
            >
              Vendi Tutto
            </button>
          </div>
        </div>

        {/* 3 Schede Upgrade */}
        <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-3">
          {/* 1. Attrezzo */}
          <UpgradeCard
            icon={<Pickaxe className="h-4 w-4 text-amber-400" />}
            category="Attrezzo"
            levelLabel={`Tier ${currentTool.level}/${TOOL_TIERS.length}`}
            currentName={currentTool.name}
            currentStats={`Danno ${currentTool.damage} · Raggio ${currentTool.range}m · Tier ${currentTool.harvestTier}`}
            nextName={nextTool?.name ?? null}
            nextStats={
              nextTool
                ? `Danno ${nextTool.damage} · Raggio ${nextTool.range}m · ${nextTool.description}`
                : null
            }
            cost={scaledToolCost}
            money={money}
            totalOwned={totalOwned}
            affordable={canAfford(nextTool?.cost ?? null)}
            onBuy={buyToolUpgrade}
          />

          {/* 2. Zaino */}
          <UpgradeCard
            icon={<Backpack className="h-4 w-4 text-sky-400" />}
            category="Zaino"
            levelLabel={`Lv.${currentBackpack.level}/${BACKPACK_LEVELS.length}`}
            currentName={currentBackpack.name}
            currentStats={`Capienza attuale: ${currentBackpack.capacity} unità`}
            nextName={nextBackpack?.name ?? null}
            nextStats={nextBackpack ? `Nuova capienza: ${nextBackpack.capacity} unità` : null}
            cost={scaledBackpackCost}
            money={money}
            totalOwned={totalOwned}
            affordable={canAfford(nextBackpack?.cost ?? null)}
            onBuy={buyBackpackUpgrade}
          />

          {/* 3. Velocità Movimento */}
          <UpgradeCard
            icon={<Footprints className="h-4 w-4 text-emerald-400" />}
            category="Mobilità"
            levelLabel={`Lv.${currentSpeed.level}/${SPEED_LEVELS.length}`}
            currentName={currentSpeed.name}
            currentStats={`Velocità: ${Math.round(currentSpeed.multiplier * 100)}%`}
            nextName={nextSpeed?.name ?? null}
            nextStats={
              nextSpeed ? `Nuova velocità: ${Math.round(nextSpeed.multiplier * 100)}%` : null
            }
            cost={scaledSpeedCost}
            money={money}
            totalOwned={totalOwned}
            affordable={canAfford(nextSpeed?.cost ?? null)}
            onBuy={buySpeedUpgrade}
          />
        </div>

        {/* Riepilogo Risorse in Zaino + Magazzino */}
        <div className="border-t border-slate-800 bg-slate-950/60 px-6 py-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <Warehouse className="h-3.5 w-3.5 text-slate-400" />
            Risorse Disponibili (Zaino + Magazzino Base)
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {RESOURCE_ORDER.map((res) => {
              const def = RESOURCE_DEFS[res];
              const invCount = inventory[res];
              const stCount = storage[res];
              return (
                <div
                  key={res}
                  className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-medium text-slate-200">
                      <ResourceIcon type={res} size={15} />
                      {def.name}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">${def.sellValue}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100">
                    {invCount + stCount}
                    {stCount > 0 && (
                      <span className="ml-1 text-[10px] font-normal text-slate-400">
                        ({stCount} hub)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface UpgradeCardProps {
  icon: React.ReactNode;
  category: string;
  levelLabel: string;
  currentName: string;
  currentStats: string;
  nextName: string | null;
  nextStats: string | null;
  cost: UpgradeCost | null;
  money: number;
  totalOwned: (res: ResourceType) => number;
  affordable: boolean;
  onBuy: () => void;
}

function UpgradeCard({
  icon,
  category,
  levelLabel,
  currentName,
  currentStats,
  nextName,
  nextStats,
  cost,
  money,
  totalOwned,
  affordable,
  onBuy,
}: UpgradeCardProps) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {icon}
            {category}
          </span>
          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-sky-300">
            {levelLabel}
          </span>
        </div>

        <div className="mt-2.5">
          <div className="text-sm font-semibold text-slate-100">{currentName}</div>
          <div className="mt-0.5 text-xs text-slate-400">{currentStats}</div>
        </div>

        {nextName && cost ? (
          <div className="mt-3.5 rounded-lg border border-slate-800/90 bg-slate-900/75 p-2.5">
            <div className="text-[11px] uppercase tracking-wide text-sky-400">
              Prossimo: {nextName}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-300">{nextStats}</div>

            <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-[11px]">
              <span
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
                  money >= cost.money
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                <ResourceIcon type="money" size={13} />${cost.money}
              </span>
              {RESOURCE_ORDER.map((res) => {
                const req = cost.resources[res] ?? 0;
                if (req <= 0) return null;
                const ok = totalOwned(res) >= req;
                return (
                  <span
                    key={res}
                    title={RESOURCE_DEFS[res].name}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${
                      ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    <ResourceIcon type={res} size={13} />
                    {req}
                  </span>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-center text-xs font-medium text-emerald-300">
            Livello Massimo Raggiunto
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!nextName || !affordable}
        onClick={onBuy}
        className={`mt-4 w-full rounded-lg px-3 py-2 text-xs font-semibold transition ${
          !nextName
            ? 'cursor-default bg-slate-800/70 text-slate-500'
            : affordable
              ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              : 'cursor-not-allowed bg-slate-800 text-slate-400'
        }`}
      >
        {!nextName ? 'Completato' : affordable ? 'Potenzia Ora' : 'Risorse Insufficienti'}
      </button>
    </div>
  );
}
