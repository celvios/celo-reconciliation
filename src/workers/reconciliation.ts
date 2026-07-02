import cron from 'node-cron';
import { query } from '../utils/db';
import { importPaystackTransactions } from '../services/statement';
import logger from '../utils/logger';

// runs daily at midnight — pulls yesterday's transactions and reconciles
export const startReconciliationWorker = () => {
  cron.schedule('0 0 * * *', async () => {
    logger.info('Daily reconciliation worker running');

    try {
      // get all businesses with Paystack configured
      const businesses = await query(
        `SELECT id, paystack_key FROM businesses WHERE paystack_key IS NOT NULL AND paystack_key != ''`
      );

      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const from = yesterday.toISOString().split('T')[0];
      const to   = new Date().toISOString().split('T')[0];

      for (const business of businesses.rows) {
        try {
          const result = await importPaystackTransactions(business.id, from, to);
          logger.info(`Reconciliation complete for ${business.id}: matched=${result.matched} unmatched=${result.unmatched}`);
        } catch (err: any) {
          logger.error(`Reconciliation failed for business ${business.id}:`, err.message);
        }
      }
    } catch (err) {
      logger.error('Reconciliation worker error:', err);
    }
  });

  logger.info('Reconciliation worker scheduled — runs daily at midnight');
};
