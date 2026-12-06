interface ResetConfirmDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ResetConfirmDialog({
  open,
  onCancel,
  onConfirm,
}: ResetConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-lg">
        <h2
          id="reset-dialog-title"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Reset all three accounts?
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          This clears all active 7-day weekly cycles, 5-hour cooldown timers, and checked
          limits across all three dashboards. Account names will be kept.
        </p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
          >
            Reset All Accounts
          </button>
        </div>
      </div>
    </div>
  );
}
