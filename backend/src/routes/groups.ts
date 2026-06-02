import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { env } from '../env';
import { ApiError, asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';
import { requireGroupMember } from '../middleware/requireGroupMember';

const router = Router();
router.use(requireAuth);

const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120, 'Group name is too long'),
});

const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
});

function memberView(m: {
  userId: string;
  role: 'OWNER' | 'MEMBER';
  joinedAt: Date;
  user: { id: string; name: string; email: string };
}) {
  return {
    userId: m.userId,
    role: m.role,
    joinedAt: m.joinedAt,
    user: { id: m.user.id, name: m.user.name, email: m.user.email },
  };
}

async function groupDetail(groupId: string) {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { joinedAt: 'asc' },
      },
    },
  });
  if (!group) throw new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found');
  return {
    id: group.id,
    name: group.name,
    createdAt: group.createdAt,
    createdById: group.createdById,
    members: group.members.map(memberView),
  };
}

// POST /api/groups — create a new group; creator becomes OWNER + first member.
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { name } = createGroupSchema.parse(req.body);
    const userId = req.userId!;

    const group = await prisma.group.create({
      data: {
        name,
        createdById: userId,
        members: { create: { userId, role: 'OWNER' } },
      },
    });

    res.status(201).json({
      id: group.id,
      name: group.name,
      createdAt: group.createdAt,
      memberCount: 1,
      myRole: 'OWNER' as const,
    });
  }),
);

// GET /api/groups — list groups the current user is a member of.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const memberships = await prisma.groupMember.findMany({
      where: { userId: req.userId! },
      include: {
        group: {
          include: { _count: { select: { members: true } } },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    res.json(
      memberships.map((m) => ({
        id: m.group.id,
        name: m.group.name,
        createdAt: m.group.createdAt,
        memberCount: m.group._count.members,
        myRole: m.role,
      })),
    );
  }),
);

// GET /api/groups/:id — group detail with members.
router.get(
  '/:id',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    res.json(await groupDetail(req.params.id));
  }),
);

// POST /api/groups/:id/members — add an existing user to the group by email.
router.post(
  '/:id/members',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const { email } = addMemberSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'No user with that email');
    }

    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: req.params.id, userId: user.id } },
    });
    if (existing) {
      throw new ApiError(409, 'ALREADY_MEMBER', 'That user is already a member');
    }

    await prisma.groupMember.create({
      data: { groupId: req.params.id, userId: user.id, role: 'MEMBER' },
    });

    res.status(201).json(await groupDetail(req.params.id));
  }),
);

// DELETE /api/groups/:id/members/:userId — remove a member (owner or self).
router.delete(
  '/:id/members/:userId',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const targetUserId = req.params.userId;
    const isSelf = req.userId === targetUserId;
    const isOwner = req.membership!.role === 'OWNER';

    if (!isSelf && !isOwner) {
      throw new ApiError(403, 'FORBIDDEN', 'Only the owner or the member themselves can remove a member');
    }

    const target = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: req.params.id, userId: targetUserId } },
    });
    if (!target) {
      throw new ApiError(404, 'MEMBER_NOT_FOUND', 'That user is not a member of this group');
    }

    await prisma.groupMember.delete({
      where: { groupId_userId: { groupId: req.params.id, userId: targetUserId } },
    });

    res.status(204).send();
  }),
);

// POST /api/groups/:id/invites — create a shareable invite token.
router.post(
  '/:id/invites',
  requireGroupMember,
  asyncHandler(async (req, res) => {
    const invite = await prisma.invite.create({
      data: { groupId: req.params.id },
    });
    res.status(201).json({
      token: invite.token,
      url: `${env.CLIENT_ORIGIN}/invite/${invite.token}`,
    });
  }),
);

export default router;
