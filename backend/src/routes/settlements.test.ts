import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';

vi.mock('../prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    group: { findUnique: vi.fn() },
    groupMember: { findUnique: vi.fn(), findMany: vi.fn() },
    expense: { findMany: vi.fn() },
    settlement: { create: vi.fn(), findMany: vi.fn() },
  },
}));

import { prisma } from '../prisma';
import { createApp } from '../app';
import { signToken } from '../middleware/auth';

const app = createApp();
const findMember = vi.mocked(prisma.groupMember.findUnique);
const findMembers = vi.mocked(prisma.groupMember.findMany);
const findExpenses = vi.mocked(prisma.expense.findMany);
const createSettlement = vi.mocked(prisma.settlement.create);
const findSettlements = vi.mocked(prisma.settlement.findMany);

const USER_ID = 'user_1';
const OTHER_ID = 'user_2';
const THIRD_ID = 'user_3';
const GROUP_ID = 'group_1';
const token = signToken(USER_ID);
const authed = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);

function membership(userId = USER_ID, role: 'OWNER' | 'MEMBER' = 'MEMBER') {
  return { id: `gm_${userId}`, groupId: GROUP_ID, userId, role, joinedAt: new Date() };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/groups/:id/balances', () => {
  it('returns balances computed from members + expenses + settlements', async () => {
    findMember.mockResolvedValueOnce(membership());
    // loadGroupBalances calls three queries in parallel:
    findMembers.mockResolvedValueOnce([{ userId: USER_ID } as never, { userId: OTHER_ID } as never]);
    findExpenses.mockResolvedValueOnce([
      {
        paidById: USER_ID,
        splits: [
          { userId: USER_ID, amountOwed: 5000 },
          { userId: OTHER_ID, amountOwed: 5000 },
        ],
      } as never,
    ]);
    findSettlements.mockResolvedValueOnce([]);

    const res = await authed(request(app).get(`/api/groups/${GROUP_ID}/balances`));

    expect(res.status).toBe(200);
    expect(res.body.net).toEqual([
      { userId: USER_ID, balance: 5000 },
      { userId: OTHER_ID, balance: -5000 },
    ]);
    expect(res.body.pairwise).toEqual([{ from: OTHER_ID, to: USER_ID, amount: 5000 }]);
  });

  it('requires group membership', async () => {
    findMember.mockResolvedValueOnce(null);
    vi.mocked(prisma.group.findUnique).mockResolvedValueOnce({ id: GROUP_ID } as never);

    const res = await authed(request(app).get(`/api/groups/${GROUP_ID}/balances`));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });
});

describe('POST /api/groups/:id/settlements', () => {
  it('creates a settlement when both users are in the group', async () => {
    findMember.mockResolvedValueOnce(membership());
    findMembers.mockResolvedValueOnce([
      { userId: USER_ID } as never,
      { userId: OTHER_ID } as never,
    ]);
    createSettlement.mockResolvedValueOnce({
      id: 'st_1',
      groupId: GROUP_ID,
      fromUserId: USER_ID,
      toUserId: OTHER_ID,
      amount: 1500,
      createdAt: new Date('2026-06-02T00:00:00Z'),
      fromUser: { id: USER_ID, name: 'Jane', email: 'jane@example.com' },
      toUser: { id: OTHER_ID, name: 'Mark', email: 'mark@example.com' },
    } as never);

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/settlements`)
        .send({ fromUserId: USER_ID, toUserId: OTHER_ID, amount: 1500 }),
    );

    expect(res.status).toBe(201);
    expect(res.body.amount).toBe(1500);
    expect(res.body.fromUser.name).toBe('Jane');
    expect(res.body.toUser.name).toBe('Mark');
  });

  it('rejects self-settlement with SETTLEMENT_INVALID', async () => {
    findMember.mockResolvedValueOnce(membership());

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/settlements`)
        .send({ fromUserId: USER_ID, toUserId: USER_ID, amount: 500 }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SETTLEMENT_INVALID');
  });

  it('rejects non-positive amounts with VALIDATION_ERROR', async () => {
    findMember.mockResolvedValueOnce(membership());

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/settlements`)
        .send({ fromUserId: USER_ID, toUserId: OTHER_ID, amount: 0 }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects USER_NOT_IN_GROUP when a participant is not a member', async () => {
    findMember.mockResolvedValueOnce(membership());
    findMembers.mockResolvedValueOnce([{ userId: USER_ID } as never]); // OTHER_ID missing

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/settlements`)
        .send({ fromUserId: USER_ID, toUserId: THIRD_ID, amount: 500 }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('USER_NOT_IN_GROUP');
  });
});

describe('GET /api/groups/:id/settlements', () => {
  it('returns settlements newest first with user info', async () => {
    findMember.mockResolvedValueOnce(membership());
    findSettlements.mockResolvedValueOnce([
      {
        id: 'st_1',
        groupId: GROUP_ID,
        fromUserId: OTHER_ID,
        toUserId: USER_ID,
        amount: 2500,
        createdAt: new Date('2026-06-02T00:00:00Z'),
        fromUser: { id: OTHER_ID, name: 'Mark', email: 'mark@example.com' },
        toUser: { id: USER_ID, name: 'Jane', email: 'jane@example.com' },
      },
    ] as never);

    const res = await authed(request(app).get(`/api/groups/${GROUP_ID}/settlements`));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].amount).toBe(2500);
    expect(res.body[0].fromUser.name).toBe('Mark');
  });
});
