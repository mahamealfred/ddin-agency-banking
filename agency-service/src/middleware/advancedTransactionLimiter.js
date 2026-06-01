import Redis from "ioredis";
import logger from "../utils/logger.js";

const redisClient = new Redis(process.env.REDIS_URL);

export const advancedTransactionLimiter = () => {
  return async (req, res, next) => {
    if (!req.path.includes('/transfer') && !req.path.includes('/execute')) {
      return next();
    }

    try {
      const { email, clientPhone, customerId, billerCode, productCode, amount, ccy, requestId } = req.body;

      const userId = customerId || clientPhone || 'anonymous';
      const userIp = req.ip;

      const exactTransactionKey = `exact_tx:${customerId}:${billerCode}:${productCode}:${amount}:${ccy}:${requestId}`;
      const similarTransactionKey = `similar_tx:${customerId}:${billerCode}:${productCode}:${Math.round(amount)}:${requestId}`;
      const phoneTransactionKey = `phone_tx:${clientPhone}:${billerCode}:${productCode}:${amount}:${requestId}`;
      const userRecentKey = `user_recent:${userId}`;
      const ipRecentKey = `ip_recent:${userIp}`;

      const exactMatch = await redisClient.get(exactTransactionKey);
      if (exactMatch) {
        logger.warn(`Exact duplicate transaction detected for customer ${customerId}`);
        return res.status(429).json({
          success: false,
          message: "You cannot perform the same transaction within a 3 minute window"
        });
      }

      if (clientPhone) {
        const phoneMatch = await redisClient.get(phoneTransactionKey);
        if (phoneMatch) {
          logger.warn(`Duplicate transaction detected for phone ${clientPhone}`);
          return res.status(429).json({
            success: false,
            message: "You cannot perform the same transaction within a 3 minute window"
          });
        }
      }

      const similarMatch = await redisClient.get(similarTransactionKey);
      if (similarMatch) {
        const similarData = JSON.parse(similarMatch);
        const timeDiff = (Date.now() - new Date(similarData.timestamp).getTime()) / 1000 / 60;

        if (timeDiff < 3) {
          logger.warn(`Similar transaction detected for customer ${customerId}`);
          return res.status(429).json({
            success: false,
            message: "You cannot perform a similar transaction for the same service within a 3 minute window"
          });
        }
      }

      const transactionData = {
        timestamp: new Date().toISOString(),
        userId,
        userIp,
        email,
        clientPhone,
        customerId,
        billerCode,
        productCode,
        amount,
        ccy,
        requestId
      };

      await redisClient.setex(exactTransactionKey, 180, JSON.stringify(transactionData));
      await redisClient.setex(similarTransactionKey, 300, JSON.stringify(transactionData));

      if (clientPhone) {
        await redisClient.setex(phoneTransactionKey, 180, JSON.stringify(transactionData));
      }

      await redisClient.lpush(userRecentKey, exactTransactionKey);
      await redisClient.ltrim(userRecentKey, 0, 4);
      await redisClient.expire(userRecentKey, 600);

      await redisClient.lpush(ipRecentKey, exactTransactionKey);
      await redisClient.ltrim(ipRecentKey, 0, 9);
      await redisClient.expire(ipRecentKey, 600);

      next();
    } catch (error) {
      logger.error('Advanced transaction limiter error:', error);
      next();
    }
  };
};
