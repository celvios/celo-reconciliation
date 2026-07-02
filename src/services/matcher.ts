import { query } from '../utils/db';
import { createRecord } from '../models/reconciliation';
import logger from '../utils/logger';

interface IncomingPayment {
  provider:   string;
  reference:  string;
  amount:     number;
  currency:   string;
  businessId: string;
  narration?: string;
}

interface MatchResult {
  invoiceId:  string | null;
  matchScore: number;
  reason:     string;
}

// match an incoming payment to an invoice
// tries exact reference first, then fuzzy amount+contact match
export const matchPayment = async (payment: IncomingPayment): Promise<MatchResult> => {

  // step 1 — exact reference match (highest confidence)
  const exactMatch = await query(
    `SELECT id FROM invoices
     WHERE business_id=$1
       AND (payment_link ILIKE '%' || $2 || '%' OR invoice_number=$2)
       AND status NOT IN ('PAID','CANCELLED')`,
    [payment.businessId, payment.reference]
  );

  if (exactMatch.rows[0]) {
    return {
      invoiceId:  exactMatch.rows[0].id,
      matchScore: 100,
      reason:     'Exact reference match',
    };
  }

  // step 2 — amount match within same currency (medium confidence)
  const amountMatch = await query(
    `SELECT id, total FROM invoices
     WHERE business_id=$1
       AND currency=$2
       AND total=$3
       AND status NOT IN ('PAID','CANCELLED')
     ORDER BY due_date ASC
     LIMIT 1`,
    [payment.businessId, payment.currency, payment.amount]
  );

  if (amountMatch.rows[0]) {
    return {
      invoiceId:  amountMatch.rows[0].id,
      matchScore: 75,
      reason:     'Amount and currency match — verify manually',
    };
  }

  // step 3 — narration contains invoice number
  if (payment.narration) {
    const narrationMatch = await query(
      `SELECT id FROM invoices
       WHERE business_id=$1
         AND $2 ILIKE '%' || invoice_number || '%'
         AND status NOT IN ('PAID','CANCELLED')`,
      [payment.businessId, payment.narration]
    );

    if (narrationMatch.rows[0]) {
      return {
        invoiceId:  narrationMatch.rows[0].id,
        matchScore: 85,
        reason:     'Invoice number found in narration',
      };
    }
  }

  // no match found — flag for manual review
  return {
    invoiceId:  null,
    matchScore: 0,
    reason:     'No matching invoice found',
  };
};

// run reconciliation for a list of payments from a provider
export const reconcilePayments = async (
  payments:   IncomingPayment[],
  businessId: string
): Promise<{ matched: number; unmatched: number }> => {
  let matched   = 0;
  let unmatched = 0;

  for (const payment of payments) {
    const result = await matchPayment(payment);

    const status = result.matchScore >= 75 ? 'MATCHED' : 'UNMATCHED';

    await createRecord(
      businessId,
      result.invoiceId,
      payment.provider,
      payment.reference,
      payment.amount,
      payment.currency,
      status as any,
      result.matchScore,
      result.reason
    );

    // auto-mark as paid if high confidence match
    if (result.matchScore === 100 && result.invoiceId) {
      await query(
        `UPDATE invoices SET status='PAID', payment_ref=$2, paid_at=NOW(), updated_at=NOW()
         WHERE id=$1 AND status NOT IN ('PAID','CANCELLED')`,
        [result.invoiceId, payment.reference]
      );
      matched++;
      logger.info(`Auto-reconciled: ${payment.reference} → invoice ${result.invoiceId}`);
    } else if (status === 'UNMATCHED') {
      unmatched++;
      logger.warn(`Unmatched payment: ${payment.reference} amount=${payment.amount}`);
    } else {
      // medium confidence — matched but needs review
      matched++;
    }
  }

  return { matched, unmatched };
};
