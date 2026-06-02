import { describe, it, expect } from 'vitest';
import {
  computeBalances,
  type BalanceExpense,
  type BalanceSettlement,
} from './balances';
import { ApiError } from '../middleware/errorHandler';

function netOf(balances: ReturnType<typeof computeBalances>, userId: string) {
  return balances.net.find((n) => n.userId === userId)?.balance ?? null;
}

function assertZeroSum(balances: ReturnType<typeof computeBalances>) {
  const total = balances.net.reduce((s, n) => s + n.balance, 0);
  expect(total).toBe(0);
}

describe('computeBalances — empty group', () => {
  it('returns zero balances and empty pairwise', () => {
    const r = computeBalances(['A', 'B'], [], []);
    expect(r.net).toEqual([
      { userId: 'A', balance: 0 },
      { userId: 'B', balance: 0 },
    ]);
    expect(r.pairwise).toEqual([]);
  });
});

describe('computeBalances — equal split (§8 worked example)', () => {
  const expenses: BalanceExpense[] = [
    {
      paidById: 'A',
      splits: [
        { userId: 'A', amountOwed: 5000 },
        { userId: 'B', amountOwed: 5000 },
      ],
    },
  ];

  it('A paid $100 split with B: net_A=+5000, net_B=-5000', () => {
    const r = computeBalances(['A', 'B'], expenses, []);
    expect(netOf(r, 'A')).toBe(5000);
    expect(netOf(r, 'B')).toBe(-5000);
    assertZeroSum(r);
  });

  it('pairwise shows B owes A $50', () => {
    const r = computeBalances(['A', 'B'], expenses, []);
    expect(r.pairwise).toEqual([{ from: 'B', to: 'A', amount: 5000 }]);
  });

  it('full settlement returns balances to zero (§8 worked example)', () => {
    const settlements: BalanceSettlement[] = [
      { fromUserId: 'B', toUserId: 'A', amount: 5000 },
    ];
    const r = computeBalances(['A', 'B'], expenses, settlements);
    expect(netOf(r, 'A')).toBe(0);
    expect(netOf(r, 'B')).toBe(0);
    expect(r.pairwise).toEqual([]);
    assertZeroSum(r);
  });
});

describe('computeBalances — multiple expenses', () => {
  it('A paid 6000 split equally; later B paid 3000 split equally', () => {
    // Expense 1: A paid $60, splits A=3000, B=3000. After: A=+3000, B=-3000.
    // Expense 2: B paid $30, splits A=1500, B=1500. After: A=+3000-1500=+1500, B=-3000+1500=-1500.
    const expenses: BalanceExpense[] = [
      {
        paidById: 'A',
        splits: [
          { userId: 'A', amountOwed: 3000 },
          { userId: 'B', amountOwed: 3000 },
        ],
      },
      {
        paidById: 'B',
        splits: [
          { userId: 'A', amountOwed: 1500 },
          { userId: 'B', amountOwed: 1500 },
        ],
      },
    ];
    const r = computeBalances(['A', 'B'], expenses, []);
    expect(netOf(r, 'A')).toBe(1500);
    expect(netOf(r, 'B')).toBe(-1500);
    assertZeroSum(r);
    expect(r.pairwise).toEqual([{ from: 'B', to: 'A', amount: 1500 }]);
  });

  it('three-way: pairwise shows individual owe/owed correctly', () => {
    // A paid $30 split equally among A,B,C → each owes A $10.
    // C paid $15 split equally among A,B,C → A and B each owe C $5.
    // Net debts:
    //   debt[B][A] = 1000, debt[C][A] = 1000, debt[A][C] = 500, debt[B][C] = 500
    //   pairNet(A,B) = debt[A][B] - debt[B][A] = 0 - 1000 = -1000 → emit (B→A, 1000)
    //   pairNet(A,C) = debt[A][C] - debt[C][A] = 500 - 1000 = -500 → emit (C→A, 500)
    //   pairNet(B,C) = debt[B][C] - debt[C][B] = 500 - 0 = 500 → emit (B→C, 500)
    const expenses: BalanceExpense[] = [
      {
        paidById: 'A',
        splits: [
          { userId: 'A', amountOwed: 1000 },
          { userId: 'B', amountOwed: 1000 },
          { userId: 'C', amountOwed: 1000 },
        ],
      },
      {
        paidById: 'C',
        splits: [
          { userId: 'A', amountOwed: 500 },
          { userId: 'B', amountOwed: 500 },
          { userId: 'C', amountOwed: 500 },
        ],
      },
    ];
    const r = computeBalances(['A', 'B', 'C'], expenses, []);

    // Net check:
    // paid_A=3000, owed_A=1500 → net_A=+1500
    // paid_B=0,    owed_B=1500 → net_B=-1500
    // paid_C=1500, owed_C=1500 → net_C=0
    expect(netOf(r, 'A')).toBe(1500);
    expect(netOf(r, 'B')).toBe(-1500);
    expect(netOf(r, 'C')).toBe(0);
    assertZeroSum(r);

    const sorted = [...r.pairwise].sort((x, y) => (x.from + x.to).localeCompare(y.from + y.to));
    expect(sorted).toEqual([
      { from: 'B', to: 'A', amount: 1000 },
      { from: 'B', to: 'C', amount: 500 },
      { from: 'C', to: 'A', amount: 500 },
    ]);
  });
});

describe('computeBalances — settlements reduce debt', () => {
  it('partial settlement moves balances toward zero', () => {
    // A paid $100 split equally → B owes A $50.
    // B settles $30 → B still owes A $20.
    const expenses: BalanceExpense[] = [
      {
        paidById: 'A',
        splits: [
          { userId: 'A', amountOwed: 5000 },
          { userId: 'B', amountOwed: 5000 },
        ],
      },
    ];
    const settlements: BalanceSettlement[] = [{ fromUserId: 'B', toUserId: 'A', amount: 3000 }];
    const r = computeBalances(['A', 'B'], expenses, settlements);
    expect(netOf(r, 'A')).toBe(2000);
    expect(netOf(r, 'B')).toBe(-2000);
    expect(r.pairwise).toEqual([{ from: 'B', to: 'A', amount: 2000 }]);
    assertZeroSum(r);
  });

  it('settlement larger than the debt flips the direction', () => {
    // A paid $50 split with B → B owes A $25.
    // B settles $40 → now A owes B $15.
    const expenses: BalanceExpense[] = [
      {
        paidById: 'A',
        splits: [
          { userId: 'A', amountOwed: 2500 },
          { userId: 'B', amountOwed: 2500 },
        ],
      },
    ];
    const settlements: BalanceSettlement[] = [{ fromUserId: 'B', toUserId: 'A', amount: 4000 }];
    const r = computeBalances(['A', 'B'], expenses, settlements);
    expect(netOf(r, 'A')).toBe(-1500);
    expect(netOf(r, 'B')).toBe(1500);
    expect(r.pairwise).toEqual([{ from: 'A', to: 'B', amount: 1500 }]);
    assertZeroSum(r);
  });
});

describe('computeBalances — zero-sum invariant', () => {
  it('holds across a complex multi-expense, multi-settlement scenario', () => {
    const expenses: BalanceExpense[] = [
      // A paid $100 across A/B/C
      {
        paidById: 'A',
        splits: [
          { userId: 'A', amountOwed: 3334 },
          { userId: 'B', amountOwed: 3333 },
          { userId: 'C', amountOwed: 3333 },
        ],
      },
      // B paid $60 across B/C
      {
        paidById: 'B',
        splits: [
          { userId: 'B', amountOwed: 3000 },
          { userId: 'C', amountOwed: 3000 },
        ],
      },
      // C paid $21 across A/B/C (uneven)
      {
        paidById: 'C',
        splits: [
          { userId: 'A', amountOwed: 700 },
          { userId: 'B', amountOwed: 700 },
          { userId: 'C', amountOwed: 700 },
        ],
      },
    ];
    const settlements: BalanceSettlement[] = [
      { fromUserId: 'B', toUserId: 'A', amount: 1000 },
      { fromUserId: 'C', toUserId: 'A', amount: 500 },
    ];
    const r = computeBalances(['A', 'B', 'C'], expenses, settlements);
    assertZeroSum(r);

    // pairwise totals also sum to zero (each pairwise contributes +N to creditor and -N to debtor)
    const pairwiseNet = new Map<string, number>();
    for (const p of r.pairwise) {
      pairwiseNet.set(p.from, (pairwiseNet.get(p.from) ?? 0) - p.amount);
      pairwiseNet.set(p.to, (pairwiseNet.get(p.to) ?? 0) + p.amount);
    }
    // pairwise should reconstruct the net balances exactly.
    for (const n of r.net) {
      expect(pairwiseNet.get(n.userId) ?? 0).toBe(n.balance);
    }
  });
});

describe('computeBalances — defensive', () => {
  it('throws BALANCE_CALCULATION_ERROR when a settlement involves a non-member (zero-sum would break)', () => {
    // Settlement to a phantom user not in memberIds: the recorded members can no longer
    // sum to zero because $100 of value is unaccounted for. The defensive check fires.
    expect(() =>
      computeBalances(
        ['A', 'B'],
        [],
        [{ fromUserId: 'A', toUserId: 'GHOST', amount: 100 }],
      ),
    ).toThrow(ApiError);
  });
});
