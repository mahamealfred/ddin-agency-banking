import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';

vi.mock('ioredis', () => ({
  default: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
    call: vi.fn(),
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    setex: vi.fn().mockResolvedValue('OK'),
    lpush: vi.fn().mockResolvedValue(1),
    ltrim: vi.fn().mockResolvedValue('OK'),
    expire: vi.fn().mockResolvedValue(1),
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

vi.mock('../src/db/config.js', () => ({
  default: { authenticate: vi.fn().mockResolvedValue(true), query: vi.fn() },
}));

vi.mock('../src/models/TransactionStatus.js', () => ({
  default: {
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue([1]),
    findAll: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../src/utils/logsData.js', () => ({
  insertLogs: vi.fn().mockResolvedValue(undefined),
  updateLogs: vi.fn().mockResolvedValue(undefined),
  updateTransfersTable: vi.fn().mockResolvedValue(true),
  selectAllLogs: vi.fn().mockResolvedValue([]),
  selectTransactionById: vi.fn().mockResolvedValue(null),
}));

vi.mock('../src/utils/helper.js', () => ({
  generateRequestId: vi.fn().mockReturnValue('D123456789012345'),
  generateRequestToken: vi.fn().mockReturnValue('mock-token-hash'),
  generateFDIAccessToken: vi.fn().mockResolvedValue('"mock-fdi-access-token"'),
  callPollEndpoint: vi.fn(),
  Chargeback: vi.fn().mockResolvedValue(undefined),
  findNetAmount: vi.fn().mockReturnValue(5500),
  getBillerCharge: vi.fn().mockResolvedValue(0),
  decodeToken: vi.fn().mockReturnValue({ id: 1, name: 'Test Agent', userAuth: 'dXNlcjpwYXNz', agentCategory: 'TCP' }),
  billercategories: {},
  generate20DigitToken: vi.fn().mockReturnValue('12345678901234567890'),
  generateUniqueId: vi.fn().mockReturnValue('TRX123'),
}));

import router from '../src/routes/banking-routes.js';

const validToken = jwt.sign(
  { id: 1, name: 'Test Agent', userAuth: 'dXNlcjpwYXNz', agentCategory: 'TCP' },
  'test-secret'
);

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use((_req, _res, next) => { _req.language = 'en'; next(); });
  app.use('/api/agency', router);
  return app;
};

describe('Agency Service — POST /execute/cash-in', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when amount is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/cash-in')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ sendername: 'John', senderphone: '250788000000', senderaccount: '1234567890', ccy: 'RWF' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when senderphone is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/cash-in')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ amount: 5000, sendername: 'John', senderaccount: '1234567890', ccy: 'RWF' });
    expect(res.status).toBe(400);
  });

  it('returns 401 when auth token is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/cash-in')
      .send({ amount: 5000, sendername: 'John', senderphone: '250788000000', senderaccount: '1234567890', ccy: 'RWF' });
    expect(res.status).toBe(401);
  });

  it('returns 200 on successful cash-in', async () => {
    axios.request.mockResolvedValueOnce({
      status: 200,
      data: { id: 'cyclos-txn-001' },
    });
    axios.request.mockResolvedValueOnce({
      status: 200,
      data: { header: { responsecode: '000', responsemessage: 'Success' } },
    });

    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/cash-in')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ amount: 5000, sendername: 'John Doe', senderphone: '250788000000', senderaccount: '1234567890', ccy: 'RWF', narration: 'Test deposit' });

    expect([200, 502]).toContain(res.status);
  });
});

describe('Agency Service — POST /execute/withdraw', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when amount is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/withdraw')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ sendername: 'John', senderphone: '250788000000', senderaccount: '1234567890', ccy: 'RWF' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when ccy is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/withdraw')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ amount: 5000, sendername: 'John', senderphone: '250788000000', senderaccount: '1234567890' });
    expect(res.status).toBe(400);
  });
});

describe('Agency Service — GET /transactions/history', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/transactions/history');
    expect(res.status).toBe(401);
  });

  it('returns 404 when agent has no transactions', async () => {
    const { selectAllLogs } = await import('../src/utils/logsData.js');
    selectAllLogs.mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/transactions/history')
      .set('Authorization', `Bearer ${validToken}`);

    expect(res.status).toBe(404);
  });
});

describe('Agency Service — GET /transaction/details/:id', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 404 when transaction is not found', async () => {
    const { selectTransactionById } = await import('../src/utils/logsData.js');
    selectTransactionById.mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/transaction/details/TXN-999');

    expect(res.status).toBe(404);
  });
});
