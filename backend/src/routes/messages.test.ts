import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';

vi.mock('../prisma', () => ({
  prisma: {
    expense: { findUnique: vi.fn() },
    groupMember: { findUnique: vi.fn() },
    message: { findMany: vi.fn() },
  },
}));

import { prisma } from '../prisma';
import { createApp } from '../app';
import { signToken } from '../middleware/auth';

const app = createApp();
const findExpense = vi.mocked(prisma.expense.findUnique);
const findMember = vi.mocked(prisma.groupMember.findUnique);
const findMessages = vi.mocked(prisma.message.findMany);

const USER_ID = 'user_1';
const EXPENSE_ID = 'exp_1';
const GROUP_ID = 'group_1';
const token = signToken(USER_ID);
const authed = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/expenses/:id/messages', () => {
  it('returns history newest-last for a member', async () => {
    findExpense.mockResolvedValueOnce({ id: EXPENSE_ID, groupId: GROUP_ID } as never);
    findMember.mockResolvedValueOnce({
      groupId: GROUP_ID,
      userId: USER_ID,
      role: 'MEMBER',
    } as never);
    // Prisma returns desc; the route reverses to asc.
    findMessages.mockResolvedValueOnce([
      {
        id: 'm2',
        expenseId: EXPENSE_ID,
        userId: USER_ID,
        content: 'second',
        createdAt: new Date('2026-06-02T01:00:00Z'),
        user: { id: USER_ID, name: 'Jane' },
      },
      {
        id: 'm1',
        expenseId: EXPENSE_ID,
        userId: USER_ID,
        content: 'first',
        createdAt: new Date('2026-06-02T00:00:00Z'),
        user: { id: USER_ID, name: 'Jane' },
      },
    ] as never);

    const res = await authed(request(app).get(`/api/expenses/${EXPENSE_ID}/messages`));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].id).toBe('m1');
    expect(res.body[1].id).toBe('m2');
    expect(res.body[0].userName).toBe('Jane');
  });

  it('returns 404 EXPENSE_NOT_FOUND when the expense does not exist', async () => {
    findExpense.mockResolvedValueOnce(null);

    const res = await authed(request(app).get(`/api/expenses/${EXPENSE_ID}/messages`));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('EXPENSE_NOT_FOUND');
  });

  it('returns 403 NOT_A_MEMBER when caller is not in the expense’s group', async () => {
    findExpense.mockResolvedValueOnce({ id: EXPENSE_ID, groupId: GROUP_ID } as never);
    findMember.mockResolvedValueOnce(null);

    const res = await authed(request(app).get(`/api/expenses/${EXPENSE_ID}/messages`));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });
});
