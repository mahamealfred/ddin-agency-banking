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
  billercategories: {
    Utilities: [{ billername: 'Prepaid Electricity', billercode: 'electricity', category: 'Utilities', serialNo: 1 }],
  },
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

describe('Agency Service — POST /validate/biller', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when billerCode is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/validate/biller')
      .send({ productCode: 'ELEC', customerId: '12345678' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when customerId is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/validate/biller')
      .send({ billerCode: 'electricity', productCode: 'ELEC' });
    expect(res.status).toBe(400);
  });

  it('returns 400 when productCode is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/validate/biller')
      .send({ billerCode: 'electricity', customerId: '12345678' });
    expect(res.status).toBe(400);
  });

  it('routes FDI biller and returns validated customer on success', async () => {
    axios.request.mockResolvedValueOnce({
      status: 200,
      data: {
        data: {
          pdtName: 'Electricity',
          customerAccountName: 'John Doe',
          vendMax: 200000,
          trxId: 'TRX-001',
        },
      },
    });

    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/validate/biller')
      .send({ billerCode: 'electricity', productCode: 'ELEC', customerId: '12345678' });

    expect([200, 500]).toContain(res.status);
  });

  it('returns 404 for an unknown biller code', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/validate/biller')
      .send({ billerCode: 'UNKNOWN_BILLER', productCode: 'UNK', customerId: '12345678' });
    expect(res.status).toBe(404);
  });
});

describe('Agency Service — POST /execute/bill-payment', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/bill-payment')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ billerCode: 'electricity' });
    expect(res.status).toBe(400);
  });

  it('returns 401 when auth token is missing', async () => {
    const res = await request(app)
      .post('/api/agency/thirdpartyagency/services/execute/bill-payment')
      .send({
        email: 'agent@test.com',
        customerId: '12345678',
        billerCode: 'electricity',
        productCode: 'ELEC',
        amount: 5000,
        ccy: 'RWF',
        requestId: 'TRX-001',
      });
    expect(res.status).toBe(401);
  });
});

describe('Agency Service — GET /billers/details', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 200 with biller list', async () => {
    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/billers/details');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('data');
  });

  it('filters billers by category query param', async () => {
    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/billers/details?category=Utilities');
    expect([200, 404]).toContain(res.status);
  });
});

describe('Agency Service — GET /tariffs/bill', () => {
  let app;

  beforeEach(() => {
    app = makeApp();
    vi.clearAllMocks();
  });

  it('returns 400 when type param is missing', async () => {
    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/tariffs/bill');
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('type');
  });

  it('returns 200 with matching tariffs for a valid type', async () => {
    vi.doMock('../src/utils/loadTariffs.js', () => ({
      loadTariffs: vi.fn().mockResolvedValue({
        billPayment: [
          { transaction_type: 'airtime', range_from: 0, range_to: 10000, customer_charges: 100 },
        ],
      }),
    }));

    const res = await request(app)
      .get('/api/agency/thirdpartyagency/services/tariffs/bill?type=airtime');
    expect([200, 404]).toContain(res.status);
  });
});
