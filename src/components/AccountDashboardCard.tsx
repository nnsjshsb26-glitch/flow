import { FormEvent, useState } from 'react';
import { Check, Pencil, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  AccountQuota,
  AvailabilityStatus,
  FIVE_HOUR_MS,
  MAX_CUSTOM_LIMIT,
  ManualAccountSettings,
  SEVEN_DAY_MS,
  formatCountdown,
  formatQuotaLabel,
  formatResetDateTime,
  getAccountAvailability,
  getQuotaPercent,
} from '../utils/quotaEngine';

interface AccountDashboardCardProps {
  account: AccountQuota;
  now: number;
  isRecommended: boolean;
  isSoonestUnlock: boolean;
  onToggleFiveHourLimit: (reached: boolean) => void;
  onToggleWeeklyLimit: (reached: boolean) => void;
  onSetFiveHourRemaining: (value: number) => void;
  onSetWeeklyRemaining: (value: number) => void;
  onRecordUsage: () => void;
  onStartWeeklyCycle: () => void;
  onApplyManualSettings: (settings: ManualAccountSettings) => void;
  onRename: (name: string) => void;
  onReset: () => void;
}

function getProgressBarColor(remaining: number, limited: boolean): string {
  if (limited || remaining === 0) return 'bg-red-600';
  if (remaining <= 35) return 'bg-amber-600';
  return 'bg-emerald-600';
}

function getStatusMeta(
  status: AvailabilityStatus,
  isRecommended: boolean,
  isSoonestUnlock: boolean,
): { label: string; detail: string; className: string } {
  switch (status) {
    case 'available-active':
      return {
        label: 'Available',
        detail: isRecommended ? 'Recommended next' : '7-day cycle active',
        className: 'text-emerald-700',
      };
    case 'available-unused':
      return {
        label: 'Available',
        detail: isRecommended ? 'Recommended next' : 'Cycle not started',
        className: 'text-emerald-700',
      };
    case 'five-hour-limited':
      return {
        label: '5-Hour Cooldown',
        detail: isSoonestUnlock ? 'Unlocks soonest' : 'Unavailable',
        className: 'text-amber-700',
      };
    case 'weekly-limited':
      return {
        label: 'Weekly Limit Hit',
        detail: isSoonestUnlock ? 'Unlocks soonest' : 'Unavailable',
        className: 'text-red-700',
      };
  }
}

export function AccountDashboardCard({
  account,
  now,
  isRecommended,
  isSoonestUnlock,
  onToggleFiveHourLimit,
  onToggleWeeklyLimit,
  onSetFiveHourRemaining,
  onSetWeeklyRemaining,
  onRecordUsage,
  onStartWeeklyCycle,
  onApplyManualSettings,
  onRename,
  onReset,
}: AccountDashboardCardProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(account.name);
  const [showManualSetter, setShowManualSetter] = useState(false);
  const [fiveHourLimitInput, setFiveHourLimitInput] = useState('');
  const [fiveHourRemainingInput, setFiveHourRemainingInput] = useState('');
  const [fiveHourHoursInput, setFiveHourHoursInput] = useState('');
  const [fiveHourMinutesInput, setFiveHourMinutesInput] = useState('');
  const [weeklyLimitInput, setWeeklyLimitInput] = useState('');
  const [weeklyRemainingInput, setWeeklyRemainingInput] = useState('');
  const [weeklyDaysInput, setWeeklyDaysInput] = useState('');
  const [weeklyHoursInput, setWeeklyHoursInput] = useState('');
  const [weeklyMinutesInput, setWeeklyMinutesInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const availability = getAccountAvailability(account, now);
  const isAvailable =
    availability === 'available-active' || availability === 'available-unused';
  const statusMeta = getStatusMeta(availability, isRecommended, isSoonestUnlock);

  const fiveHourPercent = getQuotaPercent(account.fiveHourRemaining, account.fiveHourLimit);
  const weeklyPercent = getQuotaPercent(account.weeklyRemaining, account.weeklyLimit);

  const fiveHourRemainingMs =
    account.fiveHourResetAt !== null ? Math.max(0, account.fiveHourResetAt - now) : null;
  const weeklyRemainingMs =
    account.weeklyResetAt !== null ? Math.max(0, account.weeklyResetAt - now) : null;

  const openRename = () => {
    setDraftName(account.name);
    setIsRenaming(true);
  };

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    if (draftName.trim()) {
      onRename(draftName.trim());
    }
    setIsRenaming(false);
  };

  const toggleManualSetter = () => {
    if (!showManualSetter) {
      setFiveHourLimitInput(String(account.fiveHourLimit));
      setFiveHourRemainingInput(String(account.fiveHourRemaining));
      setWeeklyLimitInput(String(account.weeklyLimit));
      setWeeklyRemainingInput(String(account.weeklyRemaining));

      if (fiveHourRemainingMs !== null && fiveHourRemainingMs > 0) {
        const totalMin = Math.ceil(fiveHourRemainingMs / 60_000);
        setFiveHourHoursInput(String(Math.floor(totalMin / 60)));
        setFiveHourMinutesInput(String(totalMin % 60));
      } else {
        setFiveHourHoursInput('0');
        setFiveHourMinutesInput('0');
      }

      if (weeklyRemainingMs !== null && weeklyRemainingMs > 0) {
        const totalMin = Math.ceil(weeklyRemainingMs / 60_000);
        const days = Math.floor(totalMin / (24 * 60));
        const remMin = totalMin % (24 * 60);
        setWeeklyDaysInput(String(days));
        setWeeklyHoursInput(String(Math.floor(remMin / 60)));
        setWeeklyMinutesInput(String(remMin % 60));
      } else {
        setWeeklyDaysInput('0');
        setWeeklyHoursInput('0');
        setWeeklyMinutesInput('0');
      }

      setManualError(null);
    }
    setShowManualSetter((prev) => !prev);
  };

  const submitManualSetter = (e: FormEvent) => {
    e.preventDefault();
    if (
      fiveHourLimitInput.trim() === '' ||
      fiveHourRemainingInput.trim() === '' ||
      weeklyLimitInput.trim() === '' ||
      weeklyRemainingInput.trim() === ''
    ) {
      setManualError('Enter values for both limits and remaining quotas.');
      return;
    }

    const fhLimit = Number(fiveHourLimitInput);
    const fhRem = Number(fiveHourRemainingInput);
    const wkLimit = Number(weeklyLimitInput);
    const wkRem = Number(weeklyRemainingInput);
    const fhHours = Number(fiveHourHoursInput || 0);
    const fhMins = Number(fiveHourMinutesInput || 0);
    const wkDays = Number(weeklyDaysInput || 0);
    const wkHours = Number(weeklyHoursInput || 0);
    const wkMins = Number(weeklyMinutesInput || 0);

    if (
      !Number.isFinite(fhLimit) ||
      !Number.isFinite(fhRem) ||
      !Number.isFinite(wkLimit) ||
      !Number.isFinite(wkRem) ||
      !Number.isFinite(fhHours) ||
      !Number.isFinite(fhMins) ||
      !Number.isFinite(wkDays) ||
      !Number.isFinite(wkHours) ||
      !Number.isFinite(wkMins)
    ) {
      setManualError('All manual fields must be valid numbers.');
      return;
    }

    if (fhLimit < 1 || fhLimit > MAX_CUSTOM_LIMIT || wkLimit < 1 || wkLimit > MAX_CUSTOM_LIMIT) {
      setManualError(`Limits must be between 1 and ${MAX_CUSTOM_LIMIT.toLocaleString()}.`);
      return;
    }
    if (fhRem < 0 || fhRem > fhLimit) {
      setManualError(`5-hour remaining must be between 0 and ${Math.round(fhLimit)}.`);
      return;
    }
    if (wkRem < 0 || wkRem > wkLimit) {
      setManualError(`Weekly remaining must be between 0 and ${Math.round(wkLimit)}.`);
      return;
    }
    if (fhHours < 0 || fhMins < 0 || wkDays < 0 || wkHours < 0 || wkMins < 0) {
      setManualError('Time left values cannot be negative.');
      return;
    }

    const fhMs = (fhHours * 60 + fhMins) * 60_000;
    const wkMs = ((wkDays * 24 + wkHours) * 60 + wkMins) * 60_000;

    if (fhMs > FIVE_HOUR_MS) {
      setManualError('5-hour time left cannot exceed 5h 0m.');
      return;
    }
    if (wkMs > SEVEN_DAY_MS) {
      setManualError('Weekly time left cannot exceed 7d 0h 0m.');
      return;
    }

    onApplyManualSettings({
      fiveHourLimit: fhLimit,
      fiveHourRemaining: fhRem,
      fiveHourRemainingMs: fhMs > 0 ? fhMs : null,
      weeklyLimit: wkLimit,
      weeklyRemaining: wkRem,
      weeklyRemainingMs: wkMs > 0 ? wkMs : null,
    });
    setManualError(null);
    setShowManualSetter(false);
  };

  return (
    <section
      aria-labelledby={`${account.id}-heading`}
      data-testid={`account-card-${account.id}`}
      data-availability={availability}
      className={`bg-white rounded-xl border p-6 flex flex-col justify-between transition-colors ${
        isRecommended
          ? 'border-slate-900 shadow-xs'
          : 'border-slate-200'
      }`}
    >
      <div>
        {/* Account header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {isRenaming ? (
              <form onSubmit={submitRename} className="flex items-center gap-1.5">
                <label htmlFor={`${account.id}-rename`} className="sr-only">
                  Rename {account.name}
                </label>
                <input
                  id={`${account.id}-rename`}
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={32}
                  autoFocus
                  className="w-full px-2.5 py-1 text-base font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                />
                <button
                  type="submit"
                  aria-label={`Save name for ${account.name}`}
                  className="p-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsRenaming(false)}
                  aria-label={`Cancel renaming ${account.name}`}
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h2
                  id={`${account.id}-heading`}
                  className="text-lg font-bold tracking-tight text-slate-900 truncate"
                >
                  {account.name}
                </h2>
                <button
                  type="button"
                  onClick={openRename}
                  aria-label={`Rename ${account.name}`}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <p className="mt-1 text-xs font-medium flex items-center gap-1.5 min-h-[18px] whitespace-nowrap overflow-hidden">
              <span className={`${statusMeta.className} shrink-0`}>{statusMeta.label}</span>
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 truncate">{statusMeta.detail}</span>
            </p>
          </div>
        </div>

        {/* 5-Hour Quota Section */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">5-Hour Quota</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
              {formatQuotaLabel(account.fiveHourRemaining, account.fiveHourLimit)}
            </span>
          </div>

          <div className="mt-2.5 relative flex items-center">
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${getProgressBarColor(
                  fiveHourPercent,
                  account.fiveHourLimitReached,
                )}`}
                style={{ width: `${fiveHourPercent}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={account.fiveHourLimit}
              step={account.fiveHourLimit === 100 ? 5 : 1}
              value={account.fiveHourRemaining}
              onChange={(e) => onSetFiveHourRemaining(Number(e.target.value))}
              aria-label={`5-hour remaining quota for ${account.name}`}
              className="quota-slider absolute inset-0 w-full h-6 -my-2"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-500">5-hour reset</span>
            <span className="font-mono tabular-nums text-slate-700">
              {fiveHourRemainingMs !== null && account.fiveHourResetAt !== null
                ? formatCountdown(fiveHourRemainingMs)
                : 'Starts on first use'}
            </span>
          </div>
          <p className="mt-0.5 min-h-[16px] text-[11px] text-slate-400 text-right truncate">
            {account.fiveHourResetAt !== null
              ? `Resets ${formatResetDateTime(account.fiveHourResetAt)}`
              : 'Idle · 5h window starts on use'}
          </p>

          <label
            htmlFor={`${account.id}-five-hour-limit`}
            className="mt-2 min-h-[44px] flex items-center justify-between gap-3 py-2 px-3 -mx-3 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer select-none"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                id={`${account.id}-five-hour-limit`}
                type="checkbox"
                checked={account.fiveHourLimitReached}
                onChange={(e) => onToggleFiveHourLimit(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer"
              />
              <span>5-Hour Limit Reached</span>
            </span>
            <span
              aria-hidden="true"
              className={`text-xs font-medium shrink-0 ${
                account.fiveHourLimitReached ? 'text-amber-700' : 'text-slate-400'
              }`}
            >
              {account.fiveHourLimitReached ? 'Reached' : 'Off'}
            </span>
          </label>
        </div>

        {/* Weekly Quota Section */}
        <div className="mt-5 pt-5 border-t border-slate-100">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">Weekly Quota</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
              {formatQuotaLabel(account.weeklyRemaining, account.weeklyLimit)}
            </span>
          </div>

          <div className="mt-2.5 relative flex items-center">
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${getProgressBarColor(
                  weeklyPercent,
                  account.weeklyLimitReached,
                )}`}
                style={{ width: `${weeklyPercent}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={account.weeklyLimit}
              step={account.weeklyLimit === 100 ? 5 : 1}
              value={account.weeklyRemaining}
              onChange={(e) => onSetWeeklyRemaining(Number(e.target.value))}
              aria-label={`Weekly remaining quota for ${account.name}`}
              className="quota-slider absolute inset-0 w-full h-6 -my-2"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs gap-2">
            <span className="text-slate-500">Independent 7-day cycle</span>
            {weeklyRemainingMs !== null && account.weeklyResetAt !== null ? (
              <span className="font-mono tabular-nums text-slate-700">
                {formatCountdown(weeklyRemainingMs)}
              </span>
            ) : (
              <button
                type="button"
                onClick={onStartWeeklyCycle}
                className="text-xs font-medium text-slate-900 underline underline-offset-2 hover:text-slate-600 cursor-pointer whitespace-nowrap"
              >
                Not started · Start now
              </button>
            )}
          </div>
          <p className="mt-0.5 min-h-[16px] text-[11px] text-slate-400 text-right truncate">
            {account.weeklyStartedAt !== null && account.weeklyResetAt !== null
              ? `Started ${formatResetDateTime(account.weeklyStartedAt)} · Resets ${formatResetDateTime(account.weeklyResetAt)}`
              : '7-day countdown begins on first use'}
          </p>

          <label
            htmlFor={`${account.id}-weekly-limit`}
            className="mt-2 min-h-[44px] flex items-center justify-between gap-3 py-2 px-3 -mx-3 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer select-none"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
              <input
                id={`${account.id}-weekly-limit`}
                type="checkbox"
                checked={account.weeklyLimitReached}
                onChange={(e) => onToggleWeeklyLimit(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer"
              />
              <span>Weekly Limit Reached</span>
            </span>
            <span
              aria-hidden="true"
              className={`text-xs font-medium shrink-0 ${
                account.weeklyLimitReached ? 'text-red-700' : 'text-slate-400'
              }`}
            >
              {account.weeklyLimitReached ? 'Reached' : 'Off'}
            </span>
          </label>
        </div>

        {/* Manual Limit & Time-Left Setter Panel */}
        {showManualSetter && (
          <form
            onSubmit={submitManualSetter}
            className="mt-4 pt-4 border-t border-slate-100 space-y-4"
          >
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Manual Limit & Time Setter
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Set exact remaining quota, custom limit, and time left.
              </p>
            </div>

            {/* 5-Hour Manual Fields */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-700">5-Hour Quota</p>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor={`${account.id}-manual-fh-rem`}
                    className="block text-[11px] text-slate-500 mb-1"
                  >
                    Remaining
                  </label>
                  <input
                    id={`${account.id}-manual-fh-rem`}
                    type="number"
                    min={0}
                    max={MAX_CUSTOM_LIMIT}
                    value={fiveHourRemainingInput}
                    onChange={(e) => setFiveHourRemainingInput(e.target.value)}
                    aria-label={`5-hour remaining value for ${account.name}`}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${account.id}-manual-fh-lim`}
                    className="block text-[11px] text-slate-500 mb-1"
                  >
                    Total Limit
                  </label>
                  <input
                    id={`${account.id}-manual-fh-lim`}
                    type="number"
                    min={1}
                    max={MAX_CUSTOM_LIMIT}
                    value={fiveHourLimitInput}
                    onChange={(e) => setFiveHourLimitInput(e.target.value)}
                    aria-label={`5-hour total limit for ${account.name}`}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 mb-1">
                  Time left (max 5h 0m)
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      id={`${account.id}-fh-h`}
                      type="number"
                      min={0}
                      max={5}
                      value={fiveHourHoursInput}
                      onChange={(e) => setFiveHourHoursInput(e.target.value)}
                      aria-label={`5-hour reset hours for ${account.name}`}
                      className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                    />
                    <span className="text-xs text-slate-400 shrink-0">hr</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id={`${account.id}-fh-m`}
                      type="number"
                      min={0}
                      max={59}
                      value={fiveHourMinutesInput}
                      onChange={(e) => setFiveHourMinutesInput(e.target.value)}
                      aria-label={`5-hour reset minutes for ${account.name}`}
                      className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                    />
                    <span className="text-xs text-slate-400 shrink-0">min</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Weekly Manual Fields */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <p className="text-[11px] font-semibold text-slate-700">
                Weekly Quota (7-Day Cycle)
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor={`${account.id}-manual-wk-rem`}
                    className="block text-[11px] text-slate-500 mb-1"
                  >
                    Remaining
                  </label>
                  <input
                    id={`${account.id}-manual-wk-rem`}
                    type="number"
                    min={0}
                    max={MAX_CUSTOM_LIMIT}
                    value={weeklyRemainingInput}
                    onChange={(e) => setWeeklyRemainingInput(e.target.value)}
                    aria-label={`Weekly remaining value for ${account.name}`}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${account.id}-manual-wk-lim`}
                    className="block text-[11px] text-slate-500 mb-1"
                  >
                    Total Limit
                  </label>
                  <input
                    id={`${account.id}-manual-wk-lim`}
                    type="number"
                    min={1}
                    max={MAX_CUSTOM_LIMIT}
                    value={weeklyLimitInput}
                    onChange={(e) => setWeeklyLimitInput(e.target.value)}
                    aria-label={`Weekly total limit for ${account.name}`}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
              <div>
                <span className="block text-[11px] text-slate-500 mb-1">
                  Time left (max 7d 0h 0m)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex items-center gap-1">
                    <input
                      id={`${account.id}-wk-d`}
                      type="number"
                      min={0}
                      max={7}
                      value={weeklyDaysInput}
                      onChange={(e) => setWeeklyDaysInput(e.target.value)}
                      aria-label={`Weekly reset days for ${account.name}`}
                      className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                    />
                    <span className="text-xs text-slate-400 shrink-0">d</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      id={`${account.id}-wk-h`}
                      type="number"
                      min={0}
                      max={23}
                      value={weeklyHoursInput}
                      onChange={(e) => setWeeklyHoursInput(e.target.value)}
                      aria-label={`Weekly reset hours for ${account.name}`}
                      className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                    />
                    <span className="text-xs text-slate-400 shrink-0">h</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      id={`${account.id}-wk-m`}
                      type="number"
                      min={0}
                      max={59}
                      value={weeklyMinutesInput}
                      onChange={(e) => setWeeklyMinutesInput(e.target.value)}
                      aria-label={`Weekly reset minutes for ${account.name}`}
                      className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:border-slate-900"
                    />
                    <span className="text-xs text-slate-400 shrink-0">m</span>
                  </div>
                </div>
              </div>
            </div>

            {manualError && (
              <p role="alert" className="text-xs text-red-600">
                {manualError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowManualSetter(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
              >
                Apply
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Card footer actions */}
      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onRecordUsage}
          disabled={!isAvailable}
          className={`px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            isAvailable
              ? 'bg-white text-slate-900 border border-slate-300 hover:bg-slate-900 hover:text-white hover:border-slate-900 cursor-pointer'
              : 'bg-slate-100 text-slate-400 border border-transparent cursor-not-allowed'
          }`}
        >
          {!isAvailable
            ? 'Limit Reached'
            : account.weeklyStartedAt === null
              ? 'Start Using'
              : 'Log Use'}
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleManualSetter}
            aria-expanded={showManualSetter}
            aria-label={`Manual limit and time setter for ${account.name}`}
            className={`inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showManualSetter
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Manual Set</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label={`Reset ${account.name}`}
            className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </section>
  );
}
