import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { ApiError, asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const querySchema = z.object({
  limit: z.coerce.number().int().positive().max(200).optional(),
  before: z.string().datetime().optional(),
});

// GET /api/expenses/:id/messages — paginated history, newest last.
router.get(
  '/expenses/:id/messages',
  asyncHandler(async (req, res) => {
    const { limit = 50, before } = querySchema.parse(req.query);

    const expense = await prisma.expense.findUnique({
      where: { id: req.params.id },
      select: { id: true, groupId: true },
    });
    if (!expense) {
      throw new ApiError(404, 'EXPENSE_NOT_FOUND', 'Expense not found');
    }

    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: expense.groupId, userId: req.userId! } },
    });
    if (!membership) {
      throw new ApiError(403, 'NOT_A_MEMBER', 'You are not a member of this expense’s group');
    }

    // Fetch in descending order (so `take` + `before` give us the latest page),
    // then reverse to ascending (newest last) per §10.
    const messages = await prisma.message.findMany({
      where: {
        expenseId: req.params.id,
        ...(before ? { createdAt: { lt: new Date(before) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { user: { select: { id: true, name: true } } },
    });

    res.json(
      messages
        .slice()
        .reverse()
        .map((m) => ({
          id: m.id,
          expenseId: m.expenseId,
          userId: m.userId,
          userName: m.user.name,
          content: m.content,
          createdAt: m.createdAt,
        })),
    );
  }),
);

export default router;
