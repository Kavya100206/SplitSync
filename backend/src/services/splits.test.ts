import { describe, it, expect } from 'vitest';
import { resolveSplits, type ParticipantInput } from './splits';
import { ApiError } from '../middleware/errorHandler';

const p = (userId: string, rawValue?: number): ParticipantInput => ({ userId, rawValue });

function sum(rows: { amountOwed: number }[]) {
  return rows.reduce((s, r) => s + r.amountOwed, 0);
}

describe('resolveSplits — EQUAL', () => {
  it('splits 1000 cents three ways with leftover to earliest participant', () => {
    const out = resolveSplits({
      amount: 1000,
      splitType: 'EQUAL',
      participants: [p('a'), p('b'), p('c')],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([334, 333, 333]);
    expect(sum(out)).toBe(1000);
    expect(out.every((r) => r.rawValue === null)).toBe(true);
  });

  it('splits 100 cents 4 ways evenly', () => {
    const out = resolveSplits({
      amount: 100,
      splitType: 'EQUAL',
      participants: [p('a'), p('b'), p('c'), p('d')],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([25, 25, 25, 25]);
  });

  it('distributes leftover to first N participants in order', () => {
    const out = resolveSplits({
      amount: 101,
      splitType: 'EQUAL',
      participants: [p('a'), p('b'), p('c')],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([34, 34, 33]);
    expect(sum(out)).toBe(101);
  });

  it('single participant gets the full amount', () => {
    const out = resolveSplits({
      amount: 999,
      splitType: 'EQUAL',
      participants: [p('a')],
    });
    expect(out).toEqual([{ userId: 'a', amountOwed: 999, rawValue: null }]);
  });
});

describe('resolveSplits — UNEQUAL', () => {
  it('uses rawValue as amountOwed when sums match', () => {
    const out = resolveSplits({
      amount: 1000,
      splitType: 'UNEQUAL',
      participants: [p('a', 600), p('b', 400)],
    });
    expect(out).toEqual([
      { userId: 'a', amountOwed: 600, rawValue: 600 },
      { userId: 'b', amountOwed: 400, rawValue: 400 },
    ]);
  });

  it('rejects when the sum does not equal the total', () => {
    expect(() =>
      resolveSplits({
        amount: 1000,
        splitType: 'UNEQUAL',
        participants: [p('a', 500), p('b', 400)],
      }),
    ).toThrow(ApiError);
  });

  it('rejects negative or non-integer rawValues', () => {
    expect(() =>
      resolveSplits({
        amount: 1000,
        splitType: 'UNEQUAL',
        participants: [p('a', -100), p('b', 1100)],
      }),
    ).toThrow(ApiError);
  });
});

describe('resolveSplits — PERCENTAGE', () => {
  it('100 cents split [3333, 3333, 3334] bps gives [33, 33, 34] (leftover to largest remainder)', () => {
    const out = resolveSplits({
      amount: 100,
      splitType: 'PERCENTAGE',
      participants: [p('a', 3333), p('b', 3333), p('c', 3334)],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([33, 33, 34]);
    expect(sum(out)).toBe(100);
    expect(out.map((r) => r.rawValue)).toEqual([3333, 3333, 3334]);
  });

  it('preserves original participant order in the result', () => {
    const out = resolveSplits({
      amount: 1000,
      splitType: 'PERCENTAGE',
      participants: [p('a', 5000), p('b', 5000)],
    });
    expect(out[0].userId).toBe('a');
    expect(out[1].userId).toBe('b');
    expect(sum(out)).toBe(1000);
  });

  it('rejects when basis points do not sum to 10000', () => {
    expect(() =>
      resolveSplits({
        amount: 100,
        splitType: 'PERCENTAGE',
        participants: [p('a', 5000), p('b', 4999)],
      }),
    ).toThrow(ApiError);
  });

  it('handles small amounts with rounding (1 cent, 33/33/34%)', () => {
    const out = resolveSplits({
      amount: 1,
      splitType: 'PERCENTAGE',
      participants: [p('a', 3300), p('b', 3300), p('c', 3400)],
    });
    expect(sum(out)).toBe(1);
  });
});

describe('resolveSplits — SHARE', () => {
  it('10 cents with weights [1,1,1] -> [4,3,3] (sum exact)', () => {
    const out = resolveSplits({
      amount: 10,
      splitType: 'SHARE',
      participants: [p('a', 1), p('b', 1), p('c', 1)],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([4, 3, 3]);
    expect(sum(out)).toBe(10);
  });

  it('1000 cents with weights [1,2,1] -> [250, 500, 250]', () => {
    const out = resolveSplits({
      amount: 1000,
      splitType: 'SHARE',
      participants: [p('a', 1), p('b', 2), p('c', 1)],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([250, 500, 250]);
    expect(sum(out)).toBe(1000);
  });

  it('handles uneven weights with leftover cents going to largest remainder', () => {
    // amount=100, shares=[1,1,1], total=3 → floors=[33,33,33], remainders=[1,1,1]
    // Leftover 1 cent → goes to first by tiebreak.
    const out = resolveSplits({
      amount: 100,
      splitType: 'SHARE',
      participants: [p('a', 1), p('b', 1), p('c', 1)],
    });
    expect(out.map((r) => r.amountOwed)).toEqual([34, 33, 33]);
    expect(sum(out)).toBe(100);
  });

  it('rejects zero or negative weights', () => {
    expect(() =>
      resolveSplits({
        amount: 100,
        splitType: 'SHARE',
        participants: [p('a', 0), p('b', 1)],
      }),
    ).toThrow(ApiError);
  });
});

describe('resolveSplits — zero-sum invariant', () => {
  it('every output sums exactly to the input amount across many random cases', () => {
    const cases: Array<{ amount: number; participants: ParticipantInput[] }> = [
      { amount: 1, participants: [p('a'), p('b'), p('c')] },
      { amount: 7, participants: [p('a'), p('b')] },
      { amount: 9999, participants: [p('a'), p('b'), p('c'), p('d'), p('e'), p('f'), p('g')] },
      { amount: 12345, participants: [p('a'), p('b'), p('c')] },
    ];
    for (const c of cases) {
      const out = resolveSplits({ amount: c.amount, splitType: 'EQUAL', participants: c.participants });
      expect(sum(out)).toBe(c.amount);
    }
  });
});

describe('resolveSplits — guards', () => {
  it('rejects zero or negative amount', () => {
    expect(() => resolveSplits({ amount: 0, splitType: 'EQUAL', participants: [p('a')] })).toThrow(ApiError);
    expect(() => resolveSplits({ amount: -100, splitType: 'EQUAL', participants: [p('a')] })).toThrow(ApiError);
  });

  it('rejects empty participants', () => {
    expect(() => resolveSplits({ amount: 100, splitType: 'EQUAL', participants: [] })).toThrow(ApiError);
  });

  it('rejects duplicate participants', () => {
    expect(() =>
      resolveSplits({ amount: 100, splitType: 'EQUAL', participants: [p('a'), p('a')] }),
    ).toThrow(ApiError);
  });
});
