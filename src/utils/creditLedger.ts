import type { CreditTransaction } from '../types/medpilot';
import {
  CASE_UNLOCK_CREDIT_COST,
  CHAT_MESSAGE_CREDIT_COST,
} from './casePoolEngine.ts';

export interface CreditSpendEntry {
  id: string;
  userId: string;
  type: 'case_unlock' | 'chat_message';
  amount: number;
  caseId?: string;
  chargeKey?: string;
  description: string;
  createdAt: string;
}

export interface CreditLedgerStoreState {
  spends: CreditSpendEntry[];
  emailAliases: Record<string, string>;
}

export function createEmptyCreditLedgerStore(): CreditLedgerStoreState {
  return {
    spends: [],
    emailAliases: {},
  };
}

export function normalizeCreditLedgerStore(raw: unknown): CreditLedgerStoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyCreditLedgerStore();
  }
  const obj = raw as Record<string, unknown>;
  const spends = Array.isArray(obj.spends)
    ? obj.spends.filter(
        (item): item is CreditSpendEntry =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as CreditSpendEntry).userId === 'string' &&
              typeof (item as CreditSpendEntry).amount === 'number',
          ),
      )
    : [];
  const emailAliases =
    obj.emailAliases && typeof obj.emailAliases === 'object' && !Array.isArray(obj.emailAliases)
      ? (obj.emailAliases as Record<string, string>)
      : {};
  return { spends, emailAliases };
}

export function computeUserServerSpentCredits(
  store: CreditLedgerStoreState,
  userId: string,
): number {
  const cleanId = userId.trim();
  if (!cleanId) return 0;
  let total = 0;
  for (const entry of store.spends) {
    if (entry.userId === cleanId && Number.isFinite(entry.amount) && entry.amount > 0) {
      total += Math.floor(entry.amount);
    }
  }
  return total;
}

export function listUserServerCreditTransactions(
  store: CreditLedgerStoreState,
  userId: string,
): CreditTransaction[] {
  const cleanId = userId.trim();
  if (!cleanId) return [];
  return store.spends
    .filter((entry) => entry.userId === cleanId)
    .map((entry) => ({
      id: entry.id,
      amount: -Math.abs(Math.floor(entry.amount)),
      type: entry.type,
      description: entry.description,
      created_at: entry.createdAt,
    }))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function hasUserUnlockedCaseInLedger(
  store: CreditLedgerStoreState,
  userId: string,
  caseId: string,
): boolean {
  return store.spends.some(
    (entry) =>
      entry.userId === userId.trim() &&
      entry.type === 'case_unlock' &&
      entry.caseId === caseId.trim(),
  );
}

export function computeEffectiveCreditBalance(params: {
  remoteCredits: number;
  verifiedPurchasedCredits: number;
  serverSpentCredits: number;
  localModuleDeduction?: number;
}): number {
  const remote = Math.max(0, Math.floor(Number(params.remoteCredits) || 0));
  const purchased = Math.max(0, Math.floor(Number(params.verifiedPurchasedCredits) || 0));
  const serverSpent = Math.max(0, Math.floor(Number(params.serverSpentCredits) || 0));
  const localModule = Math.max(0, Math.floor(Number(params.localModuleDeduction ?? 0) || 0));
  return Math.max(0, remote + purchased - serverSpent - localModule);
}

export function applyCaseUnlockCharge(params: {
  store: CreditLedgerStoreState;
  userId: string;
  caseId: string;
  caseLabel?: string;
  availableBalance: number;
  nowIso?: string;
}):
  | {
      ok: true;
      alreadyCharged: boolean;
      creditsSpent: number;
      remainingBalance: number;
      store: CreditLedgerStoreState;
    }
  | {
      ok: false;
      requiredCredits: number;
      availableBalance: number;
      error: string;
    } {
  const userId = params.userId.trim();
  const caseId = params.caseId.trim();

  if (hasUserUnlockedCaseInLedger(params.store, userId, caseId)) {
    return {
      ok: true,
      alreadyCharged: true,
      creditsSpent: 0,
      remainingBalance: Math.max(0, Math.floor(params.availableBalance)),
      store: params.store,
    };
  }

  const available = Math.max(0, Math.floor(params.availableBalance));
  if (available < CASE_UNLOCK_CREDIT_COST) {
    return {
      ok: false,
      requiredCredits: CASE_UNLOCK_CREDIT_COST,
      availableBalance: available,
      error: `Insufficient credits. Unlocking a case study costs ${CASE_UNLOCK_CREDIT_COST} credits (you have ${available}).`,
    };
  }

  const entry: CreditSpendEntry = {
    id: `case-unlock-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    type: 'case_unlock',
    amount: CASE_UNLOCK_CREDIT_COST,
    caseId,
    description: params.caseLabel
      ? `Unlocked Pharmacy Case (${params.caseLabel})`
      : 'Unlocked Pharmacy Case Study',
    createdAt: params.nowIso ?? new Date().toISOString(),
  };

  return {
    ok: true,
    alreadyCharged: false,
    creditsSpent: CASE_UNLOCK_CREDIT_COST,
    remainingBalance: available - CASE_UNLOCK_CREDIT_COST,
    store: {
      ...params.store,
      spends: [entry, ...params.store.spends],
    },
  };
}

export function applyChatMessageCharge(params: {
  store: CreditLedgerStoreState;
  userId: string;
  chargeKey: string;
  availableBalance: number;
  nowIso?: string;
}):
  | {
      ok: true;
      alreadyCharged: boolean;
      creditsSpent: number;
      remainingBalance: number;
      store: CreditLedgerStoreState;
    }
  | {
      ok: false;
      requiredCredits: number;
      availableBalance: number;
      error: string;
    } {
  const userId = params.userId.trim();
  const chargeKey = params.chargeKey.trim();

  if (
    chargeKey &&
    params.store.spends.some(
      (entry) =>
        entry.userId === userId &&
        entry.type === 'chat_message' &&
        entry.chargeKey === chargeKey,
    )
  ) {
    return {
      ok: true,
      alreadyCharged: true,
      creditsSpent: 0,
      remainingBalance: Math.max(0, Math.floor(params.availableBalance)),
      store: params.store,
    };
  }

  const available = Math.max(0, Math.floor(params.availableBalance));
  if (available < CHAT_MESSAGE_CREDIT_COST) {
    return {
      ok: false,
      requiredCredits: CHAT_MESSAGE_CREDIT_COST,
      availableBalance: available,
      error: 'Insufficient credits. Sending a new chat message costs 1 credit.',
    };
  }

  const entry: CreditSpendEntry = {
    id: `chat-msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    type: 'chat_message',
    amount: CHAT_MESSAGE_CREDIT_COST,
    chargeKey: chargeKey || undefined,
    description: 'STG Clinical Chat Message',
    createdAt: params.nowIso ?? new Date().toISOString(),
  };

  return {
    ok: true,
    alreadyCharged: false,
    creditsSpent: CHAT_MESSAGE_CREDIT_COST,
    remainingBalance: available - CHAT_MESSAGE_CREDIT_COST,
    store: {
      ...params.store,
      spends: [entry, ...params.store.spends],
    },
  };
}
