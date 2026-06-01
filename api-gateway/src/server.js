import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import proxy from "express-http-proxy";
import errorHandler from "./middleware/errorHandler.js";
import { validateToken } from "./middleware/authMiddleware.js";
import { i18nManager, sharedConfig, loggerConfig } from "@moola/shared";
import swaggerUi from "swagger-ui-express";
import swaggerDocument from "./docs/openapi.js";

dotenv.config();

const { database, redis, logger, config } = await sharedConfig.init({
  serviceName: 'api-gateway',
  enableDatabase: false,
  enableRedis: true
});

await i18nManager.init();

const app = express();
const PORT = config.server.port || process.env.PORT || 4000;

app.use(helmet());
app.use(cors({
  origin: config.server.corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Language', 'Accept-Language'],
  exposedHeaders: ['X-Language']
}));
app.use(express.json({ limit: config.server.bodyLimit }));

app.use(loggerConfig.getRequestLogger());
app.use(i18nManager.middleware());

app.use((req, res, next) => {
  req.headers['x-language'] = req.language;
  next();
});

const rateLimitConfig = config.rateLimit;
const ratelimitOptions = rateLimit({
  windowMs: rateLimitConfig.windowMs,
  max: rateLimitConfig.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({ success: false, message: "Too many requests" });
  },
  store: new RedisStore({
    sendCommand: (...args) => redis.call(...args),
  }),
});

app.use(ratelimitOptions);

app.get('/openapi.json', (req, res) => {
  res.json(swaggerDocument);
});
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

const proxyOptions = {
  proxyReqPathResolver: (req) => {
    return req.originalUrl.replace(/^\/v1/, "/api");
  },
  proxyErrorHandler: (err, res, next) => {
    logger.error(`Proxy error: ${err.message}`);
    res.status(500).json({
      message: `Internal server error`,
      error: err.message,
    });
  },
};

const forwardLanguage = (proxyReqOpts, srcReq) => {
  if (srcReq.language) {
    proxyReqOpts.headers["x-language"] = srcReq.language;
  }
};

const forwardBearerToken = (proxyReqOpts, srcReq) => {
  const bearerToken = srcReq.headers["authorization"];
  if (bearerToken) {
    proxyReqOpts.headers["Authorization"] = bearerToken;
  }
};

const forwardApiHeaders = (proxyReqOpts, srcReq) => {
  ["x-api-key", "authorization", "x-signature"].forEach(header => {
    if (srcReq.headers[header]) {
      proxyReqOpts.headers[header] = srcReq.headers[header];
    }
  });
};

app.use(
  "/v1/agency/auth",
  proxy(process.env.IDENTITY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Identity service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agency/accounts",
  validateToken,
  proxy(process.env.ACCOUNT_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardBearerToken(proxyReqOpts, srcReq);
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Account service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/clients/payment",
  validateToken,
  proxy(process.env.CLIENT_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardBearerToken(proxyReqOpts, srcReq);
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Client service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/clients/validation",
  proxy(process.env.CLIENT_SERVICE_URL, proxyOptions)
);

app.use(
  "/v1/thirdparty/urubutopay",
  proxy(process.env.URUBUTOPAY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardApiHeaders(proxyReqOpts, srcReq);
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Urubuto Pay service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/collection",
  proxy(process.env.DATACOLLECTION_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardApiHeaders(proxyReqOpts, srcReq);
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Data Collection service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/thirdparty/collection",
  proxy(process.env.MOMOCOLLECTION_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardApiHeaders(proxyReqOpts, srcReq);
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Momo Collection service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/thirdparty/service-fee",
  proxy(process.env.MOMOCOLLECTION_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardApiHeaders(proxyReqOpts, srcReq);
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Momo Collection service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agency",
  proxy(process.env.AGENCY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Agency service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agency/thirdpartyagency/services/execute",
  validateToken,
  proxy(process.env.AGENCY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Agency service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agency/thirdpartyagency/services/transactions/history",
  validateToken,
  proxy(process.env.AGENCY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Agency service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agencytest/thirdpartyagency/services/execute",
  validateToken,
  proxy(process.env.TEST_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Test service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agencytest/thirdpartyagency/services/transactions/history",
  validateToken,
  proxy(process.env.TEST_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      forwardLanguage(proxyReqOpts, srcReq);
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response received from Test service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
  })
);

app.use(
  "/v1/agencytest",
  proxy(process.env.TEST_SERVICE_URL, proxyOptions)
);

app.get('/health', async (req, res) => {
  try {
    const health = await sharedConfig.healthCheck();
    res.json({
      status: 'ok',
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
      ...health
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      service: 'api-gateway',
      error: error.message
    });
  }
});

app.use(errorHandler);

const gracefulShutdown = async () => {
  logger.info('Received shutdown signal, closing API Gateway gracefully...');

  try {
    await sharedConfig.shutdown();
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

app.listen(PORT, () => {
  logger.info(`API Gateway running on port ${PORT}`);
  logger.info(`Environment: ${config.server.env}`);
  logger.info(`CORS Origin: ${config.server.corsOrigin}`);
  logger.info(`Services: ${JSON.stringify(config.services)}`);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection:', reason?.message || reason);
});
