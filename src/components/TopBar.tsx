import { AccountId, AccountQuota } from '../utils/quotaEngine';

export type ViewFilter = 'all' | AccountId;

interface TopBarProps {
  accounts: AccountQuota[];
  activeView: ViewFilter;
  onSelectView: (view: ViewFilter) => void;
  onRequestResetAll: () => void;
}

export function TopBar({
  accounts,
  activeView,
  onSelectView,
  onRequestResetAll,
}: TopBarProps) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('all')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 rounded"
        >
          Quota Tracker
        </button>

        {/* Zone 2: Single-line dashboard view navigation */}
        <nav
          aria-label="Account dashboards"
          className="hidden md:flex items-center gap-6"
        >
          <button
            type="button"
            onClick={() => onSelectView('all')}
            aria-current={activeView === 'all' ? 'page' : undefined}
            className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'all'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            All Accounts
          </button>
          {accounts.map((acc) => {
            const isActive = activeView === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => onSelectView(acc.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 max-w-[140px] truncate cursor-pointer ${
                  isActive
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {acc.name}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single utility action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRequestResetAll}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Reset All
          </button>
        </div>
      </div>
    </header>
  );
}
