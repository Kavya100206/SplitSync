import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';

vi.mock('../prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    group: { create: vi.fn(), findUnique: vi.fn() },
    groupMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    invite: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  },
}));

import { prisma } from '../prisma';
import { createApp } from '../app';
import { signToken } from '../middleware/auth';

const app = createApp();

const findUser = vi.mocked(prisma.user.findUnique);
const createGroup = vi.mocked(prisma.group.create);
const findGroup = vi.mocked(prisma.group.findUnique);
const findMember = vi.mocked(prisma.groupMember.findUnique);
const listMembers = vi.mocked(prisma.groupMember.findMany);
const createMember = vi.mocked(prisma.groupMember.create);
const deleteMember = vi.mocked(prisma.groupMember.delete);
const createInvite = vi.mocked(prisma.invite.create);
const findInvite = vi.mocked(prisma.invite.findUnique);
const updateInvite = vi.mocked(prisma.invite.update);

const USER_ID = 'user_1';
const OTHER_ID = 'user_2';
const GROUP_ID = 'group_1';
const token = signToken(USER_ID);
const authed = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);

function fakeGroup(overrides: Partial<{ id: string; name: string; createdById: string }> = {}) {
  return {
    id: GROUP_ID,
    name: 'Trip to Goa',
    createdById: USER_ID,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function fakeMembership(role: 'OWNER' | 'MEMBER' = 'OWNER', userId = USER_ID) {
  return {
    id: `gm_${userId}`,
    groupId: GROUP_ID,
    userId,
    role,
    joinedAt: new Date('2026-01-01T00:00:00Z'),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/groups', () => {
  it('creates a group and makes the creator OWNER', async () => {
    createGroup.mockResolvedValueOnce(fakeGroup());

    const res = await authed(request(app).post('/api/groups').send({ name: 'Trip to Goa' }));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: GROUP_ID,
      name: 'Trip to Goa',
      memberCount: 1,
      myRole: 'OWNER',
    });
    expect(createGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Trip to Goa',
          createdById: USER_ID,
          members: { create: { userId: USER_ID, role: 'OWNER' } },
        }),
      }),
    );
  });

  it('rejects an empty name with VALIDATION_ERROR', async () => {
    const res = await authed(request(app).post('/api/groups').send({ name: '' }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires auth', async () => {
    const res = await request(app).post('/api/groups').send({ name: 'X' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('GET /api/groups/:id (requireGroupMember)', () => {
  it('returns 403 NOT_A_MEMBER when caller is not in the group', async () => {
    findMember.mockResolvedValueOnce(null);
    findGroup.mockResolvedValueOnce(fakeGroup());

    const res = await authed(request(app).get(`/api/groups/${GROUP_ID}`));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });

  it('returns 404 GROUP_NOT_FOUND when the group does not exist', async () => {
    findMember.mockResolvedValueOnce(null);
    findGroup.mockResolvedValueOnce(null);

    const res = await authed(request(app).get(`/api/groups/${GROUP_ID}`));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('GROUP_NOT_FOUND');
  });

  it('returns group detail when caller is a member', async () => {
    findMember.mockResolvedValueOnce(fakeMembership('OWNER'));
    findGroup.mockResolvedValueOnce({
      ...fakeGroup(),
      members: [
        {
          ...fakeMembership('OWNER'),
          user: { id: USER_ID, name: 'Jane', email: 'jane@example.com' },
        },
      ],
    } as never);

    const res = await authed(request(app).get(`/api/groups/${GROUP_ID}`));
    expect(res.status).toBe(200);
    expect(res.body.members).toHaveLength(1);
    expect(res.body.members[0]).toMatchObject({
      userId: USER_ID,
      role: 'OWNER',
      user: { name: 'Jane', email: 'jane@example.com' },
    });
  });
});

describe('POST /api/groups/:id/members', () => {
  it('adds an existing user by email', async () => {
    findMember
      .mockResolvedValueOnce(fakeMembership('OWNER'))   // requireGroupMember (caller)
      .mockResolvedValueOnce(null);                      // duplicate check (target)
    findUser.mockResolvedValueOnce({
      id: OTHER_ID,
      email: 'mark@example.com',
      name: 'Mark',
      passwordHash: 'x',
      createdAt: new Date(),
    });
    createMember.mockResolvedValueOnce(fakeMembership('MEMBER', OTHER_ID));
    findGroup.mockResolvedValueOnce({
      ...fakeGroup(),
      members: [
        { ...fakeMembership('OWNER'), user: { id: USER_ID, name: 'Jane', email: 'jane@example.com' } },
        { ...fakeMembership('MEMBER', OTHER_ID), user: { id: OTHER_ID, name: 'Mark', email: 'mark@example.com' } },
      ],
    } as never);

    const res = await authed(
      request(app).post(`/api/groups/${GROUP_ID}/members`).send({ email: 'mark@example.com' }),
    );

    expect(res.status).toBe(201);
    expect(res.body.members).toHaveLength(2);
  });

  it('returns 404 USER_NOT_FOUND for unknown email', async () => {
    findMember.mockResolvedValueOnce(fakeMembership('OWNER'));
    findUser.mockResolvedValueOnce(null);

    const res = await authed(
      request(app).post(`/api/groups/${GROUP_ID}/members`).send({ email: 'ghost@example.com' }),
    );
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('USER_NOT_FOUND');
  });

  it('returns 409 ALREADY_MEMBER when the user is already in the group', async () => {
    findMember
      .mockResolvedValueOnce(fakeMembership('OWNER'))
      .mockResolvedValueOnce(fakeMembership('MEMBER', OTHER_ID));
    findUser.mockResolvedValueOnce({
      id: OTHER_ID,
      email: 'mark@example.com',
      name: 'Mark',
      passwordHash: 'x',
      createdAt: new Date(),
    });

    const res = await authed(
      request(app).post(`/api/groups/${GROUP_ID}/members`).send({ email: 'mark@example.com' }),
    );
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_MEMBER');
    expect(createMember).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/groups/:id/members/:userId', () => {
  it('lets the OWNER remove another member', async () => {
    findMember
      .mockResolvedValueOnce(fakeMembership('OWNER'))                      // caller
      .mockResolvedValueOnce(fakeMembership('MEMBER', OTHER_ID));          // target
    deleteMember.mockResolvedValueOnce(fakeMembership('MEMBER', OTHER_ID));

    const res = await authed(request(app).delete(`/api/groups/${GROUP_ID}/members/${OTHER_ID}`));
    expect(res.status).toBe(204);
    expect(deleteMember).toHaveBeenCalled();
  });

  it('lets a non-owner remove themselves', async () => {
    findMember
      .mockResolvedValueOnce(fakeMembership('MEMBER'))                     // caller
      .mockResolvedValueOnce(fakeMembership('MEMBER', USER_ID));           // target (self)
    deleteMember.mockResolvedValueOnce(fakeMembership('MEMBER', USER_ID));

    const res = await authed(request(app).delete(`/api/groups/${GROUP_ID}/members/${USER_ID}`));
    expect(res.status).toBe(204);
  });

  it('blocks a non-owner from removing someone else', async () => {
    findMember.mockResolvedValueOnce(fakeMembership('MEMBER'));            // caller is MEMBER

    const res = await authed(request(app).delete(`/api/groups/${GROUP_ID}/members/${OTHER_ID}`));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(deleteMember).not.toHaveBeenCalled();
  });
});

describe('Invites', () => {
  it('creates a shareable invite with token and url', async () => {
    findMember.mockResolvedValueOnce(fakeMembership('OWNER'));
    createInvite.mockResolvedValueOnce({
      id: 'inv_1',
      groupId: GROUP_ID,
      token: 'tok_abc',
      createdAt: new Date(),
      acceptedAt: null,
    });

    const res = await authed(request(app).post(`/api/groups/${GROUP_ID}/invites`));
    expect(res.status).toBe(201);
    expect(res.body.token).toBe('tok_abc');
    expect(res.body.url).toMatch(/\/invite\/tok_abc$/);
  });

  it('accept-invite joins a non-member and is idempotent for existing members', async () => {
    // First call: not a member → join.
    findInvite.mockResolvedValueOnce({
      id: 'inv_1',
      groupId: GROUP_ID,
      token: 'tok_abc',
      createdAt: new Date(),
      acceptedAt: null,
    });
    findMember.mockResolvedValueOnce(null);
    createMember.mockResolvedValueOnce(fakeMembership('MEMBER'));
    updateInvite.mockResolvedValueOnce({} as never);
    findGroup.mockResolvedValueOnce({
      ...fakeGroup(),
      members: [
        { ...fakeMembership('MEMBER'), user: { id: USER_ID, name: 'Jane', email: 'jane@example.com' } },
      ],
    } as never);

    const join = await authed(request(app).post('/api/invites/tok_abc/accept'));
    expect(join.status).toBe(200);
    expect(join.body.group.id).toBe(GROUP_ID);
    expect(createMember).toHaveBeenCalledTimes(1);

    // Second call: already a member → no new GroupMember created, still 200.
    findInvite.mockResolvedValueOnce({
      id: 'inv_1',
      groupId: GROUP_ID,
      token: 'tok_abc',
      createdAt: new Date(),
      acceptedAt: new Date(),
    });
    findMember.mockResolvedValueOnce(fakeMembership('MEMBER'));
    findGroup.mockResolvedValueOnce({
      ...fakeGroup(),
      members: [
        { ...fakeMembership('MEMBER'), user: { id: USER_ID, name: 'Jane', email: 'jane@example.com' } },
      ],
    } as never);

    const retry = await authed(request(app).post('/api/invites/tok_abc/accept'));
    expect(retry.status).toBe(200);
    expect(createMember).toHaveBeenCalledTimes(1); // unchanged
  });

  it('returns INVITE_NOT_FOUND for an unknown token', async () => {
    findInvite.mockResolvedValueOnce(null);

    const res = await authed(request(app).post('/api/invites/bogus/accept'));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('INVITE_NOT_FOUND');
  });
});

describe('GET /api/groups', () => {
  it('returns the caller’s groups with member counts and role', async () => {
    listMembers.mockResolvedValueOnce([
      {
        ...fakeMembership('OWNER'),
        group: { ...fakeGroup(), _count: { members: 3 } },
      },
    ] as never);

    const res = await authed(request(app).get('/api/groups'));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ id: GROUP_ID, memberCount: 3, myRole: 'OWNER' });
  });
});
