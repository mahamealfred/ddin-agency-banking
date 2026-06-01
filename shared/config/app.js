import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, "..", "..");

const parseCorsOrigin = (corsOriginValue) => {
  if (!corsOriginValue || corsOriginValue.trim() === "") {
    return "*";
  }

  const normalized = corsOriginValue.trim();
  if (normalized === "*") {
    return "*";
  }

  const origins = normalized
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length <= 1 ? origins[0] : origins;
};

const explicitEnvPath = process.env.ENV_FILE
  ? path.isAbsolute(process.env.ENV_FILE)
    ? process.env.ENV_FILE
    : path.resolve(process.cwd(), process.env.ENV_FILE)
  : null;

const sharedEnvPath = path.join(workspaceRoot, ".env");
const serviceEnvPath = path.join(process.cwd(), ".env");

if (explicitEnvPath && fs.existsSync(explicitEnvPath)) {
  dotenv.config({ path: explicitEnvPath });
} else {
  if (fs.existsSync(sharedEnvPath)) {
    dotenv.config({ path: sharedEnvPath });
  }

  if (fs.existsSync(serviceEnvPath) && serviceEnvPath !== sharedEnvPath) {
    dotenv.config({ path: serviceEnvPath, override: true });
  }
}

class AppConfig {
  constructor() {
    this.config = this.loadConfig();
  }

  loadConfig() {
    return {
      server: {
        port: parseInt(process.env.PORT) || 4005,
        host: process.env.HOST || "localhost",
        env: process.env.NODE_ENV || "development",
        corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
        bodyLimit: process.env.BODY_LIMIT || "50mb"
      },

      database: {
        host: process.env.DB_HOST || "localhost",
        port: parseInt(process.env.DB_PORT) || 3306,
        name: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASS,
        dialect: process.env.DB_DIALECT || "mysql",
        maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS) || 20,
        minConnections: parseInt(process.env.DB_MIN_CONNECTIONS) || 0,
        acquireTimeout: parseInt(process.env.DB_ACQUIRE_TIMEOUT) || 30000,
        idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT) || 10000
      },

      redis: {
        host: process.env.REDIS_HOST || "localhost",
        port: parseInt(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD,
        db: parseInt(process.env.REDIS_DB) || 0,
        url: process.env.REDIS_URL
      },

      jwt: {
        secret: process.env.JWT_SECRET || "your-super-secret-jwt-key",
        expiresIn: process.env.JWT_EXPIRES_IN || "24h",
        refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d"
      },

      rateLimit: {
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
        maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
        sensitiveMaxRequests: parseInt(process.env.RATE_LIMIT_SENSITIVE_MAX) || 5
      },

      logging: {
        level: process.env.LOG_LEVEL || "info",
        enableFileLogging: process.env.ENABLE_FILE_LOGGING === "true",
        logDirectory: process.env.LOG_DIRECTORY || "./logs"
      },

      security: {
        bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS) || 12,
        sessionSecret: process.env.SESSION_SECRET || "your-super-secret-session-key",
        enableHelmet: process.env.ENABLE_HELMET !== "false",
        enableCors: process.env.ENABLE_CORS !== "false"
      },

      externalAPIs: {
        paymentGateway: {
          baseUrl: process.env.PAYMENT_GATEWAY_URL,
          apiKey: process.env.PAYMENT_GATEWAY_API_KEY,
          timeout: parseInt(process.env.PAYMENT_GATEWAY_TIMEOUT) || 30000
        },
        smsGateway: {
          baseUrl: process.env.SMS_GATEWAY_URL,
          apiKey: process.env.SMS_GATEWAY_API_KEY,
          timeout: parseInt(process.env.SMS_GATEWAY_TIMEOUT) || 10000
        },
        emailService: {
          host: process.env.EMAIL_HOST,
          port: parseInt(process.env.EMAIL_PORT) || 587,
          user: process.env.EMAIL_USER,
          password: process.env.EMAIL_PASSWORD,
          from: process.env.EMAIL_FROM || "noreply@moola.com"
        }
      },

      services: {
        apiGateway: process.env.API_GATEWAY_URL || "http://localhost:4000",
        accountService: process.env.ACCOUNT_SERVICE_URL || "http://localhost:4002",
        agencyService: process.env.AGENCY_SERVICE_URL || "http://localhost:4001",
        clientService: process.env.CLIENT_SERVICE_URL || "http://localhost:4003",
        identityService: process.env.IDENTITY_SERVICE_URL || "http://localhost:4004"
      },

      business: {
        defaultCurrency: process.env.DEFAULT_CURRENCY || "RWF",
        minimumWithdrawAmount: parseInt(process.env.MIN_WITHDRAW_AMOUNT) || 5000,
        maximumDailyLimit: parseInt(process.env.MAX_DAILY_LIMIT) || 1000000,
        commissionRate: parseFloat(process.env.COMMISSION_RATE) || 0.02,
        transactionTimeout: parseInt(process.env.TRANSACTION_TIMEOUT) || 300000
      },

      i18n: {
        defaultLanguage: process.env.DEFAULT_LANGUAGE || "en",
        supportedLanguages: (process.env.SUPPORTED_LANGUAGES || "en,rw,fr,sw").split(","),
        fallbackLanguage: process.env.FALLBACK_LANGUAGE || "en"
      }
    };
  }

  get(keyPath) {
    return keyPath.split('.').reduce((obj, key) => obj?.[key], this.config);
  }

  getAll() {
    return { ...this.config };
  }

  getServerConfig() {
    return this.config.server;
  }

  getDatabaseConfig() {
    return this.config.database;
  }

  getRedisConfig() {
    return this.config.redis;
  }

  getJWTConfig() {
    return this.config.jwt;
  }

  getRateLimitConfig() {
    return this.config.rateLimit;
  }

  getLoggingConfig() {
    return this.config.logging;
  }

  getSecurityConfig() {
    return this.config.security;
  }

  getExternalAPIsConfig() {
    return this.config.externalAPIs;
  }

  getServicesConfig() {
    return this.config.services;
  }

  getBusinessConfig() {
    return this.config.business;
  }

  getI18nConfig() {
    return this.config.i18n;
  }

  isDevelopment() {
    return this.config.server.env === "development";
  }

  isProduction() {
    return this.config.server.env === "production";
  }

  validateRequired(requiredKeys = []) {
    const missing = [];

    for (const key of requiredKeys) {
      if (!this.get(key)) {
        missing.push(key);
      }
    }

    if (missing.length > 0) {
      throw new Error(`Missing required configuration keys: ${missing.join(', ')}`);
    }

    return true;
  }
}

const appConfig = new AppConfig();

export { appConfig as default, AppConfig };
