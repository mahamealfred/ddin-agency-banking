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

vi.mock('axios');
import axios from 'axios';

vi.mock('../src/service/clientMomoTopUpService.js', () => ({
  clientMomoTopUpService: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../src/service/trustAccountToAgentFloat.js', () => ({
  default: vi.fn().mockResolvedValue(undefined),
}));

import router from '../src/routes/account-service.js';

const validToken = jwt.sign(
  { id: '1', name: 'Test Agent', userAuth: 'dXNlcjpwYXNz', username: 'testuser' },
  'test-secret'
);

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use((_req, _res, next) => { _req.language = 'en'; next(); });
  app.use('/', router);
  return app;
};

describe('Account Service — GET /main/balance', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app).get('/main/balance');
    expect(res.status).toBe(401);
  });

  it('returns 200 with balance data for a valid token', async () => {
    axios.get.mockResolvedValueOnce({
      status: 200,
      data: { availableBalance: 50000, currency: 'RWF' },
    });

    const res = await request(app)
      .get('/main/balance')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
  });
});

describe('Account Service — GET /all/accounts/info/balance', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app).get('/all/accounts/info/balance');
    expect(res.status).toBe(401);
  });

  it('returns 200 with accounts list for a valid token', async () => {
    axios.get.mockResolvedValueOnce({
      status: 200,
      data: [
        {
          account: { id: '1', type: { name: 'Agent Float A/C', currency: { name: 'RWF', symbol: 'Rwf' } } },
          status: { balance: 10000, formattedBalance: '10,000 Rwf', availableBalance: 10000, formattedAvailableBalance: '10,000 Rwf', reservedAmount: 0, formattedReservedAmount: '0 Rwf' },
        },
      ],
    });

    const res = await request(app)
      .get('/all/accounts/info/balance')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accounts');
    expect(Array.isArray(res.body.accounts)).toBe(true);
  });
});

describe('Account Service — GET /main/account/history', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app).get('/main/account/history');
    expect(res.status).toBe(401);
  });

  it('returns 200 with transaction history for a valid token', async () => {
    axios.get.mockResolvedValueOnce({
      status: 200,
      data: {
        elements: [
          {
            id: 'txn-001',
            date: '2026-01-01T10:00:00Z',
            formattedDate: '01/01/2026',
            processDate: '2026-01-01T10:00:00Z',
            formattedProcessDate: '01/01/2026',
            amount: 5000,
            formattedAmount: '5,000 Rwf',
            description: 'Test payment',
            member: null,
            transferType: { id: '70', name: 'Electricity Payment' },
            customValues: [
              { internalName: 'net_amount', value: '4800' },
              { internalName: 'trans_id', value: 'TRX001' },
            ],
          },
        ],
      },
    });

    const res = await request(app)
      .get('/main/account/history')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
  });
});

describe('Account Service — POST /agent/float', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app)
      .post('/agent/float')
      .send({ agentId: '10', amount: 5000 });
    expect(res.status).toBe(401);
  });

  it('returns 400 when agentId is missing', async () => {
    const res = await request(app)
      .post('/agent/float')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ amount: 5000 });
    expect(res.status).toBe(400);
  });

  it('returns 400 when amount is missing', async () => {
    const res = await request(app)
      .post('/agent/float')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ agentId: '10' });
    expect(res.status).toBe(400);
  });

  it('returns 200 when float is given successfully', async () => {
    axios.post.mockResolvedValueOnce({ status: 200, data: { id: 'txn-float-001' } });

    const res = await request(app)
      .post('/agent/float')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ agentId: '10', amount: 10000, currencySymbol: 'Rwf', description: 'Float top-up' });

    expect(res.status).toBe(200);
  });
});

describe('Account Service — POST /self-serve/withdrawals/commissions', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app)
      .post('/self-serve/withdrawals/commissions')
      .send({ amount: 10000 });
    expect(res.status).toBe(401);
  });

  it('returns 400 when amount is below minimum (5000)', async () => {
    const res = await request(app)
      .post('/self-serve/withdrawals/commissions')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ amount: 1000 });
    expect(res.status).toBe(400);
  });

  it('returns 400 when amount is missing', async () => {
    const res = await request(app)
      .post('/self-serve/withdrawals/commissions')
      .set('Authorization', `Bearer ${validToken}`)
      .send({});
    expect(res.status).toBe(400);
  });
});
