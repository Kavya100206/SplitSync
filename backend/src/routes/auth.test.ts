import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';

vi.mock('../prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

import { prisma } from '../prisma';
import { createApp } from '../app';

const app = createApp();

const findUnique = vi.mocked(prisma.user.findUnique);
const create = vi.mocked(prisma.user.create);

function fakeUser(overrides: Partial<{ id: string; email: string; name: string; passwordHash: string }> = {}) {
  return {
    id: 'user_1',
    email: 'jane@example.com',
    name: 'Jane',
    passwordHash: 'hash',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/auth/register', () => {
  it('creates a user and returns a token', async () => {
    findUnique.mockResolvedValueOnce(null);
    create.mockResolvedValueOnce(fakeUser());

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jane', email: 'jane@example.com', password: 'longenough' });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({
      id: 'user_1',
      email: 'jane@example.com',
      name: 'Jane',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects short passwords with VALIDATION_ERROR', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jane', email: 'jane@example.com', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(create).not.toHaveBeenCalled();
  });

  it('returns EMAIL_ALREADY_EXISTS when email is taken', async () => {
    findUnique.mockResolvedValueOnce(fakeUser());

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jane', email: 'jane@example.com', password: 'longenough' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    expect(create).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for valid credentials', async () => {
    const passwordHash = await bcrypt.hash('longenough', 4);
    findUnique.mockResolvedValueOnce(fakeUser({ passwordHash }));

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'jane@example.com', password: 'longenough' });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe('jane@example.com');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('returns INVALID_CREDENTIALS for wrong password', async () => {
    const passwordHash = await bcrypt.hash('rightpassword', 4);
    findUnique.mockResolvedValueOnce(fakeUser({ passwordHash }));

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'jane@example.com', password: 'wrongpassword' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns INVALID_CREDENTIALS when user does not exist', async () => {
    findUnique.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'longenough' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('GET /api/auth/me', () => {
  it('returns 401 UNAUTHORIZED without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 UNAUTHORIZED with an invalid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns the current user with a valid token', async () => {
    // Register flow gives us a valid token end-to-end.
    findUnique.mockResolvedValueOnce(null);
    create.mockResolvedValueOnce(fakeUser());
    const register = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jane', email: 'jane@example.com', password: 'longenough' });
    const token = register.body.token as string;

    findUnique.mockResolvedValueOnce(fakeUser());
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe('user_1');
    expect(res.body.user.passwordHash).toBeUndefined();
  });
});
