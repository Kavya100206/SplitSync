import { ApiError } from '../middleware/errorHandler';

export type SplitType = 'EQUAL' | 'UNEQUAL' | 'PERCENTAGE' | 'SHARE';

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

function bad(message: string): never {
  throw new ApiError(400, 'VALIDATION_ERROR', message);
}

export function resolveSplits({ amount, splitType, participants }: ResolveSplitsInput): ResolvedSplit[] {
  if (!Number.isInteger(amount) || amount <= 0) {
    bad('Amount must be a positive integer (cents)');
  }
  if (participants.length === 0) {
    bad('At least one participant is required');
  }
  const seen = new Set<string>();
  for (const p of participants) {
    if (!p.userId || typeof p.userId !== 'string') bad('Participant userId is required');
    if (seen.has(p.userId)) bad(`Duplicate participant ${p.userId}`);
    seen.add(p.userId);
  }

  switch (splitType) {
    case 'EQUAL':
      return resolveEqual(amount, participants);
    case 'UNEQUAL':
      return resolveUnequal(amount, participants);
    case 'PERCENTAGE':
      return resolvePercentage(amount, participants);
    case 'SHARE':
      return resolveShare(amount, participants);
    default:
      bad(`Unknown splitType: ${splitType as string}`);
  }
}

function resolveEqual(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  const n = ps.length;
  const base = Math.floor(amount / n);
  let leftover = amount - base * n;
  return ps.map((p) => {
    const extra = leftover > 0 ? 1 : 0;
    if (leftover > 0) leftover--;
    return { userId: p.userId, amountOwed: base + extra, rawValue: null };
  });
}

function resolveUnequal(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  let sum = 0;
  for (const p of ps) {
    if (p.rawValue == null || !Number.isInteger(p.rawValue) || p.rawValue < 0) {
      bad('Each participant must have a non-negative integer cent amount for UNEQUAL splits');
    }
    sum += p.rawValue;
  }
  if (sum !== amount) {
    bad(`Participant amounts must sum to ${amount}, got ${sum}`);
  }
  return ps.map((p) => ({ userId: p.userId, amountOwed: p.rawValue as number, rawValue: p.rawValue as number }));
}

function resolvePercentage(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  let sumBps = 0;
  for (const p of ps) {
    if (p.rawValue == null || !Number.isInteger(p.rawValue) || p.rawValue < 0) {
      bad('Each participant must have a non-negative integer basis-points value for PERCENTAGE splits');
    }
    sumBps += p.rawValue;
  }
  if (sumBps !== 10000) {
    bad(`Percentages must sum to 100% (10000 basis points), got ${sumBps}`);
  }
  return distributeByRemainder(amount, ps, (p) => p.rawValue as number, 10000);
}

function resolveShare(amount: number, ps: ParticipantInput[]): ResolvedSplit[] {
  let totalShares = 0;
  for (const p of ps) {
    if (p.rawValue == null || !Number.isInteger(p.rawValue) || p.rawValue <= 0) {
      bad('Each participant must have a positive integer share for SHARE splits');
    }
    totalShares += p.rawValue;
  }
  if (totalShares <= 0) {
    bad('Total shares must be positive');
  }
  return distributeByRemainder(amount, ps, (p) => p.rawValue as number, totalShares);
}

// For PERCENTAGE / SHARE: each participant gets floor(amount * weight / denominator);
// leftover cents go to the largest remainders, with participant order as tiebreak.
function distributeByRemainder(
  amount: number,
  ps: ParticipantInput[],
  weightOf: (p: ParticipantInput) => number,
  denominator: number,
): ResolvedSplit[] {
  const rows = ps.map((p, originalIndex) => {
    const weight = weightOf(p);
    const product = amount * weight;
    return {
      userId: p.userId,
      weight,
      floor: Math.floor(product / denominator),
      remainder: product % denominator,
      originalIndex,
    };
  });
  let leftover = amount - rows.reduce((s, r) => s + r.floor, 0);

  const byRemainder = [...rows].sort(
    (a, b) => b.remainder - a.remainder || a.originalIndex - b.originalIndex,
  );
  for (let i = 0; i < byRemainder.length && leftover > 0; i++) {
    byRemainder[i].floor += 1;
    leftover--;
  }

  return rows.map((r) => ({ userId: r.userId, amountOwed: r.floor, rawValue: r.weight }));
}
