import { useEffect, useMemo, useState } from 'react';
import { AccountDashboardCard } from './components/AccountDashboardCard';
import { RecommendationBanner } from './components/RecommendationBanner';
import { ResetConfirmDialog } from './components/ResetConfirmDialog';
import { TopBar, ViewFilter } from './components/TopBar';
import {
  AccountId,
  AccountQuota,
  applyManualAccountSettings,
  getNextAccountRecommendation,
  getSummaryStats,
  reconcileAccounts,
  recordAccountUsage,
  renameAccount,
  resetAccount,
  setFiveHourRemaining,
  setWeeklyRemaining,
  startWeeklyCycle,
  toggleFiveHourLimit,
  toggleWeeklyLimit,
} from './utils/quotaEngine';
import { loadAccountsFromStorage, saveAccountsToStorage } from './utils/storage';

export default function App() {
  const [now, setNow] = useState<number>(() => Date.now());
  const [accounts, setAccounts] = useState<AccountQuota[]>(() =>
    loadAccountsFromStorage(Date.now()),
  );
  const [activeView, setActiveView] = useState<ViewFilter>('all');
  const [showResetDialog, setShowResetDialog] = useState(false);

  // Live 1-second clock + automatic rollover of expired 5-hour or 7-day timers.
  useEffect(() => {
    const interval = window.setInterval(() => {
      const tick = Date.now();
      setNow(tick);
      setAccounts((prev) => reconcileAccounts(prev, tick));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Automatically persist every state update to localStorage.
  useEffect(() => {
    saveAccountsToStorage(accounts);
  }, [accounts]);

  const updateOne = (
    id: AccountId,
    updater: (account: AccountQuota, timestamp: number) => AccountQuota,
  ) => {
    const timestamp = Date.now();
    setNow(timestamp);
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === id ? updater(acc, timestamp) : acc)),
    );
  };

  const recommendation = useMemo(
    () => getNextAccountRecommendation(accounts, now),
    [accounts, now],
  );

  const summaryStats = useMemo(
    () => getSummaryStats(accounts, now),
    [accounts, now],
  );

  const visibleAccounts =
    activeView === 'all'
      ? accounts
      : accounts.filter((acc) => acc.id === activeView);

  const handleResetAll = () => {
    const timestamp = Date.now();
    setNow(timestamp);
    setAccounts((prev) => prev.map((acc) => resetAccount(acc)));
    setShowResetDialog(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopBar
        accounts={accounts}
        activeView={activeView}
        onSelectView={setActiveView}
        onRequestResetAll={() => setShowResetDialog(true)}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Mobile account switcher (compact single-row control) */}
        <div
          role="tablist"
          aria-label="Filter account dashboards"
          className="flex md:hidden items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'all'}
            onClick={() => setActiveView('all')}
            className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All (3)
          </button>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              role="tab"
              aria-selected={activeView === acc.id}
              onClick={() => setActiveView(acc.id)}
              className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 max-w-[110px] truncate cursor-pointer ${
                activeView === acc.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {acc.name}
            </button>
          ))}
        </div>

        {/* Focal Recommendation & Summary Banner */}
        <RecommendationBanner
          recommendation={recommendation}
          stats={summaryStats}
          now={now}
          onUseRecommended={(accountId) =>
            updateOne(accountId, (acc, ts) => recordAccountUsage(acc, ts))
          }
        />

        {/* Three Separate Account Dashboards */}
        <div
          className={
            activeView === 'all'
              ? 'grid grid-cols-1 lg:grid-cols-3 gap-6'
              : 'max-w-xl mx-auto'
          }
        >
          {visibleAccounts.map((account) => (
            <AccountDashboardCard
              key={account.id}
              account={account}
              now={now}
              isRecommended={
                recommendation.kind === 'use' &&
                recommendation.account.id === account.id
              }
              isSoonestUnlock={
                recommendation.kind === 'wait' &&
                recommendation.account.id === account.id
              }
              onToggleFiveHourLimit={(reached) =>
                updateOne(account.id, (acc, ts) =>
                  toggleFiveHourLimit(acc, reached, ts),
                )
              }
              onToggleWeeklyLimit={(reached) =>
                updateOne(account.id, (acc, ts) =>
                  toggleWeeklyLimit(acc, reached, ts),
                )
              }
              onSetFiveHourRemaining={(val) =>
                updateOne(account.id, (acc, ts) =>
                  setFiveHourRemaining(acc, val, ts),
                )
              }
              onSetWeeklyRemaining={(val) =>
                updateOne(account.id, (acc, ts) =>
                  setWeeklyRemaining(acc, val, ts),
                )
              }
              onRecordUsage={() =>
                updateOne(account.id, (acc, ts) => recordAccountUsage(acc, ts))
              }
              onStartWeeklyCycle={() =>
                updateOne(account.id, (acc, ts) => startWeeklyCycle(acc, ts))
              }
              onApplyManualSettings={(settings) =>
                updateOne(account.id, (acc, ts) =>
                  applyManualAccountSettings(acc, settings, ts),
                )
              }
              onRename={(name) =>
                updateOne(account.id, (acc) => renameAccount(acc, name))
              }
              onReset={() =>
                updateOne(account.id, (acc) => resetAccount(acc))
              }
            />
          ))}
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 border-t border-slate-200/70">
        <p className="text-xs text-slate-500">
          Progress saves automatically in this browser. Independent 7-day weekly cycles
          start only when each account is first used.
        </p>
      </footer>

      <ResetConfirmDialog
        open={showResetDialog}
        onCancel={() => setShowResetDialog(false)}
        onConfirm={handleResetAll}
      />
    </div>
  );
}
