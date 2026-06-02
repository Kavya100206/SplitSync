import type { RequestHandler } from 'express';
import { prisma } from '../prisma';
import { ApiError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      membership?: {
        groupId: string;
        userId: string;
        role: 'OWNER' | 'MEMBER';
      };
    }
  }
}

export const requireGroupMember: RequestHandler = async (req, _res, next) => {
  try {
    if (!req.userId) {
      return next(new ApiError(401, 'UNAUTHORIZED', 'Authentication required'));
    }

    const groupId = req.params.id;
    if (!groupId) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Missing group id'));
    }

    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: req.userId } },
    });

    if (!membership) {
      const group = await prisma.group.findUnique({ where: { id: groupId } });
      if (!group) {
        return next(new ApiError(404, 'GROUP_NOT_FOUND', 'Group not found'));
      }
      return next(new ApiError(403, 'NOT_A_MEMBER', 'You are not a member of this group'));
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
