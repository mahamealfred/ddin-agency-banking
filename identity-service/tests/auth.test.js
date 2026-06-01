import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

vi.mock('ioredis', () => ({
  default: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
    call: vi.fn(),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  })),
}));

vi.mock('@moola/shared', () => ({
  createResponse: (success, key, data) => ({ success, message: key, data }),
  createErrorResponse: (key, _lang, code) => ({ success: false, message: key, code }),
  i18nManager: {
    init: vi.fn().mockResolvedValue(undefined),
    middleware: () => (req, _res, next) => { req.language = 'en'; next(); },
  },
  sharedConfig: {
    init: vi.fn().mockResolvedValue({ database: null, redis: null }),
    healthCheck: vi.fn().mockResolvedValue({ database: true, redis: true }),
    shutdown: vi.fn(),
  },
  loggerConfig: { getRequestLogger: () => (_req, _res, next) => next() },
}));

vi.mock('axios');
import axios from 'axios';

vi.mock('../src/db/config.js', () => ({
  default: { authenticate: vi.fn().mockResolvedValue(true) },
}));

vi.mock('../src/models/RefreshToken.js', () => ({
  default: {
    findOne: vi.fn(),
    destroy: vi.fn(),
    create: vi.fn(),
    findOneAndDelete: vi.fn(),
  },
}));

vi.mock('../src/utils/generateToken.js', () => ({
  default: vi.fn().mockResolvedValue({
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  }),
}));

import RefreshToken from '../src/models/RefreshToken.js';
import router from '../src/routes/identity-service.js';

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use((_req, _res, next) => { _req.language = 'en'; next(); });
  app.use('/api/agency/auth', router);
  return app;
};

describe('Identity Service — /api/agency/auth/login', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when username is missing', async () => {
    const res = await request(app)
      .post('/api/agency/auth/login')
      .send({ password: 'Secret@123' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when password is missing', async () => {
    const res = await request(app)
      .post('/api/agency/auth/login')
      .send({ username: 'testuser' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when password is too short', async () => {
    const res = await request(app)
      .post('/api/agency/auth/login')
      .send({ username: 'testuser', password: 'abc' });
    expect(res.status).toBe(400);
  });

  it('returns 401 when Cyclos rejects credentials', async () => {
    axios.get.mockRejectedValueOnce({ response: { status: 401, data: {} } });

    const res = await request(app)
      .post('/api/agency/auth/login')
      .send({ username: 'testuser', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });

  it('returns 200 with tokens on valid credentials', async () => {
    axios.get.mockResolvedValueOnce({
      data: {
        id: '42',
        name: 'Test Agent',
        email: 'agent@test.com',
        customValues: [
          { internalName: 'agent_category', value: 'TCP' },
          { internalName: 'Phone_User_ID', value: '250788000000' },
        ],
      },
    });

    const res = await request(app)
      .post('/api/agency/auth/login')
      .send({ username: 'testuser', password: 'testpass' });

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('accessToken');
    expect(res.body.data).toHaveProperty('refreshToken');
    expect(res.body.data.id).toBe('42');
  });
});

describe('Identity Service — /api/agency/auth/refresh-token', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when refresh token is missing', async () => {
    const res = await request(app)
      .post('/api/agency/auth/refresh-token')
      .send({});
    expect(res.status).toBe(400);
  });

  it('returns 400 when refresh token is not found in DB', async () => {
    RefreshToken.findOne.mockResolvedValueOnce(null);

    const res = await request(app)
      .post('/api/agency/auth/refresh-token')
      .send({ refreshToken: 'invalid-token' });
    expect(res.status).toBe(400);
  });

  it('returns 401 when refresh token is expired', async () => {
    RefreshToken.findOne.mockResolvedValueOnce({
      id: 1,
      token: 'expired-token',
      expiresAt: new Date(Date.now() - 1000),
      userAuth: 'auth-string',
      userId: '42',
      name: 'Test Agent',
      username: 'testuser',
      agentCategory: 'TCP',
    });

    const res = await request(app)
      .post('/api/agency/auth/refresh-token')
      .send({ refreshToken: 'expired-token' });
    expect(res.status).toBe(401);
  });

  it('returns 200 with new tokens for a valid refresh token', async () => {
    RefreshToken.findOne.mockResolvedValueOnce({
      id: 1,
      token: 'valid-refresh-token',
      expiresAt: new Date(Date.now() + 86400000),
      userAuth: 'auth-string',
      userId: '42',
      name: 'Test Agent',
      username: 'testuser',
      agentCategory: 'TCP',
    });
    RefreshToken.destroy.mockResolvedValueOnce(1);

    const res = await request(app)
      .post('/api/agency/auth/refresh-token')
      .send({ refreshToken: 'valid-refresh-token' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken', 'mock-access-token');
    expect(res.body).toHaveProperty('refreshToken', 'mock-refresh-token');
  });
});

describe('Identity Service — /api/agency/auth/logout', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when refresh token is missing', async () => {
    const res = await request(app)
      .post('/api/agency/auth/logout')
      .send({});
    expect(res.status).toBe(400);
  });
});

describe('Identity Service — /api/agency/auth/register (client)', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/agency/auth/register')
      .send({ username: 'test' });
    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid email', async () => {
    const res = await request(app)
      .post('/api/agency/auth/register')
      .send({
        username: 'testuser',
        firstName: 'Test',
        lastName: 'User',
        email: 'not-an-email',
        password: 'Secret@123',
        phoneNumber: 250788000000,
        identity: 'ID-123456',
      });
    expect(res.status).toBe(400);
  });

  it('returns 400 for weak password', async () => {
    const res = await request(app)
      .post('/api/agency/auth/register')
      .send({
        username: 'testuser',
        firstName: 'Test',
        lastName: 'User',
        email: 'test@example.com',
        password: 'weakpass',
        phoneNumber: 250788000000,
        identity: 'ID-123456',
      });
    expect(res.status).toBe(400);
  });
});

describe('Identity Service — /api/agency/auth/agents/register', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when required agent fields are missing', async () => {
    const res = await request(app)
      .post('/api/agency/auth/agents/register')
      .send({ username: 'agentuser' });
    expect(res.status).toBe(400);
  });
});
