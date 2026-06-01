const { i18nManager, createResponse, createErrorResponse } = require('./utils/i18n');

const {
  default: sharedConfig,
  SharedConfig,
  databaseConfig,
  redisConfig,
  loggerConfig,
  appConfig
} = require('./config/index.js');

module.exports = {
  i18nManager,
  createResponse,
  createErrorResponse,
  sharedConfig,
  SharedConfig,
  databaseConfig,
  redisConfig,
  loggerConfig,
  appConfig
};
