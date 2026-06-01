import cron from 'node-cron';
import logger from '../utils/logger.js';
import {
  getHourlyStats,
  getDailyStats,
  getFailedTransactions,
  formatStatsForWhatsApp,
  formatFailedTransactionsForWhatsApp
} from '../services/transactionStatsService.js';
import {
  sendTransactionReport,
  sendFailureAlert
} from '../services/whatsappService.js';
import { subHours, startOfDay, endOfDay } from 'date-fns';

const sendHourlyReport = async () => {
  try {
    logger.info('Starting hourly transaction report generation');

    const stats = await getHourlyStats();
    const reportMessage = formatStatsForWhatsApp(stats, 'Hourly');

    await sendTransactionReport(reportMessage, 'Hourly');
    await sendFailureAlert(stats, 20);

    if (stats.failed > 0) {
      const endDate = new Date();
      const startDate = subHours(endDate, 1);
      const failedTxns = await getFailedTransactions(startDate, endDate, 5);
      const failedMessage = formatFailedTransactionsForWhatsApp(failedTxns, 'Hourly');
      await sendTransactionReport(failedMessage, 'Hourly Failed');
    }

    logger.info('Hourly transaction report sent successfully', {
      total: stats.total,
      successful: stats.successful,
      failed: stats.failed
    });
  } catch (error) {
    logger.error('Failed to send hourly report', { error: error.message });
  }
};

const sendDailyReport = async () => {
  try {
    logger.info('Starting daily transaction report generation');

    const stats = await getDailyStats();
    const reportMessage = formatStatsForWhatsApp(stats, 'Daily');

    await sendTransactionReport(reportMessage, 'Daily');
    await sendFailureAlert(stats, 15);

    if (stats.failed > 0) {
      const startDate = startOfDay(new Date());
      const endDate = endOfDay(new Date());
      const failedTxns = await getFailedTransactions(startDate, endDate, 10);
      const failedMessage = formatFailedTransactionsForWhatsApp(failedTxns, 'Daily');
      await sendTransactionReport(failedMessage, 'Daily Failed');
    }

    logger.info('Daily transaction report sent successfully', {
      total: stats.total,
      successful: stats.successful,
      failed: stats.failed
    });
  } catch (error) {
    logger.error('Failed to send daily report', { error: error.message });
  }
};

export const initializeScheduledJobs = () => {
  logger.info('Initializing scheduled transaction reports');

  cron.schedule('0 * * * *', async () => {
    logger.info('Hourly report cron job triggered');
    await sendHourlyReport();
  });

  cron.schedule('0 8 * * *', async () => {
    logger.info('Daily morning report cron job triggered');
    await sendDailyReport();
  });

  cron.schedule('0 20 * * *', async () => {
    logger.info('Daily evening report cron job triggered');
    await sendDailyReport();
  });

  logger.info('Scheduled jobs initialized successfully', {
    hourly: 'Every hour at :00',
    dailyMorning: 'Every day at 8:00 AM',
    dailyEvening: 'Every day at 8:00 PM'
  });
};

export const triggerManualReport = async (type = 'hourly') => {
  if (type === 'hourly') {
    await sendHourlyReport();
  } else if (type === 'daily') {
    await sendDailyReport();
  }
};

export default {
  initializeScheduledJobs,
  triggerManualReport,
  sendHourlyReport,
  sendDailyReport
};
