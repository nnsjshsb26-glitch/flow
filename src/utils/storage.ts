import {
  AccountId,
  AccountQuota,
  MAX_CUSTOM_LIMIT,
  createDefaultAccounts,
  createFreshAccount,
  reconcileAccounts,
} from './quotaEngine';

export const STORAGE_KEY = 'three_account_quota_tracker_v1';

const VALID_IDS: AccountId[] = ['account-1', 'account-2', 'account-3'];

function sanitizeNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeTimestamp(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

function hydrateAccount(raw: unknown, id: AccountId, fallbackName: string): AccountQuota {
  const fresh = createFreshAccount(id, fallbackName);
  if (!raw || typeof raw !== 'object') return fresh;

  const obj = raw as Record<string, unknown>;
  const name =
    typeof obj.name === 'string' && obj.name.trim().length > 0
      ? obj.name.trim().slice(0, 32)
      : fallbackName;

  const weeklyLimit = sanitizeNumber(obj.weeklyLimit, 100, 1, MAX_CUSTOM_LIMIT);
  const fiveHourLimit = sanitizeNumber(obj.fiveHourLimit, 100, 1, MAX_CUSTOM_LIMIT);

  return {
    id,
    name,
    weeklyStartedAt: sanitizeTimestamp(obj.weeklyStartedAt),
    weeklyResetAt: sanitizeTimestamp(obj.weeklyResetAt),
    weeklyLimit,
    weeklyRemaining: sanitizeNumber(obj.weeklyRemaining, weeklyLimit, 0, weeklyLimit),
    weeklyLastNonZero: sanitizeNumber(obj.weeklyLastNonZero, weeklyLimit, 1, weeklyLimit),
    weeklyLimitReached: Boolean(obj.weeklyLimitReached),
    fiveHourStartedAt: sanitizeTimestamp(obj.fiveHourStartedAt),
    fiveHourResetAt: sanitizeTimestamp(obj.fiveHourResetAt),
    fiveHourLimit,
    fiveHourRemaining: sanitizeNumber(obj.fiveHourRemaining, fiveHourLimit, 0, fiveHourLimit),
    fiveHourLastNonZero: sanitizeNumber(obj.fiveHourLastNonZero, fiveHourLimit, 1, fiveHourLimit),
    fiveHourLimitReached: Boolean(obj.fiveHourLimitReached),
    lastUsedAt: sanitizeTimestamp(obj.lastUsedAt),
  };
}

export function loadAccountsFromStorage(now: number = Date.now()): AccountQuota[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultAccounts();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultAccounts();
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return createDefaultAccounts();
    }

    const byId = new Map<string, unknown>();
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
        byId.set((item as { id: string }).id, item);
      }
    }

    const hydrated = VALID_IDS.map((id, index) =>
      hydrateAccount(byId.get(id), id, `Account ${index + 1}`),
    );
    return reconcileAccounts(hydrated, now);
  } catch {
    return createDefaultAccounts();
  }
}

export function saveAccountsToStorage(accounts: AccountQuota[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota or private browsing write failures gracefully.
  }
}
