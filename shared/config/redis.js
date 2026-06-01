import Redis from "ioredis";
import dotenv from "dotenv";

dotenv.config();

class RedisConfig {
  constructor() {
    this.client = null;
    this.isConnected = false;
  }

  init(options = {}) {
    try {
      const config = {
        host: options.host || process.env.REDIS_HOST || "localhost",
        port: options.port || parseInt(process.env.REDIS_PORT) || 6379,
        password: options.password || process.env.REDIS_PASSWORD,
        db: options.db || parseInt(process.env.REDIS_DB) || 0,
        retryDelayOnFailover: options.retryDelayOnFailover || 100,
        enableReadyCheck: options.enableReadyCheck !== undefined ? options.enableReadyCheck : true,
        maxRetriesPerRequest: options.maxRetriesPerRequest || 3,
        lazyConnect: options.lazyConnect !== undefined ? options.lazyConnect : true,
        keepAlive: options.keepAlive || 30000,
        ...options.additionalOptions
      };

      if (options.url || process.env.REDIS_URL) {
        this.client = new Redis(options.url || process.env.REDIS_URL);
      } else {
        this.client = new Redis(config);
      }

      this.client.on("connect", () => {
        this.isConnected = true;
      });

      this.client.on("error", (error) => {
        this.isConnected = false;
      });

      this.client.on("close", () => {
        this.isConnected = false;
      });

      return this.client;
    } catch (error) {
      throw error;
    }
  }

  getClient() {
    if (!this.client) {
      throw new Error("Redis not initialized. Call init() first.");
    }
    return this.client;
  }

  isReady() {
    return this.isConnected && this.client && this.client.status === "ready";
  }

  async disconnect() {
    if (this.client) {
      await this.client.disconnect();
      this.isConnected = false;
    }
  }

  async healthCheck() {
    try {
      if (!this.client) return false;
      await this.client.ping();
      return true;
    } catch (error) {
      return false;
    }
  }
}

const redisConfig = new RedisConfig();

export { redisConfig as default, RedisConfig };
