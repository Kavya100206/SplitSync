import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';

vi.mock('../prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    group: { findUnique: vi.fn() },
    groupMember: { findUnique: vi.fn(), findMany: vi.fn() },
    expense: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    expenseSplit: { deleteMany: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import { prisma } from '../prisma';
import { createApp } from '../app';
import { signToken } from '../middleware/auth';

const app = createApp();

const findMember = vi.mocked(prisma.groupMember.findUnique);
const findMembers = vi.mocked(prisma.groupMember.findMany);
const createExpense = vi.mocked(prisma.expense.create);
const findExpense = vi.mocked(prisma.expense.findUnique);
const deleteExpense = vi.mocked(prisma.expense.delete);

const USER_ID = 'user_1';
const OTHER_ID = 'user_2';
const THIRD_ID = 'user_3';
const GROUP_ID = 'group_1';
const EXPENSE_ID = 'exp_1';

const token = signToken(USER_ID);
const authed = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);

function membership(userId = USER_ID, role: 'OWNER' | 'MEMBER' = 'MEMBER') {
  return { id: `gm_${userId}`, groupId: GROUP_ID, userId, role, joinedAt: new Date() };
}

function fakeFullExpense(splits: Array<{ userId: string; amountOwed: number; rawValue: number | null }>) {
  return {
    id: EXPENSE_ID,
    groupId: GROUP_ID,
    description: 'Dinner',
    amount: 1000,
    splitType: 'EQUAL' as const,
    paidById: USER_ID,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    paidBy: { id: USER_ID, name: 'Jane', email: 'jane@example.com' },
    splits: splits.map((s) => ({
      ...s,
      user: { id: s.userId, name: `User ${s.userId}`, email: `${s.userId}@example.com` },
    })),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/groups/:id/expenses', () => {
  it('creates an expense with resolved EQUAL splits', async () => {
    // requireGroupMember check
    findMember.mockResolvedValueOnce(membership());
    // ensureGroupMembers — paidBy + 2 participants all in the group
    findMembers.mockResolvedValueOnce([
      { userId: USER_ID } as never,
      { userId: OTHER_ID } as never,
    ]);
    // create returns the row; we fetch detail right after
    createExpense.mockResolvedValueOnce({ id: EXPENSE_ID } as never);
    findExpense.mockResolvedValueOnce(
      fakeFullExpense([
        { userId: USER_ID, amountOwed: 500, rawValue: null },
        { userId: OTHER_ID, amountOwed: 500, rawValue: null },
      ]) as never,
    );

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/expenses`)
        .send({
          description: 'Dinner',
          amount: 1000,
          paidById: USER_ID,
          splitType: 'EQUAL',
          participants: [{ userId: USER_ID }, { userId: OTHER_ID }],
        }),
    );

    expect(res.status).toBe(201);
    expect(res.body.amount).toBe(1000);
    expect(res.body.splits).toHaveLength(2);
    expect(res.body.splits.reduce((s: number, x: { amountOwed: number }) => s + x.amountOwed, 0)).toBe(1000);
    expect(createExpense).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          splitType: 'EQUAL',
          splits: { create: expect.arrayContaining([expect.objectContaining({ amountOwed: 500 })]) },
        }),
      }),
    );
  });

  it('rejects payer not in group', async () => {
    findMember.mockResolvedValueOnce(membership());
    findMembers.mockResolvedValueOnce([
      { userId: USER_ID } as never,
      // OTHER_ID omitted — not a member
    ]);

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/expenses`)
        .send({
          description: 'Dinner',
          amount: 1000,
          paidById: OTHER_ID, // not in the group
          splitType: 'EQUAL',
          participants: [{ userId: USER_ID }],
        }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PAYER_NOT_IN_GROUP');
  });

  it('rejects a participant not in group', async () => {
    findMember.mockResolvedValueOnce(membership());
    findMembers.mockResolvedValueOnce([{ userId: USER_ID } as never]);

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/expenses`)
        .send({
          description: 'Dinner',
          amount: 1000,
          paidById: USER_ID,
          splitType: 'EQUAL',
          participants: [{ userId: USER_ID }, { userId: THIRD_ID }], // THIRD not in group
        }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PARTICIPANT_NOT_IN_GROUP');
  });

  it('returns VALIDATION_ERROR when UNEQUAL splits do not sum to the total', async () => {
    findMember.mockResolvedValueOnce(membership());
    findMembers.mockResolvedValueOnce([
      { userId: USER_ID } as never,
      { userId: OTHER_ID } as never,
    ]);

    const res = await authed(
      request(app)
        .post(`/api/groups/${GROUP_ID}/expenses`)
        .send({
          description: 'Dinner',
          amount: 1000,
          paidById: USER_ID,
          splitType: 'UNEQUAL',
          participants: [
            { userId: USER_ID, rawValue: 500 },
            { userId: OTHER_ID, rawValue: 400 },
          ],
        }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires group membership (403 NOT_A_MEMBER)', async () => {
    findMember.mockResolvedValueOnce(null);
    vi.mocked(prisma.group.findUnique).mockResolvedValueOnce({ id: GROUP_ID } as never);

    const res = await authed(
      request(app).post(`/api/groups/${GROUP_ID}/expenses`).send({
        description: 'Dinner',
        amount: 1000,
        paidById: USER_ID,
        splitType: 'EQUAL',
        participants: [{ userId: USER_ID }],
      }),
    );

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });
});

describe('GET /api/expenses/:id (requireExpenseAccess)', () => {
  it('returns 404 EXPENSE_NOT_FOUND when the expense does not exist', async () => {
    findExpense.mockResolvedValueOnce(null);

    const res = await authed(request(app).get(`/api/expenses/${EXPENSE_ID}`));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('EXPENSE_NOT_FOUND');
  });

  it('returns 403 NOT_A_MEMBER when caller is not in the expense’s group', async () => {
    findExpense.mockResolvedValueOnce({ id: EXPENSE_ID, groupId: GROUP_ID } as never);
    findMember.mockResolvedValueOnce(null);

    const res = await authed(request(app).get(`/api/expenses/${EXPENSE_ID}`));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });

  it('returns the expense detail for a member', async () => {
    findExpense.mockResolvedValueOnce({ id: EXPENSE_ID, groupId: GROUP_ID } as never);
    findMember.mockResolvedValueOnce(membership());
    findExpense.mockResolvedValueOnce(
      fakeFullExpense([
        { userId: USER_ID, amountOwed: 500, rawValue: null },
        { userId: OTHER_ID, amountOwed: 500, rawValue: null },
      ]) as never,
    );

    const res = await authed(request(app).get(`/api/expenses/${EXPENSE_ID}`));
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(EXPENSE_ID);
    expect(res.body.splits).toHaveLength(2);
  });
});

describe('DELETE /api/expenses/:id', () => {
  it('deletes an expense the caller has access to', async () => {
    findExpense.mockResolvedValueOnce({ id: EXPENSE_ID, groupId: GROUP_ID } as never);
    findMember.mockResolvedValueOnce(membership());
    deleteExpense.mockResolvedValueOnce({ id: EXPENSE_ID } as never);

    const res = await authed(request(app).delete(`/api/expenses/${EXPENSE_ID}`));
    expect(res.status).toBe(204);
    expect(deleteExpense).toHaveBeenCalledWith({ where: { id: EXPENSE_ID } });
  });
});
