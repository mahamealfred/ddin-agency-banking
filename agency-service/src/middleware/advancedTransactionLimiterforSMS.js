import rateLimit from "express-rate-limit";

export function advancedTransactionLimiterforSMS() {
  return rateLimit({
    windowMs: 2 * 60 * 1000,
    max: 1,
    message: {
      success: false,
      error: "Only one SMS allowed per phone number every 2 minutes."
    },
    keyGenerator: (req) => {
      const phone = req.body?.phone || req.body?.phoneNumber || req.body?.msisdn;
      if (!phone) {
        return req.ip;
      }
      return phone;
    },
    skip: () => {
      return false;
    }
  });
}
