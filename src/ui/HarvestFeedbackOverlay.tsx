import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import {
  subscribeAlertToast,
  subscribeFloatingPopup,
  type AlertToastEvent,
  type FloatingPopupEvent,
} from '../store/harvestFeedback';

/**
 * Popup fluttuanti di raccolta (+4 Ferro, +$60) e avvisi puliti (Zaino pieno, Tier insufficiente).
 */
export function HarvestFeedbackOverlay() {
  const [popups, setPopups] = useState<FloatingPopupEvent[]>([]);
  const [toast, setToast] = useState<AlertToastEvent | null>(null);

  useEffect(() => {
    const unsubPopup = subscribeFloatingPopup((ev) => {
      setPopups((prev) => [...prev.slice(-4), ev]);
      window.setTimeout(() => {
        setPopups((prev) => prev.filter((item) => item.id !== ev.id));
      }, 1700);
    });

    let toastTimeout: number | undefined;
    const unsubAlert = subscribeAlertToast((ev) => {
      setToast(ev);
      if (toastTimeout) window.clearTimeout(toastTimeout);
      toastTimeout = window.setTimeout(() => {
        setToast((cur) => (cur?.id === ev.id ? null : cur));
      }, 3200);
    });

    return () => {
      unsubPopup();
      unsubAlert();
      if (toastTimeout) window.clearTimeout(toastTimeout);
    };
  }, []);

  return (
    <>
      {/* Popup fluttuanti risorse raccolte */}
      <div className="pointer-events-none fixed top-[42%] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1">
        {popups.map((p) => (
          <div
            key={p.id}
            className="animate-bounce rounded-full border border-slate-700/70 bg-slate-950/80 px-3 py-1 text-xs font-semibold shadow-lg backdrop-blur-md"
            style={{ color: p.color }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* Avviso pulito in basso al centro */}
      {toast && (
        <div
          role="status"
          className={`pointer-events-none fixed bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium shadow-xl backdrop-blur-md ${
            toast.tone === 'warning'
              ? 'border-amber-500/60 bg-amber-950/85 text-amber-200'
              : toast.tone === 'success'
                ? 'border-emerald-500/60 bg-emerald-950/85 text-emerald-200'
                : 'border-sky-500/60 bg-slate-900/90 text-sky-200'
          }`}
        >
          {toast.tone === 'warning' && <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />}
          {toast.tone === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
          {toast.tone === 'info' && <Info className="h-4 w-4 shrink-0 text-sky-400" />}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
