import databaseConfig from './database.js';
import redisConfig from './redis.js';
import loggerConfig from './logger.js';
import appConfig from './app.js';

class SharedConfig {
  constructor() {
    this.initialized = false;
    this.database = databaseConfig;
    this.redis = redisConfig;
    this.logger = loggerConfig;
    this.app = appConfig;
  }

  async init(options = {}) {
    if (this.initialized) return;

    try {
      const serviceName = options.serviceName || process.env.SERVICE_NAME || 'moola-service';

      this.logger.init({
        serviceName,
        ...options.logger
      });

      this.logger.info(`Initializing ${serviceName} configuration...`);

      if (options.enableRedis !== false) {
        this.redis.init({
          ...this.app.getRedisConfig(),
          ...options.redis
        });
      }

      if (options.enableDatabase !== false) {
        await this.database.init({
          ...this.app.getDatabaseConfig(),
          ...options.database
        });
        this.logger.info(`Database connection established`);
      }

      if (options.requiredConfig && Array.isArray(options.requiredConfig)) {
        this.app.validateRequired(options.requiredConfig);
      }

      this.initialized = true;
      this.logger.info(`${serviceName} configuration initialized successfully`);

      return {
        database: options.enableDatabase !== false ? this.database.getInstance() : null,
        redis: options.enableRedis !== false ? this.redis.getClient() : null,
        logger: this.logger.getInstance(),
        config: this.app.getAll()
      };

    } catch (error) {
      throw error;
    }
  }

  getDatabase() {
    return this.database.getInstance();
  }

  getRedis() {
    return this.redis.getClient();
  }

  getLogger() {
    return this.logger.getInstance();
  }

  getConfig() {
    return this.app;
  }

  async healthCheck() {
    const health = {
      database: false,
      redis: false,
      timestamp: new Date().toISOString()
    };

    try {
      if (this.database.isReady()) {
        await this.database.getInstance().authenticate();
        health.database = true;
      }
    } catch (error) {
      this.logger.error('Database health check failed:', error);
    }

    try {
      health.redis = await this.redis.healthCheck();
    } catch (error) {
      this.logger.error('Redis health check failed:', error);
    }

    return health;
  }

  async shutdown() {
    this.logger.info('Shutting down shared configurations...');

    try {
      await Promise.all([
        this.database.close(),
        this.redis.disconnect()
      ]);

      this.logger.info('Graceful shutdown completed');
    } catch (error) {
      this.logger.error('Error during shutdown:', error);
      throw error;
    }
  }
}

const sharedConfig = new SharedConfig();

export {
  sharedConfig as default,
  SharedConfig,
  databaseConfig,
  redisConfig,
  loggerConfig,
  appConfig
};
