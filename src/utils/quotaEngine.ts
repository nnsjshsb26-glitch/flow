export type AccountId = 'account-1' | 'account-2' | 'account-3';

export type AvailabilityStatus =
  | 'available-active'
  | 'available-unused'
  | 'five-hour-limited'
  | 'weekly-limited';

export interface AccountQuota {
  id: AccountId;
  name: string;
  /** Epoch ms when this account's independent 7-day cycle first started. Null until first use. */
  weeklyStartedAt: number | null;
  /** Epoch ms when the current 7-day weekly cycle resets. Null until first use. */
  weeklyResetAt: number | null;
  /** Configured weekly quota limit (default 100). */
  weeklyLimit: number;
  /** Remaining weekly quota (0..weeklyLimit). */
  weeklyRemaining: number;
  /** Last non-zero weekly quota remembered for undo/unticking. */
  weeklyLastNonZero: number;
  /** Whether the user has reached or checked the Weekly Limit Reached box. */
  weeklyLimitReached: boolean;
  /** Epoch ms when the active 5-hour window started. Null when fresh/idle. */
  fiveHourStartedAt: number | null;
  /** Epoch ms when the active 5-hour window resets. Null when fresh/idle. */
  fiveHourResetAt: number | null;
  /** Configured 5-hour quota limit (default 100). */
  fiveHourLimit: number;
  /** Remaining 5-hour quota (0..fiveHourLimit). */
  fiveHourRemaining: number;
  /** Last non-zero 5-hour quota remembered for undo/unticking. */
  fiveHourLastNonZero: number;
  /** Whether the user has reached or checked the 5-Hour Limit Reached box. */
  fiveHourLimitReached: boolean;
  /** Epoch ms of most recent recorded interaction/use. */
  lastUsedAt: number | null;
}

export interface ManualAccountSettings {
  fiveHourLimit: number;
  fiveHourRemaining: number;
  fiveHourRemainingMs: number | null;
  weeklyLimit: number;
  weeklyRemaining: number;
  weeklyRemainingMs: number | null;
}

export interface RecommendationResult {
  kind: 'use' | 'wait';
  account: AccountQuota;
  headline: string;
  reason: string;
  unlockAt: number | null;
}

export interface QuotaSummaryStats {
  availableCount: number;
  totalCount: number;
  activeCyclesCount: number;
  unusedCount: number;
  averageWeeklyRemaining: number;
  averageFiveHourRemaining: number;
  soonestResetAt: number | null;
  soonestResetAccountName: string | null;
  soonestResetType: '5-hour' | 'weekly' | null;
}

export const FIVE_HOUR_MS = 5 * 60 * 60 * 1000;
export const SEVEN_DAY_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_FIVE_HOUR_STEP = 20;
export const DEFAULT_WEEKLY_STEP = 5;
export const MAX_CUSTOM_LIMIT = 1_000_000;

function clampLimit(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.max(1, Math.min(MAX_CUSTOM_LIMIT, Math.round(value)));
}

function clampQuota(value: number, limit: number): number {
  const safeLimit = clampLimit(limit);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(safeLimit, Math.round(value)));
}

export function getQuotaPercent(remaining: number, limit: number): number {
  const safeLimit = clampLimit(limit);
  const safeRemaining = clampQuota(remaining, safeLimit);
  return Math.round((safeRemaining / safeLimit) * 100);
}

export function formatQuotaLabel(remaining: number, limit: number): string {
  const safeLimit = clampLimit(limit);
  const safeRemaining = clampQuota(remaining, safeLimit);
  if (safeLimit === 100) {
    return `${safeRemaining}% left`;
  }
  return `${safeRemaining} / ${safeLimit} left`;
}

export function createFreshAccount(
  id: AccountId,
  name: string,
  fiveHourLimit: number = 100,
  weeklyLimit: number = 100,
): AccountQuota {
  const fhLimit = clampLimit(fiveHourLimit);
  const wkLimit = clampLimit(weeklyLimit);
  return {
    id,
    name,
    weeklyStartedAt: null,
    weeklyResetAt: null,
    weeklyLimit: wkLimit,
    weeklyRemaining: wkLimit,
    weeklyLastNonZero: wkLimit,
    weeklyLimitReached: false,
    fiveHourStartedAt: null,
    fiveHourResetAt: null,
    fiveHourLimit: fhLimit,
    fiveHourRemaining: fhLimit,
    fiveHourLastNonZero: fhLimit,
    fiveHourLimitReached: false,
    lastUsedAt: null,
  };
}

export function createDefaultAccounts(): AccountQuota[] {
  return [
    createFreshAccount('account-1', 'Account 1'),
    createFreshAccount('account-2', 'Account 2'),
    createFreshAccount('account-3', 'Account 3'),
  ];
}

/**
 * Automatically resets expired 5-hour or independent 7-day windows based on `now`.
 */
export function reconcileAccount(account: AccountQuota, now: number): AccountQuota {
  let next = account;
  let changed = false;

  const wkLimit = clampLimit(next.weeklyLimit);
  const fhLimit = clampLimit(next.fiveHourLimit);

  // Check if independent 7-day weekly cycle has completed.
  if (next.weeklyResetAt !== null && now >= next.weeklyResetAt) {
    next = {
      ...next,
      weeklyStartedAt: null,
      weeklyResetAt: null,
      weeklyRemaining: wkLimit,
      weeklyLastNonZero: wkLimit,
      weeklyLimitReached: false,
    };
    changed = true;
  }

  // Check if the 5-hour rolling window has expired.
  if (next.fiveHourResetAt !== null && now >= next.fiveHourResetAt) {
    next = {
      ...next,
      fiveHourStartedAt: null,
      fiveHourResetAt: null,
      fiveHourRemaining: fhLimit,
      fiveHourLastNonZero: fhLimit,
      fiveHourLimitReached: false,
    };
    changed = true;
  }

  // Keep limit flags consistent with 0 remaining.
  const shouldWeeklyLimit = next.weeklyLimitReached || next.weeklyRemaining <= 0;
  const shouldFiveHourLimit = next.fiveHourLimitReached || next.fiveHourRemaining <= 0;

  if (
    shouldWeeklyLimit !== next.weeklyLimitReached ||
    shouldFiveHourLimit !== next.fiveHourLimitReached
  ) {
    next = {
      ...next,
      weeklyLimitReached: shouldWeeklyLimit,
      weeklyRemaining: shouldWeeklyLimit ? 0 : next.weeklyRemaining,
      fiveHourLimitReached: shouldFiveHourLimit,
      fiveHourRemaining: shouldFiveHourLimit ? 0 : next.fiveHourRemaining,
    };
    changed = true;
  }

  return changed ? next : account;
}

export function reconcileAccounts(accounts: AccountQuota[], now: number): AccountQuota[] {
  let anyChanged = false;
  const next = accounts.map((acc) => {
    const reconciled = reconcileAccount(acc, now);
    if (reconciled !== acc) anyChanged = true;
    return reconciled;
  });
  return anyChanged ? next : accounts;
}

/**
 * Ensures an account's independent 7-day weekly cycle has started.
 */
export function ensureWeeklyStarted(account: AccountQuota, now: number): AccountQuota {
  if (account.weeklyStartedAt !== null && account.weeklyResetAt !== null) {
    return account;
  }
  return {
    ...account,
    weeklyStartedAt: now,
    weeklyResetAt: now + SEVEN_DAY_MS,
  };
}

/**
 * Ensures an account's 5-hour window timer is active.
 */
export function ensureFiveHourStarted(account: AccountQuota, now: number): AccountQuota {
  if (account.fiveHourStartedAt !== null && account.fiveHourResetAt !== null) {
    return account;
  }
  return {
    ...account,
    fiveHourStartedAt: now,
    fiveHourResetAt: now + FIVE_HOUR_MS,
  };
}

/**
 * Starts an account's independent 7-day weekly tracking explicitly on first use.
 */
export function startWeeklyCycle(account: AccountQuota, now: number): AccountQuota {
  const base = reconcileAccount(account, now);
  const withWeekly = ensureWeeklyStarted(base, now);
  return {
    ...withWeekly,
    lastUsedAt: now,
  };
}

/**
 * Logs a standard usage session on an account:
 * - Starts its independent 7-day weekly cycle if not started yet
 * - Starts its 5-hour quota window if not started yet
 * - Decrements 5-hour and weekly remaining quota
 * - Automatically ticks limit flags if either reaches 0%
 */
export function recordAccountUsage(
  account: AccountQuota,
  now: number,
  fiveHourDelta?: number,
  weeklyDelta?: number,
): AccountQuota {
  const base = reconcileAccount(account, now);
  if (base.weeklyLimitReached || base.fiveHourLimitReached) {
    return base;
  }

  const fhStep =
    fiveHourDelta !== undefined
      ? fiveHourDelta
      : Math.max(1, Math.round((base.fiveHourLimit * DEFAULT_FIVE_HOUR_STEP) / 100));
  const wkStep =
    weeklyDelta !== undefined
      ? weeklyDelta
      : Math.max(1, Math.round((base.weeklyLimit * DEFAULT_WEEKLY_STEP) / 100));

  const started = ensureFiveHourStarted(ensureWeeklyStarted(base, now), now);
  const nextFiveHour = clampQuota(started.fiveHourRemaining - fhStep, started.fiveHourLimit);
  const nextWeekly = clampQuota(started.weeklyRemaining - wkStep, started.weeklyLimit);

  return {
    ...started,
    fiveHourRemaining: nextFiveHour,
    fiveHourLastNonZero: nextFiveHour > 0 ? nextFiveHour : started.fiveHourLastNonZero,
    fiveHourLimitReached: nextFiveHour === 0,
    weeklyRemaining: nextWeekly,
    weeklyLastNonZero: nextWeekly > 0 ? nextWeekly : started.weeklyLastNonZero,
    weeklyLimitReached: nextWeekly === 0,
    lastUsedAt: now,
  };
}

/**
 * Toggles the "5-Hour Limit Reached" checkbox and updates timers & quotas automatically.
 */
export function toggleFiveHourLimit(
  account: AccountQuota,
  reached: boolean,
  now: number,
): AccountQuota {
  const base = reconcileAccount(account, now);

  if (reached) {
    const started = ensureFiveHourStarted(ensureWeeklyStarted(base, now), now);
    const remembered =
      base.fiveHourRemaining > 0
        ? base.fiveHourRemaining
        : clampQuota(base.fiveHourLastNonZero || base.fiveHourLimit, base.fiveHourLimit);
    return {
      ...started,
      fiveHourRemaining: 0,
      fiveHourLastNonZero: remembered > 0 ? remembered : base.fiveHourLimit,
      fiveHourLimitReached: true,
      lastUsedAt: now,
    };
  }

  const restored =
    base.fiveHourLastNonZero > 0
      ? clampQuota(base.fiveHourLastNonZero, base.fiveHourLimit)
      : base.fiveHourLimit;
  const isFreshRestored = restored === base.fiveHourLimit;
  return {
    ...base,
    fiveHourRemaining: restored,
    fiveHourLimitReached: false,
    fiveHourStartedAt: isFreshRestored ? null : base.fiveHourStartedAt,
    fiveHourResetAt: isFreshRestored ? null : base.fiveHourResetAt,
  };
}

/**
 * Toggles the "Weekly Limit Reached" checkbox and updates timers & quotas automatically.
 */
export function toggleWeeklyLimit(
  account: AccountQuota,
  reached: boolean,
  now: number,
): AccountQuota {
  const base = reconcileAccount(account, now);

  if (reached) {
    const started = ensureWeeklyStarted(base, now);
    const remembered =
      base.weeklyRemaining > 0
        ? base.weeklyRemaining
        : clampQuota(base.weeklyLastNonZero || base.weeklyLimit, base.weeklyLimit);
    return {
      ...started,
      weeklyRemaining: 0,
      weeklyLastNonZero: remembered > 0 ? remembered : base.weeklyLimit,
      weeklyLimitReached: true,
      lastUsedAt: now,
    };
  }

  const restored =
    base.weeklyLastNonZero > 0
      ? clampQuota(base.weeklyLastNonZero, base.weeklyLimit)
      : base.weeklyLimit;
  return {
    ...base,
    weeklyRemaining: restored,
    weeklyLimitReached: false,
  };
}

/**
 * Sets remaining 5-hour quota directly via slider or controls.
 */
export function setFiveHourRemaining(
  account: AccountQuota,
  remaining: number,
  now: number,
): AccountQuota {
  const base = reconcileAccount(account, now);
  const clamped = clampQuota(remaining, base.fiveHourLimit);

  if (clamped === base.fiveHourLimit) {
    return {
      ...base,
      fiveHourRemaining: base.fiveHourLimit,
      fiveHourLastNonZero: base.fiveHourLimit,
      fiveHourLimitReached: false,
      fiveHourStartedAt: null,
      fiveHourResetAt: null,
    };
  }

  const started = ensureFiveHourStarted(ensureWeeklyStarted(base, now), now);
  return {
    ...started,
    fiveHourRemaining: clamped,
    fiveHourLastNonZero: clamped > 0 ? clamped : started.fiveHourLastNonZero,
    fiveHourLimitReached: clamped === 0,
    lastUsedAt: now,
  };
}

/**
 * Sets remaining weekly quota directly via slider or controls.
 */
export function setWeeklyRemaining(
  account: AccountQuota,
  remaining: number,
  now: number,
): AccountQuota {
  const base = reconcileAccount(account, now);
  const clamped = clampQuota(remaining, base.weeklyLimit);

  if (clamped < base.weeklyLimit) {
    const started = ensureWeeklyStarted(base, now);
    return {
      ...started,
      weeklyRemaining: clamped,
      weeklyLastNonZero: clamped > 0 ? clamped : started.weeklyLastNonZero,
      weeklyLimitReached: clamped === 0,
      lastUsedAt: now,
    };
  }

  return {
    ...base,
    weeklyRemaining: base.weeklyLimit,
    weeklyLastNonZero: base.weeklyLimit,
    weeklyLimitReached: false,
  };
}

/**
 * Applies manual quota limits, remaining quota values, and exact time-left countdowns.
 */
export function applyManualAccountSettings(
  account: AccountQuota,
  settings: ManualAccountSettings,
  now: number,
): AccountQuota {
  const base = reconcileAccount(account, now);
  const fhLimit = clampLimit(settings.fiveHourLimit);
  const wkLimit = clampLimit(settings.weeklyLimit);
  const fhRem = clampQuota(settings.fiveHourRemaining, fhLimit);
  const wkRem = clampQuota(settings.weeklyRemaining, wkLimit);

  let fiveHourStartedAt: number | null = base.fiveHourStartedAt;
  let fiveHourResetAt: number | null = base.fiveHourResetAt;

  if (settings.fiveHourRemainingMs !== null && settings.fiveHourRemainingMs > 0) {
    const clampedMs = Math.min(FIVE_HOUR_MS, Math.max(60_000, settings.fiveHourRemainingMs));
    fiveHourResetAt = now + clampedMs;
    fiveHourStartedAt = fiveHourResetAt - FIVE_HOUR_MS;
  } else if (fhRem < fhLimit) {
    // Quota is partially/fully used; ensure a 5-hour countdown is active.
    fiveHourResetAt = base.fiveHourResetAt ?? now + FIVE_HOUR_MS;
    fiveHourStartedAt = base.fiveHourStartedAt ?? now;
  } else {
    fiveHourStartedAt = null;
    fiveHourResetAt = null;
  }

  let weeklyStartedAt: number | null = base.weeklyStartedAt;
  let weeklyResetAt: number | null = base.weeklyResetAt;

  if (settings.weeklyRemainingMs !== null && settings.weeklyRemainingMs > 0) {
    const clampedMs = Math.min(SEVEN_DAY_MS, Math.max(60_000, settings.weeklyRemainingMs));
    weeklyResetAt = now + clampedMs;
    weeklyStartedAt = weeklyResetAt - SEVEN_DAY_MS;
  } else if (wkRem < wkLimit || fiveHourResetAt !== null) {
    // Account has active usage or 5-hour timer; ensure its independent 7-day cycle has started.
    weeklyResetAt = base.weeklyResetAt ?? now + SEVEN_DAY_MS;
    weeklyStartedAt = base.weeklyStartedAt ?? now;
  } else {
    weeklyStartedAt = null;
    weeklyResetAt = null;
  }

  const fhLastNonZero =
    fhRem > 0 ? fhRem : Math.min(fhLimit, Math.max(1, base.fiveHourLastNonZero || fhLimit));
  const wkLastNonZero =
    wkRem > 0 ? wkRem : Math.min(wkLimit, Math.max(1, base.weeklyLastNonZero || wkLimit));

  return {
    ...base,
    fiveHourLimit: fhLimit,
    fiveHourRemaining: fhRem,
    fiveHourLastNonZero: fhLastNonZero,
    fiveHourLimitReached: fhRem === 0,
    fiveHourStartedAt,
    fiveHourResetAt,
    weeklyLimit: wkLimit,
    weeklyRemaining: wkRem,
    weeklyLastNonZero: wkLastNonZero,
    weeklyLimitReached: wkRem === 0,
    weeklyStartedAt,
    weeklyResetAt,
    lastUsedAt: weeklyStartedAt !== null ? now : base.lastUsedAt,
  };
}

/**
 * Allows manual fine-tuning of reset countdowns (e.g., syncing an already-active account).
 */
export function adjustAccountTimers(
  account: AccountQuota,
  params: {
    fiveHourRemainingMs?: number | null;
    weeklyRemainingMs?: number | null;
  },
  now: number,
): AccountQuota {
  let next = reconcileAccount(account, now);

  if (params.fiveHourRemainingMs !== undefined) {
    if (params.fiveHourRemainingMs === null || params.fiveHourRemainingMs <= 0) {
      next = {
        ...next,
        fiveHourStartedAt: null,
        fiveHourResetAt: null,
        fiveHourRemaining: next.fiveHourLimit,
        fiveHourLastNonZero: next.fiveHourLimit,
        fiveHourLimitReached: false,
      };
    } else {
      const clampedMs = Math.min(FIVE_HOUR_MS, Math.max(60_000, params.fiveHourRemainingMs));
      const resetAt = now + clampedMs;
      next = ensureWeeklyStarted(next, now);
      next = {
        ...next,
        fiveHourResetAt: resetAt,
        fiveHourStartedAt: resetAt - FIVE_HOUR_MS,
      };
    }
  }

  if (params.weeklyRemainingMs !== undefined) {
    if (params.weeklyRemainingMs === null || params.weeklyRemainingMs <= 0) {
      next = {
        ...next,
        weeklyStartedAt: null,
        weeklyResetAt: null,
        weeklyRemaining: next.weeklyLimit,
        weeklyLastNonZero: next.weeklyLimit,
        weeklyLimitReached: false,
      };
    } else {
      const clampedMs = Math.min(SEVEN_DAY_MS, Math.max(60_000, params.weeklyRemainingMs));
      const resetAt = now + clampedMs;
      next = {
        ...next,
        weeklyResetAt: resetAt,
        weeklyStartedAt: resetAt - SEVEN_DAY_MS,
      };
    }
  }

  return next;
}

export function renameAccount(account: AccountQuota, name: string): AccountQuota {
  const trimmed = name.trim();
  if (!trimmed) return account;
  return {
    ...account,
    name: trimmed.slice(0, 32),
  };
}

export function resetAccount(account: AccountQuota): AccountQuota {
  return createFreshAccount(
    account.id,
    account.name,
    account.fiveHourLimit,
    account.weeklyLimit,
  );
}

export function getAccountAvailability(account: AccountQuota, now: number): AvailabilityStatus {
  const current = reconcileAccount(account, now);
  if (current.weeklyLimitReached || current.weeklyRemaining <= 0) {
    return 'weekly-limited';
  }
  if (current.fiveHourLimitReached || current.fiveHourRemaining <= 0) {
    return 'five-hour-limited';
  }
  if (current.weeklyStartedAt !== null) {
    return 'available-active';
  }
  return 'available-unused';
}

export function isAccountAvailable(account: AccountQuota, now: number): boolean {
  const status = getAccountAvailability(account, now);
  return status === 'available-active' || status === 'available-unused';
}

/**
 * Returns the epoch timestamp when a limited account will become available again.
 * Returns null if the account is already available.
 */
export function getAccountUnlockAt(account: AccountQuota, now: number): number | null {
  const current = reconcileAccount(account, now);
  const weeklyBlocked = current.weeklyLimitReached || current.weeklyRemaining <= 0;
  const fiveHourBlocked = current.fiveHourLimitReached || current.fiveHourRemaining <= 0;

  if (!weeklyBlocked && !fiveHourBlocked) {
    return null;
  }

  if (weeklyBlocked && fiveHourBlocked) {
    const w = current.weeklyResetAt ?? now + SEVEN_DAY_MS;
    const f = current.fiveHourResetAt ?? now + FIVE_HOUR_MS;
    return Math.max(w, f);
  }

  if (weeklyBlocked) {
    return current.weeklyResetAt ?? now + SEVEN_DAY_MS;
  }

  return current.fiveHourResetAt ?? now + FIVE_HOUR_MS;
}

/**
 * Recommends which account the user should use next:
 * 1. Prefer an available account with an active 7-day cycle whose weekly reset is soonest
 *    (maximize value from started cycles before activating a fresh account's 7-day timer).
 * 2. Otherwise, recommend the first unused account so its independent 7-day cycle can begin.
 * 3. If all three accounts have reached limits, recommend waiting for the one unlocking soonest.
 */
export function getNextAccountRecommendation(
  accounts: AccountQuota[],
  now: number,
): RecommendationResult {
  const reconciled = reconcileAccounts(accounts, now);

  const activeAvailable = reconciled.filter(
    (acc) => getAccountAvailability(acc, now) === 'available-active',
  );

  if (activeAvailable.length > 0) {
    const sorted = [...activeAvailable].sort((a, b) => {
      const aReset = a.weeklyResetAt ?? Number.MAX_SAFE_INTEGER;
      const bReset = b.weeklyResetAt ?? Number.MAX_SAFE_INTEGER;
      if (aReset !== bReset) return aReset - bReset;
      const aFhPct = getQuotaPercent(a.fiveHourRemaining, a.fiveHourLimit);
      const bFhPct = getQuotaPercent(b.fiveHourRemaining, b.fiveHourLimit);
      if (bFhPct !== aFhPct) {
        return bFhPct - aFhPct;
      }
      return (
        getQuotaPercent(b.weeklyRemaining, b.weeklyLimit) -
        getQuotaPercent(a.weeklyRemaining, a.weeklyLimit)
      );
    });

    const best = sorted[0];
    const hasUnused = reconciled.some(
      (acc) => getAccountAvailability(acc, now) === 'available-unused',
    );
    const fhPct = getQuotaPercent(best.fiveHourRemaining, best.fiveHourLimit);
    const wkPct = getQuotaPercent(best.weeklyRemaining, best.weeklyLimit);

    return {
      kind: 'use',
      account: best,
      headline: `Use ${best.name}`,
      reason: hasUnused
        ? `Its 7-day cycle is already running (${fhPct}% 5h · ${wkPct}% weekly left) — use it first to preserve unused accounts' fresh cycles.`
        : `Active 7-day cycle resets soonest with ${fhPct}% 5-hour and ${wkPct}% weekly quota remaining.`,
      unlockAt: null,
    };
  }

  const unusedAvailable = reconciled.filter(
    (acc) => getAccountAvailability(acc, now) === 'available-unused',
  );

  if (unusedAvailable.length > 0) {
    const best = unusedAvailable[0];
    const anyLimited = reconciled.some((acc) => !isAccountAvailable(acc, now));

    return {
      kind: 'use',
      account: best,
      headline: `Use ${best.name}`,
      reason: anyLimited
        ? `Other accounts have reached their limits. Starting ${best.name} will begin its independent 7-day weekly cycle now.`
        : `All accounts are fresh and ready. Using ${best.name} starts its independent 7-day weekly cycle while keeping the others paused.`,
      unlockAt: null,
    };
  }

  // All accounts are currently unavailable — find whichever unlocks soonest.
  const rankedByUnlock = reconciled
    .map((acc) => ({
      account: acc,
      unlockAt: getAccountUnlockAt(acc, now) ?? now + FIVE_HOUR_MS,
      status: getAccountAvailability(acc, now),
    }))
    .sort((a, b) => a.unlockAt - b.unlockAt);

  const soonest = rankedByUnlock[0];
  const resetLabel = soonest.status === 'weekly-limited' ? 'weekly' : '5-hour';

  return {
    kind: 'wait',
    account: soonest.account,
    headline: `Wait for ${soonest.account.name}`,
    reason: `All 3 accounts have reached their limits. ${soonest.account.name}'s ${resetLabel} quota unlocks soonest.`,
    unlockAt: soonest.unlockAt,
  };
}

export function getSummaryStats(accounts: AccountQuota[], now: number): QuotaSummaryStats {
  const reconciled = reconcileAccounts(accounts, now);
  const totalCount = reconciled.length;
  let availableCount = 0;
  let activeCyclesCount = 0;
  let unusedCount = 0;
  let weeklySum = 0;
  let fiveHourSum = 0;

  let soonestResetAt: number | null = null;
  let soonestResetAccountName: string | null = null;
  let soonestResetType: '5-hour' | 'weekly' | null = null;

  for (const acc of reconciled) {
    const status = getAccountAvailability(acc, now);
    if (status === 'available-active' || status === 'available-unused') {
      availableCount += 1;
    }
    if (acc.weeklyStartedAt !== null) {
      activeCyclesCount += 1;
    } else {
      unusedCount += 1;
    }

    weeklySum += getQuotaPercent(acc.weeklyRemaining, acc.weeklyLimit);
    fiveHourSum += getQuotaPercent(acc.fiveHourRemaining, acc.fiveHourLimit);

    if (acc.fiveHourResetAt !== null && acc.fiveHourResetAt > now) {
      if (soonestResetAt === null || acc.fiveHourResetAt < soonestResetAt) {
        soonestResetAt = acc.fiveHourResetAt;
        soonestResetAccountName = acc.name;
        soonestResetType = '5-hour';
      }
    }

    if (acc.weeklyResetAt !== null && acc.weeklyResetAt > now) {
      if (soonestResetAt === null || acc.weeklyResetAt < soonestResetAt) {
        soonestResetAt = acc.weeklyResetAt;
        soonestResetAccountName = acc.name;
        soonestResetType = 'weekly';
      }
    }
  }

  return {
    availableCount,
    totalCount,
    activeCyclesCount,
    unusedCount,
    averageWeeklyRemaining: totalCount > 0 ? Math.round(weeklySum / totalCount) : 0,
    averageFiveHourRemaining: totalCount > 0 ? Math.round(fiveHourSum / totalCount) : 0,
    soonestResetAt,
    soonestResetAccountName,
    soonestResetType,
  };
}

export function formatCountdown(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0m 00s';
  }

  const totalSeconds = Math.ceil(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');

  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m`;
  }
  if (hours > 0) {
    return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${minutes}m ${pad(seconds)}s`;
}

export function formatResetDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
