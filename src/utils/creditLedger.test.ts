import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCaseUnlockCharge,
  applyChatMessageCharge,
  computeEffectiveCreditBalance,
  computeUserServerSpentCredits,
  createEmptyCreditLedgerStore,
  listUserServerCreditTransactions,
} from './creditLedger.ts';

test('applyCaseUnlockCharge enforces 5 credits and prevents duplicate charges', () => {
  let store = createEmptyCreditLedgerStore();

  const denied = applyCaseUnlockCharge({
    store,
    userId: 'user-1',
    caseId: 'case-a',
    availableBalance: 4,
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) {
    assert.equal(denied.requiredCredits, 5);
  }

  const first = applyCaseUnlockCharge({
    store,
    userId: 'user-1',
    caseId: 'case-a',
    availableBalance: 12,
  });
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.creditsSpent, 5);
    assert.equal(first.remainingBalance, 7);
    store = first.store;
  }

  // Second attempt on same caseId must be idempotent (0 credits)
  const repeat = applyCaseUnlockCharge({
    store,
    userId: 'user-1',
    caseId: 'case-a',
    availableBalance: 7,
  });
  assert.equal(repeat.ok, true);
  if (repeat.ok) {
    assert.equal(repeat.alreadyCharged, true);
    assert.equal(repeat.creditsSpent, 0);
  }

  assert.equal(computeUserServerSpentCredits(store, 'user-1'), 5);
});

test('applyChatMessageCharge enforces 1 credit per new message and respects idempotency key', () => {
  let store = createEmptyCreditLedgerStore();

  const denied = applyChatMessageCharge({
    store,
    userId: 'user-2',
    chargeKey: 'msg-1',
    availableBalance: 0,
  });
  assert.equal(denied.ok, false);

  const first = applyChatMessageCharge({
    store,
    userId: 'user-2',
    chargeKey: 'msg-1',
    availableBalance: 5,
  });
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.creditsSpent, 1);
    assert.equal(first.remainingBalance, 4);
    store = first.store;
  }

  const dup = applyChatMessageCharge({
    store,
    userId: 'user-2',
    chargeKey: 'msg-1',
    availableBalance: 4,
  });
  assert.equal(dup.ok, true);
  if (dup.ok) {
    assert.equal(dup.alreadyCharged, true);
    assert.equal(dup.creditsSpent, 0);
  }

  const second = applyChatMessageCharge({
    store,
    userId: 'user-2',
    chargeKey: 'msg-2',
    availableBalance: 4,
  });
  assert.equal(second.ok, true);
  if (second.ok) {
    assert.equal(second.creditsSpent, 1);
    assert.equal(second.remainingBalance, 3);
    store = second.store;
  }

  assert.equal(computeUserServerSpentCredits(store, 'user-2'), 2);
  assert.equal(listUserServerCreditTransactions(store, 'user-2').length, 2);
});

test('computeEffectiveCreditBalance reconciles remote, Selar purchased, server spent, and module deductions', () => {
  const eff = computeEffectiveCreditBalance({
    remoteCredits: 10,
    verifiedPurchasedCredits: 50,
    serverSpentCredits: 12,
    localModuleDeduction: 5,
  });
  assert.equal(eff, 43);
});
