import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../env';
import { prisma } from '../prisma';

type AuthData = { userId: string };

type JoinPayload = { expenseId: string };
type LeavePayload = { expenseId: string };
type SendPayload = { expenseId: string; content: string };
type Ack = (res: { ok: true } | { ok: false; error: string }) => void;

const MAX_CONTENT_LENGTH = 2000;

function roomFor(expenseId: string) {
  return `expense:${expenseId}`;
}

async function assertMembership(expenseId: string, userId: string) {
  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: { id: true, groupId: true },
  });
  if (!expense) throw new Error('EXPENSE_NOT_FOUND');
  const membership = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: expense.groupId, userId } },
  });
  if (!membership) throw new Error('NOT_A_MEMBER');
  return expense;
}

export function attachSockets(httpServer: HttpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN },
  });

  // Handshake auth — verify the JWT once, attach userId to socket.data.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('UNAUTHORIZED'));
    }
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId?: string };
      if (!decoded.userId) return next(new Error('UNAUTHORIZED'));
      (socket.data as AuthData).userId = decoded.userId;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = (socket.data as AuthData).userId;

    socket.on('expense:join', async (payload: JoinPayload, ack?: Ack) => {
      try {
        if (!payload?.expenseId) throw new Error('Missing expenseId');
        await assertMembership(payload.expenseId, userId);
        await socket.join(roomFor(payload.expenseId));
        ack?.({ ok: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Join failed';
        socket.emit('error', { message });
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('expense:leave', async (payload: LeavePayload) => {
      if (payload?.expenseId) {
        await socket.leave(roomFor(payload.expenseId));
      }
    });

    socket.on('message:send', async (payload: SendPayload, ack?: Ack) => {
      try {
        if (!payload?.expenseId) throw new Error('Missing expenseId');
        const content = (payload.content ?? '').trim();
        if (!content) throw new Error('Message content is required');
        if (content.length > MAX_CONTENT_LENGTH) throw new Error('Message is too long');

        await assertMembership(payload.expenseId, userId);

        // Persist first, then broadcast — so history and live state never diverge.
        const saved = await prisma.message.create({
          data: { expenseId: payload.expenseId, userId, content },
          include: { user: { select: { id: true, name: true } } },
        });

        const out = {
          id: saved.id,
          expenseId: saved.expenseId,
          userId: saved.userId,
          userName: saved.user.name,
          content: saved.content,
          createdAt: saved.createdAt,
        };

        io.to(roomFor(payload.expenseId)).emit('message:new', out);
        ack?.({ ok: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Send failed';
        socket.emit('error', { message });
        ack?.({ ok: false, error: message });
      }
    });
  });

  return io;
}
