import sequelize from '../db/config.js';
import logger from '../utils/logger.js';
import { createErrorResponse } from '@moola/shared';
import { decodeToken } from '../utils/helper.js';

export const checkFormSubmissionLimit = async (req, res, next) => {
  try {
    const { formId } = req.params;

    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Missing authorization token. Please log in again.",
      });
    }

    let decodedToken = decodeToken(token);

    if (!decodedToken) {
      logger.warn('Invalid or malformed token');
      return res.status(401).json({
        success: false,
        message: "Invalid or malformed token. Please log in again.",
      });
    }

    const agentId = decodedToken.id;

    if (!agentId) {
      logger.warn('Unable to extract agent ID from token');
      return res.status(401).json({
        success: false,
        message: "Unable to identify your account. Please log in again.",
      });
    }

    const countQuery = `
      SELECT COUNT(*) as submissionCount
      FROM aqs_data_collection
      WHERE formId = ? AND agentId = ? AND thirdPartyStatus = 'submitted'
    `;

    const results = await sequelize.query(countQuery, {
      replacements: [formId, agentId],
      type: sequelize.QueryTypes.SELECT
    });

    const submissionCount = results[0]?.submissionCount || 0;

    logger.info('Form submission limit check', {
      formId,
      agentId,
      currentSubmissions: submissionCount,
      limit: 5
    });

    if (submissionCount >= 10) {
      logger.warn('Form submission limit exceeded', {
        formId,
        agentId,
        currentSubmissions: submissionCount
      });

      return res.status(429).json({
        success: false,
        message: "You have reached your submission limit for this form. You can submit a maximum of 5 forms. Please contact support for assistance.",
        statusCode: 429,
        data: {
          limit: 5,
          currentSubmissions: submissionCount,
          formId
        }
      });
    }

    next();

  } catch (error) {
    logger.error('Error checking form submission limit', {
      error: error.message,
      stack: error.stack
    });

    next();
  }
};

export default checkFormSubmissionLimit;
