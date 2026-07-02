import axios from 'axios';
import { config } from '../config';
import { reconcilePayments } from './matcher';
import logger from '../utils/logger';

// fetch bank statement from Mono and reconcile transactions
export const importMonoStatement = async (
  businessId: string,
  accountId:  string,
  from:       string,
  to:         string
): Promise<{ matched: number; unmatched: number }> => {
  try {
    const response = await axios.get(
      `${config.mono.baseUrl}/v2/accounts/${accountId}/statement`,
      {
        params: { period: `${from}_${to}`, output: 'json' },
        headers: { 'mono-sec-key': config.mono.secretKey },
      }
    );

    const transactions = response.data?.data?.list || [];

    // only process incoming credits
    const credits = transactions
      .filter((t: any) => t.type === 'credit' && t.amount > 0)
      .map((t: any) => ({
        provider:   'MONO',
        reference:  t._id || t.narration,
        amount:     Math.abs(t.amount),
        currency:   'NGN',
        businessId,
        narration:  t.narration,
      }));

    logger.info(`Importing ${credits.length} credit transactions from Mono for business ${businessId}`);

    return reconcilePayments(credits, businessId);
  } catch (err: any) {
    logger.error('Mono statement import failed:', err?.response?.data || err.message);
    throw new Error('Failed to import bank statement');
  }
};

// fetch Paystack transactions for reconciliation
export const importPaystackTransactions = async (
  businessId: string,
  from:        string,
  to:          string
): Promise<{ matched: number; unmatched: number }> => {
  try {
    const response = await axios.get(
      `${config.paystack.baseUrl}/transaction`,
      {
        params: { from, to, status: 'success', perPage: 100 },
        headers: { Authorization: `Bearer ${config.paystack.secretKey}` },
      }
    );

    const transactions = response.data?.data || [];

    const payments = transactions.map((t: any) => ({
      provider:   'PAYSTACK',
      reference:  t.reference,
      amount:     t.amount / 100, // kobo to naira
      currency:   t.currency,
      businessId,
      narration:  t.metadata?.invoice_number,
    }));

    logger.info(`Importing ${payments.length} Paystack transactions for business ${businessId}`);

    return reconcilePayments(payments, businessId);
  } catch (err: any) {
    logger.error('Paystack import failed:', err?.response?.data || err.message);
    throw new Error('Failed to import Paystack transactions');
  }
};
