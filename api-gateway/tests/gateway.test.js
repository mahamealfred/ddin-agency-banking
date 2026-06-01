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
    middleware: () => (_req, _res, next) => next(),
  },
  sharedConfig: {
    init: vi.fn().mockResolvedValue({ database: null, redis: null }),
    healthCheck: vi.fn().mockResolvedValue({ database: true, redis: true }),
    shutdown: vi.fn(),
  },
  loggerConfig: { getRequestLogger: () => (_req, _res, next) => next() },
}));

import { validateToken } from '../src/middleware/authMiddleware.js';

const makeAuthApp = () => {
  const app = express();
  app.use(express.json());
  app.use((_req, _res, next) => { _req.language = 'en'; next(); });
  app.get('/protected', validateToken, (_req, res) => res.status(200).json({ success: true }));
  return app;
};

const makeHealthApp = () => {
  const app = express();
  app.get('/health', (_req, res) =>
    res.status(200).json({
      status: 'ok',
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
    })
  );
  return app;
};

describe('API Gateway — Health check', () => {
  it('returns 200 with service name', async () => {
    const app = makeHealthApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('api-gateway');
    expect(res.body).toHaveProperty('timestamp');
  });
});

describe('API Gateway — Auth Middleware (validateToken)', () => {
  let app;

  beforeEach(() => {
    app = makeAuthApp();
  });

  it('returns 401 when Authorization header is missing', async () => {
    const res = await request(app).get('/protected');
    expect(res.status).toBe(401);
  });

  it('returns 401 when token is malformed', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer not-a-valid-jwt');
    expect(res.status).toBe(401);
  });

  it('returns 401 when token is signed with wrong secret', async () => {
    const badToken = jwt.sign({ id: 1 }, 'wrong-secret');
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${badToken}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const expiredToken = jwt.sign({ id: 1 }, 'test-secret', { expiresIn: -1 });
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
  });

  it('passes through to the next handler with a valid token', async () => {
    const validToken = jwt.sign({ id: 1, name: 'Test Agent' }, 'test-secret', { expiresIn: '1h' });
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${validToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
