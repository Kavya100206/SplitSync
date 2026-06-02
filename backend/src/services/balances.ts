import { prisma } from '../prisma';
import { ApiError } from '../middleware/errorHandler';

// Inputs to the pure balance algorithm — kept minimal so tests don't depend on Prisma.
export type BalanceExpense = {
  paidById: string;
  splits: { userId: string; amountOwed: number }[];
};

export type BalanceSettlement = {
  fromUserId: string;
  toUserId: string;
  amount: number;
};

export type NetBalance = { userId: string; balance: number };
export type PairwiseDebt = { from: string; to: string; amount: number };

export type Balances = {
  net: NetBalance[];
  pairwise: PairwiseDebt[];
};

/**
 * Pure balance algorithm. See AI_CONTEXT.md §8.
 *
 * net_u = paid_u - owed_u + settledOut_u - settledIn_u
 *
 * For pairwise:
 *   For each expense E with payer P, for each split S where S.userId != P:
 *     debt[S.userId][P] += S.amountOwed
 *   For each settlement (from F, to T, amount X):
 *     debt[F][T] -= X
 *   pairNet(X, Y) = debt[X][Y] - debt[Y][X]; emit in direction of net debt.
 *
 * Asserts the zero-sum invariant as a defensive sanity check.
 */
export function computeBalances(
  memberIds: string[],
  expenses: BalanceExpense[],
  settlements: BalanceSettlement[],
): Balances {
  // 1. Net balance per user.
  const net = new Map<string, number>();
  for (const id of memberIds) net.set(id, 0);

  for (const e of expenses) {
    net.set(e.paidById, (net.get(e.paidById) ?? 0) + sumSplits(e));
    for (const s of e.splits) {
      net.set(s.userId, (net.get(s.userId) ?? 0) - s.amountOwed);
    }
  }

  for (const s of settlements) {
    net.set(s.fromUserId, (net.get(s.fromUserId) ?? 0) + s.amount);
    net.set(s.toUserId, (net.get(s.toUserId) ?? 0) - s.amount);
  }

  // 2. Directional debt: debt[debtor][creditor] = signed amount.
  const debt = new Map<string, Map<string, number>>();
  const bump = (debtor: string, creditor: string, amount: number) => {
    if (!debt.has(debtor)) debt.set(debtor, new Map());
    const row = debt.get(debtor)!;
    row.set(creditor, (row.get(creditor) ?? 0) + amount);
  };

  for (const e of expenses) {
    for (const s of e.splits) {
      if (s.userId !== e.paidById) {
        bump(s.userId, e.paidById, s.amountOwed);
      }
    }
  }
  for (const s of settlements) {
    bump(s.fromUserId, s.toUserId, -s.amount);
  }

  // 3. Net each unordered pair and emit pairwise rows.
  const pairwise: PairwiseDebt[] = [];
  const sortedIds = [...memberIds].sort();
  for (let i = 0; i < sortedIds.length; i++) {
    for (let j = i + 1; j < sortedIds.length; j++) {
      const a = sortedIds[i];
      const b = sortedIds[j];
      const ab = debt.get(a)?.get(b) ?? 0;
      const ba = debt.get(b)?.get(a) ?? 0;
      const diff = ab - ba;
      if (diff > 0) pairwise.push({ from: a, to: b, amount: diff });
      else if (diff < 0) pairwise.push({ from: b, to: a, amount: -diff });
    }
  }

  // 4. Zero-sum invariant — money is conserved.
  const result: Balances = {
    net: memberIds.map((id) => ({ userId: id, balance: net.get(id) ?? 0 })),
    pairwise,
  };
  const total = result.net.reduce((s, n) => s + n.balance, 0);
  if (total !== 0) {
    throw new ApiError(
      500,
      'BALANCE_CALCULATION_ERROR',
      `Zero-sum invariant violated: net balances sum to ${total}, expected 0`,
    );
  }
  return result;
}

function sumSplits(e: BalanceExpense): number {
  // Splits sum to the expense total by construction (see splits.ts).
  // We use the splits sum (not a separate `amount` field) so this function works
  // off the same input the algorithm reads — single source of truth.
  return e.splits.reduce((s, x) => s + x.amountOwed, 0);
}

/** Load all the data a group needs to compute balances, then compute. */
export async function loadGroupBalances(groupId: string): Promise<Balances> {
  const [members, expenses, settlements] = await Promise.all([
    prisma.groupMember.findMany({ where: { groupId }, select: { userId: true } }),
    prisma.expense.findMany({
      where: { groupId },
      select: {
        paidById: true,
        splits: { select: { userId: true, amountOwed: true } },
      },
    }),
    prisma.settlement.findMany({
      where: { groupId },
      select: { fromUserId: true, toUserId: true, amount: true },
    }),
  ]);

  return computeBalances(
    members.map((m) => m.userId),
    expenses,
    settlements,
  );
}
