import { Router } from 'express';
import { prisma } from '../prisma';
import { ApiError, asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// POST /api/invites/:token/accept — current user joins the group the invite points to.
// Idempotent: returns the group whether the user was already a member or just joined.
router.post(
  '/:token/accept',
  asyncHandler(async (req, res) => {
    const { token } = req.params;
    const userId = req.userId!;

    const invite = await prisma.invite.findUnique({ where: { token } });
    if (!invite) {
      throw new ApiError(404, 'INVITE_NOT_FOUND', 'This invite link is not valid');
    }

    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: invite.groupId, userId } },
    });

    if (!existing) {
      await prisma.groupMember.create({
        data: { groupId: invite.groupId, userId, role: 'MEMBER' },
      });
    }

    if (!invite.acceptedAt) {
      await prisma.invite.update({
        where: { token },
        data: { acceptedAt: new Date() },
      });
    }

    const group = await prisma.group.findUnique({
      where: { id: invite.groupId },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!group) {
      throw new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found');
    }

    res.json({
      group: {
        id: group.id,
        name: group.name,
        createdAt: group.createdAt,
        createdById: group.createdById,
        members: group.members.map((m) => ({
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          user: { id: m.user.id, name: m.user.name, email: m.user.email },
        })),
      },
    });
  }),
);

export default router;
