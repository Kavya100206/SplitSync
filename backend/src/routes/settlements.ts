import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { ApiError, asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';
import { requireGroupMember } from '../middleware/requireGroupMember';
import { loadGroupBalances } from '../services/balances';

const router = Router();
router.use(requireAuth);

const settlementSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  amount: z.number().int().positive('Amount must be a positive integer (cents)'),
});

const userSelect = { id: true, name: true, email: true } as const;

function formatSettlement(s: {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  createdAt: Date;
  fromUser: { id: string; name: string; email: string };
  toUser: { id: string; name: string; email: string };
}) {
  return {
    id: s.id,
    groupId: s.groupId,
    fromUserId: s.fromUserId,
    toUserId: s.toUserId,
    amount: s.amount,
    createdAt: s.createdAt,
    fromUser: s.fromUser,
    toUser: s.toUser,
  };
}

// GET /api/groups/:id/balances
router.get(
  '/groups/:id/balances',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const balances = await loadGroupBalances(req.params.id);
    res.json(balances);
  }),
);

// GET /api/groups/:id/settlements — newest first.
router.get(
  '/groups/:id/settlements',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const settlements = await prisma.settlement.findMany({
      where: { groupId: req.params.id },
      orderBy: { createdAt: 'desc' },
      include: { fromUser: { select: userSelect }, toUser: { select: userSelect } },
    });
    res.json(settlements.map(formatSettlement));
  }),
);

// POST /api/groups/:id/settlements
router.post(
  '/groups/:id/settlements',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const { fromUserId, toUserId, amount } = settlementSchema.parse(req.body);

    if (fromUserId === toUserId) {
      throw new ApiError(400, 'SETTLEMENT_INVALID', 'Cannot settle with yourself');
    }

    const groupId = req.params.id;
    const memberships = await prisma.groupMember.findMany({
      where: { groupId, userId: { in: [fromUserId, toUserId] } },
      select: { userId: true },
    });
    const memberSet = new Set(memberships.map((m) => m.userId));
    if (!memberSet.has(fromUserId) || !memberSet.has(toUserId)) {
      throw new ApiError(400, 'USER_NOT_IN_GROUP', 'Both users must belong to this group');
    }

    const created = await prisma.settlement.create({
      data: { groupId, fromUserId, toUserId, amount },
      include: { fromUser: { select: userSelect }, toUser: { select: userSelect } },
    });

    res.status(201).json(formatSettlement(created));
  }),
);

export default router;
