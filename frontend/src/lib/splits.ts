// Mirror of backend/src/services/splits.ts for live preview in the form.
// Backend remains authoritative — this exists only for UX. Keep the two in lockstep.

import type { SplitType } from '../types';

export type ParticipantInput = {
  userId: string;
  rawValue?: number | null;
};

export type ResolvedSplit = {
  userId: string;
  amountOwed: number;
  rawValue: number | null;
};

export type ResolveSplitsInput = {
  amount: number;
  splitType: SplitType;
  participants: ParticipantInput[];
};

export class SplitError extends Error {}

function bad(message: string): never {
  throw new SplitError(message);
}

export function resolveSplits({ amount, splitType, participants }: ResolveSplitsInput): ResolvedSplit[] {
  if (!Number.isInteger(amount) || amount <= 0) bad('Amount must be a positive integer (cents)');
  if (participants.length === 0) bad('At least one participant is required');
  const seen = new Set<string>();
  for (const p of participants) {
    if (!p.userId) bad('Participant userId is required');
    if (seen.has(p.userId)) bad('Duplicate participant');
    seen.add(p.userId);
  }

  switch (splitType) {
    case 'EQUAL':
      return equal(amount, participants);
    case 'UNEQUAL':
      return unequal(amount, participants);
    case 'PERCENTAGE':
      return percentage(amount, participants);
    case 'SHARE':
      return share(amount, participants);
  }
}

function equal(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  const n = ps.length;
  const base = Math.floor(amount / n);
  let leftover = amount - base * n;
  return ps.map((p) => {
    const extra = leftover > 0 ? 1 : 0;
    if (leftover > 0) leftover--;
    return { userId: p.userId, amountOwed: base + extra, rawValue: null };
  });
}

function unequal(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  let sum = 0;
  for (const p of ps) {
    if (p.rawValue == null || !Number.isInteger(p.rawValue) || p.rawValue < 0) {
      bad('Each participant needs a non-negative amount');
    }
    sum += p.rawValue;
  }
  if (sum !== amount) bad(`Amounts must sum to ${amount} cents, got ${sum}`);
  return ps.map((p) => ({ userId: p.userId, amountOwed: p.rawValue as number, rawValue: p.rawValue as number }));
}

function percentage(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  let sumBps = 0;
  for (const p of ps) {
    if (p.rawValue == null || !Number.isInteger(p.rawValue) || p.rawValue < 0) {
      bad('Each participant needs a percentage');
    }
    sumBps += p.rawValue;
  }
  if (sumBps !== 10000) bad(`Percentages must sum to 100%, got ${(sumBps / 100).toFixed(2)}%`);
  return distribute(amount, ps, (p) => p.rawValue as number, 10000);
}

function share(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  let total = 0;
  for (const p of ps) {
    if (p.rawValue == null || !Number.isInteger(p.rawValue) || p.rawValue <= 0) {
      bad('Each participant needs a positive integer share');
    }
    total += p.rawValue;
  }
  if (total <= 0) bad('Total shares must be positive');
  return distribute(amount, ps, (p) => p.rawValue as number, total);
}

function distribute(
  amount: number,
  ps: ParticipantInput[],
  weightOf: (p: ParticipantInput) => number,
  denom: number,
): ResolvedSplit[] {
  const rows = ps.map((p, originalIndex) => {
    const weight = weightOf(p);
    const product = amount * weight;
    return {
      userId: p.userId,
      weight,
      floor: Math.floor(product / denom),
      remainder: product % denom,
      originalIndex,
    };
  });
  let leftover = amount - rows.reduce((s, r) => s + r.floor, 0);
  const byRemainder = [...rows].sort((a, b) => b.remainder - a.remainder || a.originalIndex - b.originalIndex);
  for (let i = 0; i < byRemainder.length && leftover > 0; i++) {
    byRemainder[i].floor += 1;
    leftover--;
  }
  return rows.map((r) => ({ userId: r.userId, amountOwed: r.floor, rawValue: r.weight }));
}
