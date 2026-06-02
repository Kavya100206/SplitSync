import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { ApiError, asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';
import { requireGroupMember } from '../middleware/requireGroupMember';
import { resolveSplits, type SplitType } from '../services/splits';

const router = Router();
router.use(requireAuth);

const participantSchema = z.object({
  userId: z.string().min(1),
  rawValue: z.number().int().optional(),
});

const expenseBodySchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(255),
  amount: z.number().int().positive('Amount must be a positive integer (cents)'),
  paidById: z.string().min(1),
  splitType: z.enum(['EQUAL', 'UNEQUAL', 'PERCENTAGE', 'SHARE']),
  participants: z.array(participantSchema).min(1, 'At least one participant is required'),
});

type ExpenseBody = z.infer<typeof expenseBodySchema>;

async function ensureGroupMembers(groupId: string, userIds: string[]) {
  const members = await prisma.groupMember.findMany({
    where: { groupId, userId: { in: userIds } },
    select: { userId: true },
  });
  return new Set(members.map((m) => m.userId));
}

async function expenseDetail(expenseId: string) {
  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    include: {
      paidBy: { select: { id: true, name: true, email: true } },
      splits: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  if (!expense) throw new ApiError(404, 'EXPENSE_NOT_FOUND', 'Expense not found');
  return formatExpense(expense);
}

type RawExpense = {
  id: string;
  groupId: string;
  description: string;
  amount: number;
  splitType: SplitType;
  paidById: string;
  createdAt: Date;
  paidBy: { id: string; name: string; email: string };
  splits: Array<{
    userId: string;
    amountOwed: number;
    rawValue: number | null;
    user: { id: string; name: string; email: string };
  }>;
};

function formatExpense(e: RawExpense) {
  return {
    id: e.id,
    groupId: e.groupId,
    description: e.description,
    amount: e.amount,
    splitType: e.splitType,
    paidById: e.paidById,
    paidBy: e.paidBy,
    createdAt: e.createdAt,
    splits: e.splits.map((s) => ({
      userId: s.userId,
      amountOwed: s.amountOwed,
      rawValue: s.rawValue,
      user: s.user,
    })),
  };
}

async function validateAndResolve(groupId: string, body: ExpenseBody) {
  const userIds = Array.from(
    new Set([body.paidById, ...body.participants.map((p) => p.userId)]),
  );
  const memberSet = await ensureGroupMembers(groupId, userIds);

  if (!memberSet.has(body.paidById)) {
    throw new ApiError(400, 'PAYER_NOT_IN_GROUP', 'Payer must be a member of the group');
  }
  for (const p of body.participants) {
    if (!memberSet.has(p.userId)) {
      throw new ApiError(400, 'PARTICIPANT_NOT_IN_GROUP', `Participant ${p.userId} is not a member of the group`);
    }
  }

  return resolveSplits({
    amount: body.amount,
    splitType: body.splitType,
    participants: body.participants,
  });
}

// Membership check for routes scoped by expense id (not group id).
const requireExpenseAccess: RequestHandler = async (req, _res, next) => {
  try {
    const expense = await prisma.expense.findUnique({
      where: { id: req.params.id },
      select: { id: true, groupId: true },
    });
    if (!expense) {
      return next(new ApiError(404, 'EXPENSE_NOT_FOUND', 'Expense not found'));
    }
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: expense.groupId, userId: req.userId! } },
    });
    if (!membership) {
      return next(new ApiError(403, 'NOT_A_MEMBER', 'You are not a member of this expense’s group'));
    }
    req.membership = {
      groupId: membership.groupId,
      userId: membership.userId,
      role: membership.role,
    };
    next();
  } catch (err) {
    next(err);
  }
};

// POST /api/groups/:id/expenses
router.post(
  '/groups/:id/expenses',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const body = expenseBodySchema.parse(req.body);
    const resolved = await validateAndResolve(req.params.id, body);

    const created = await prisma.expense.create({
      data: {
        groupId: req.params.id,
        description: body.description,
        amount: body.amount,
        splitType: body.splitType,
        paidById: body.paidById,
        splits: { create: resolved.map((s) => ({ userId: s.userId, amountOwed: s.amountOwed, rawValue: s.rawValue })) },
      },
    });

    res.status(201).json(await expenseDetail(created.id));
  }),
);

// GET /api/groups/:id/expenses — list, newest first.
router.get(
  '/groups/:id/expenses',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const expenses = await prisma.expense.findMany({
      where: { groupId: req.params.id },
      orderBy: { createdAt: 'desc' },
      include: {
        paidBy: { select: { id: true, name: true, email: true } },
        splits: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    res.json(expenses.map(formatExpense));
  }),
);

// GET /api/expenses/:id
router.get(
  '/expenses/:id',
  requireExpenseAccess,
  asyncHandler(async (req, res) => {
    res.json(await expenseDetail(req.params.id));
  }),
);

// PUT /api/expenses/:id — fully replace description/amount/payer/splits.
router.put(
  '/expenses/:id',
  requireExpenseAccess,
  asyncHandler(async (req, res) => {
    const body = expenseBodySchema.parse(req.body);
    const groupId = req.membership!.groupId;
    const resolved = await validateAndResolve(groupId, body);

    await prisma.$transaction(async (tx) => {
      await tx.expenseSplit.deleteMany({ where: { expenseId: req.params.id } });
      await tx.expense.update({
        where: { id: req.params.id },
        data: {
          description: body.description,
          amount: body.amount,
          splitType: body.splitType,
          paidById: body.paidById,
        },
      });
      await tx.expenseSplit.createMany({
        data: resolved.map((s) => ({
          expenseId: req.params.id,
          userId: s.userId,
          amountOwed: s.amountOwed,
          rawValue: s.rawValue,
        })),
      });
    });

    res.json(await expenseDetail(req.params.id));
  }),
);

// DELETE /api/expenses/:id
router.delete(
  '/expenses/:id',
  requireExpenseAccess,
  asyncHandler(async (req, res) => {
    await prisma.expense.delete({ where: { id: req.params.id } });
    res.status(204).send();
  }),
);

export default router;
