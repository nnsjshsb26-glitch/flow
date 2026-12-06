import { ArrowRight, Clock } from 'lucide-react';
import {
  AccountId,
  QuotaSummaryStats,
  RecommendationResult,
  formatCountdown,
  formatResetDateTime,
} from '../utils/quotaEngine';

interface RecommendationBannerProps {
  recommendation: RecommendationResult;
  stats: QuotaSummaryStats;
  now: number;
  onUseRecommended: (accountId: AccountId) => void;
}

export function RecommendationBanner({
  recommendation,
  stats,
  now,
  onUseRecommended,
}: RecommendationBannerProps) {
  const isWait = recommendation.kind === 'wait';
  const waitMs =
    isWait && recommendation.unlockAt !== null
      ? Math.max(0, recommendation.unlockAt - now)
      : 0;

  const soonestMs =
    stats.soonestResetAt !== null ? Math.max(0, stats.soonestResetAt - now) : null;

  return (
    <section
      aria-labelledby="recommendation-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 mb-1.5">
            {isWait ? 'All Accounts On Cooldown' : 'Recommended Next Account'}
          </p>
          <h1
            id="recommendation-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance"
          >
            {recommendation.headline}
          </h1>
          <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-slate-600">
            {recommendation.reason}
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-start md:items-end justify-center">
          {!isWait ? (
            <button
              type="button"
              onClick={() => onUseRecommended(recommendation.account.id)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <span>
                {recommendation.account.weeklyStartedAt === null
                  ? `Start Using ${recommendation.account.name}`
                  : `Log Use on ${recommendation.account.name}`}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <div className="flex flex-col items-start md:items-end">
              <div className="inline-flex items-center gap-2 text-amber-700 font-mono text-xl sm:text-2xl font-semibold tabular-nums">
                <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{formatCountdown(waitMs)}</span>
              </div>
              {recommendation.unlockAt !== null && (
                <p className="mt-1 text-xs text-slate-500">
                  Unlocks {formatResetDateTime(recommendation.unlockAt)}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quiet hairline summary strip */}
      <dl className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
        <div>
          <dt className="text-xs text-slate-500">Availability</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono tabular-nums whitespace-nowrap">
            {stats.availableCount} / {stats.totalCount} ready
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">7-Day Cycles</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono tabular-nums whitespace-nowrap">
            {stats.activeCyclesCount} / {stats.totalCount} started
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Avg Quota Left</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono tabular-nums whitespace-nowrap">
            {stats.averageFiveHourRemaining}% 5h · {stats.averageWeeklyRemaining}% wk
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Soonest Reset</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900 font-mono tabular-nums">
            {soonestMs !== null && stats.soonestResetAccountName ? (
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="whitespace-nowrap">{formatCountdown(soonestMs)}</span>
                <span className="text-xs font-sans font-normal text-slate-500 truncate">
                  {stats.soonestResetAccountName}
                </span>
              </span>
            ) : (
              <span className="font-sans font-medium text-slate-500">No timers running</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
