import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIVE_HOUR_MS,
  SEVEN_DAY_MS,
  applyManualAccountSettings,
  createDefaultAccounts,
  formatCountdown,
  formatQuotaLabel,
  getAccountAvailability,
  getNextAccountRecommendation,
  getQuotaPercent,
  getSummaryStats,
  reconcileAccount,
  recordAccountUsage,
  resetAccount,
  setFiveHourRemaining,
  setWeeklyRemaining,
  toggleFiveHourLimit,
  toggleWeeklyLimit,
} from './quotaEngine';

const T0 = 1_765_000_000_000;

test('default accounts start unused without active 7-day cycles', () => {
  const accounts = createDefaultAccounts();
  assert.equal(accounts.length, 3);
  for (const acc of accounts) {
    assert.equal(acc.weeklyStartedAt, null);
    assert.equal(acc.weeklyResetAt, null);
    assert.equal(acc.fiveHourResetAt, null);
    assert.equal(acc.weeklyRemaining, 100);
    assert.equal(acc.fiveHourRemaining, 100);
    assert.equal(acc.weeklyLimitReached, false);
    assert.equal(acc.fiveHourLimitReached, false);
    assert.equal(getAccountAvailability(acc, T0), 'available-unused');
  }
});

test('first use starts only that account independent 7-day cycle and 5-hour window', () => {
  const accounts = createDefaultAccounts();
  const used1 = recordAccountUsage(accounts[0], T0);
  const updated = [used1, accounts[1], accounts[2]];

  assert.equal(used1.weeklyStartedAt, T0);
  assert.equal(used1.weeklyResetAt, T0 + SEVEN_DAY_MS);
  assert.equal(used1.fiveHourStartedAt, T0);
  assert.equal(used1.fiveHourResetAt, T0 + FIVE_HOUR_MS);
  assert.equal(used1.fiveHourRemaining, 80);
  assert.equal(used1.weeklyRemaining, 95);
  assert.equal(getAccountAvailability(used1, T0), 'available-active');

  // Accounts 2 and 3 remain completely untouched and unstarted
  assert.equal(updated[1].weeklyStartedAt, null);
  assert.equal(updated[2].weeklyStartedAt, null);

  // Active account with quota is recommended first to preserve unused accounts' 7-day clocks
  const rec = getNextAccountRecommendation(updated, T0 + 1000);
  assert.equal(rec.kind, 'use');
  assert.equal(rec.account.id, 'account-1');
});

test('ticking 5-Hour Limit Reached drops 5h quota to 0%, starts timers, and switches recommendation', () => {
  const accounts = createDefaultAccounts();
  const acc1 = toggleFiveHourLimit(accounts[0], true, T0);

  assert.equal(acc1.fiveHourLimitReached, true);
  assert.equal(acc1.fiveHourRemaining, 0);
  assert.equal(acc1.fiveHourResetAt, T0 + FIVE_HOUR_MS);
  assert.equal(acc1.weeklyStartedAt, T0);
  assert.equal(acc1.weeklyResetAt, T0 + SEVEN_DAY_MS);
  assert.equal(getAccountAvailability(acc1, T0), 'five-hour-limited');

  const rec = getNextAccountRecommendation([acc1, accounts[1], accounts[2]], T0);
  assert.equal(rec.kind, 'use');
  assert.equal(rec.account.id, 'account-2');
});

test('unticking 5-Hour Limit Reached restores prior remaining quota cleanly', () => {
  const accounts = createDefaultAccounts();
  const used = setFiveHourRemaining(accounts[0], 60, T0);
  const limited = toggleFiveHourLimit(used, true, T0 + 60_000);
  assert.equal(limited.fiveHourRemaining, 0);
  assert.equal(limited.fiveHourLimitReached, true);

  const restored = toggleFiveHourLimit(limited, false, T0 + 120_000);
  assert.equal(restored.fiveHourLimitReached, false);
  assert.equal(restored.fiveHourRemaining, 60);
  assert.equal(getAccountAvailability(restored, T0 + 120_000), 'available-active');
});

test('ticking Weekly Limit Reached marks account weekly-limited and starts independent 7-day timer', () => {
  const accounts = createDefaultAccounts();
  const acc1 = toggleWeeklyLimit(accounts[0], true, T0);

  assert.equal(acc1.weeklyLimitReached, true);
  assert.equal(acc1.weeklyRemaining, 0);
  assert.equal(acc1.weeklyStartedAt, T0);
  assert.equal(acc1.weeklyResetAt, T0 + SEVEN_DAY_MS);
  assert.equal(getAccountAvailability(acc1, T0), 'weekly-limited');

  // Unticking restores previous weekly remaining
  const unticked = toggleWeeklyLimit(acc1, false, T0 + 5000);
  assert.equal(unticked.weeklyLimitReached, false);
  assert.equal(unticked.weeklyRemaining, 100);
});

test('independent 7-day cycles recommend the active available account expiring soonest', () => {
  const accounts = createDefaultAccounts();
  // Account 1 started on Day 0
  const acc1 = recordAccountUsage(accounts[0], T0);
  // Account 2 started 2 days later
  const acc2 = recordAccountUsage(accounts[1], T0 + 2 * 24 * 60 * 60 * 1000);
  const acc3 = accounts[2];

  const now = T0 + 3 * 24 * 60 * 60 * 1000;
  const rec = getNextAccountRecommendation([acc2, acc1, acc3], now);
  assert.equal(rec.kind, 'use');
  assert.equal(rec.account.id, 'account-1');
});

test('when all three accounts are limited, recommends waiting for the soonest unlock', () => {
  const accounts = createDefaultAccounts();
  const acc1 = toggleWeeklyLimit(accounts[0], true, T0); // unlocks at T0 + 7d
  const acc2 = toggleFiveHourLimit(accounts[1], true, T0 + 60_000); // unlocks at T0 + 1m + 5h
  const acc3 = toggleFiveHourLimit(accounts[2], true, T0 + 10_000); // unlocks at T0 + 10s + 5h (soonest)

  const rec = getNextAccountRecommendation([acc1, acc2, acc3], T0 + 120_000);
  assert.equal(rec.kind, 'wait');
  assert.equal(rec.account.id, 'account-3');
  assert.equal(rec.unlockAt, T0 + 10_000 + FIVE_HOUR_MS);
});

test('automatic rollover clears expired 5-hour window without wiping active 7-day cycle', () => {
  const accounts = createDefaultAccounts();
  const acc1 = toggleFiveHourLimit(accounts[0], true, T0);

  // 5 hours + 1 second later
  const afterFiveHours = reconcileAccount(acc1, T0 + FIVE_HOUR_MS + 1000);
  assert.equal(afterFiveHours.fiveHourLimitReached, false);
  assert.equal(afterFiveHours.fiveHourRemaining, 100);
  assert.equal(afterFiveHours.fiveHourResetAt, null);
  // Independent 7-day cycle must still be active
  assert.equal(afterFiveHours.weeklyStartedAt, T0);
  assert.equal(afterFiveHours.weeklyResetAt, T0 + SEVEN_DAY_MS);
  assert.equal(getAccountAvailability(afterFiveHours, T0 + FIVE_HOUR_MS + 1000), 'available-active');

  // 7 days + 1 second later -> weekly cycle resets back to fresh unused state
  const afterSevenDays = reconcileAccount(afterFiveHours, T0 + SEVEN_DAY_MS + 1000);
  assert.equal(afterSevenDays.weeklyStartedAt, null);
  assert.equal(afterSevenDays.weeklyResetAt, null);
  assert.equal(afterSevenDays.weeklyRemaining, 100);
  assert.equal(afterSevenDays.weeklyLimitReached, false);
  assert.equal(getAccountAvailability(afterSevenDays, T0 + SEVEN_DAY_MS + 1000), 'available-unused');
});

test('setting weekly slider to 0 automatically marks weekly limit reached', () => {
  const accounts = createDefaultAccounts();
  const zeroed = setWeeklyRemaining(accounts[0], 0, T0);
  assert.equal(zeroed.weeklyLimitReached, true);
  assert.equal(zeroed.weeklyRemaining, 0);
  assert.equal(zeroed.weeklyStartedAt, T0);

  const reset = resetAccount(zeroed);
  assert.equal(reset.weeklyLimitReached, false);
  assert.equal(reset.weeklyStartedAt, null);
  assert.equal(reset.weeklyRemaining, 100);
});

test('summary stats and countdown formatting produce accurate values', () => {
  const accounts = createDefaultAccounts();
  const acc1 = toggleFiveHourLimit(accounts[0], true, T0);
  const stats = getSummaryStats([acc1, accounts[1], accounts[2]], T0);

  assert.equal(stats.availableCount, 2);
  assert.equal(stats.totalCount, 3);
  assert.equal(stats.activeCyclesCount, 1);
  assert.equal(stats.unusedCount, 2);
  assert.equal(stats.soonestResetType, '5-hour');
  assert.equal(stats.soonestResetAccountName, 'Account 1');

  assert.equal(formatCountdown(FIVE_HOUR_MS), '5h 00m 00s');
  assert.equal(formatCountdown(SEVEN_DAY_MS), '7d 00h 00m');
  assert.equal(formatCountdown(95_000), '1m 35s');
  assert.equal(formatCountdown(0), '0m 00s');
});

test('manual limit and time-left setter configures custom limits, remaining quotas, and exact countdowns', () => {
  const accounts = createDefaultAccounts();
  const updated = applyManualAccountSettings(
    accounts[0],
    {
      fiveHourLimit: 50,
      fiveHourRemaining: 15,
      fiveHourRemainingMs: 2.5 * 60 * 60 * 1000,
      weeklyLimit: 300,
      weeklyRemaining: 120,
      weeklyRemainingMs: (4 * 24 + 6) * 60 * 60 * 1000,
    },
    T0,
  );

  assert.equal(updated.fiveHourLimit, 50);
  assert.equal(updated.fiveHourRemaining, 15);
  assert.equal(updated.fiveHourLimitReached, false);
  assert.equal(updated.fiveHourResetAt, T0 + 2.5 * 60 * 60 * 1000);
  assert.equal(updated.weeklyLimit, 300);
  assert.equal(updated.weeklyRemaining, 120);
  assert.equal(updated.weeklyLimitReached, false);
  assert.equal(updated.weeklyResetAt, T0 + (4 * 24 + 6) * 60 * 60 * 1000);
  assert.equal(getQuotaPercent(updated.fiveHourRemaining, updated.fiveHourLimit), 30);
  assert.equal(formatQuotaLabel(updated.fiveHourRemaining, updated.fiveHourLimit), '15 / 50 left');
  assert.equal(formatQuotaLabel(updated.weeklyRemaining, updated.weeklyLimit), '120 / 300 left');

  // Setting 5-hour remaining to 0 automatically triggers limit reached and switches recommendation
  const limited = applyManualAccountSettings(
    updated,
    {
      fiveHourLimit: 50,
      fiveHourRemaining: 0,
      fiveHourRemainingMs: 2 * 60 * 60 * 1000,
      weeklyLimit: 300,
      weeklyRemaining: 120,
      weeklyRemainingMs: (4 * 24 + 6) * 60 * 60 * 1000,
    },
    T0,
  );
  assert.equal(limited.fiveHourLimitReached, true);
  assert.equal(getAccountAvailability(limited, T0), 'five-hour-limited');

  const rec = getNextAccountRecommendation([limited, accounts[1], accounts[2]], T0);
  assert.equal(rec.kind, 'use');
  assert.equal(rec.account.id, 'account-2');

  // Resetting account preserves custom limits and restores remaining to full custom limit
  const reset = resetAccount(limited);
  assert.equal(reset.fiveHourLimit, 50);
  assert.equal(reset.fiveHourRemaining, 50);
  assert.equal(reset.weeklyLimit, 300);
  assert.equal(reset.weeklyRemaining, 300);
  assert.equal(reset.weeklyStartedAt, null);
});
