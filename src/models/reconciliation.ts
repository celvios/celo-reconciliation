import { query, withTransaction } from '../utils/db';
import { v4 as uuidv4 } from 'uuid';

export type ReconciliationStatus = 'MATCHED' | 'UNMATCHED' | 'DISPUTED' | 'MANUAL_REVIEW';

export interface ReconciliationRecord {
  id:            string;
  business_id:   string;
  invoice_id:    string | null;
  provider:      string;
  reference:     string;
  amount:        number;
  currency:      string;
  status:        ReconciliationStatus;
  match_score:   number;
  notes:         string;
  created_at:    Date;
}

// create a reconciliation record for a payment
export const createRecord = async (
  businessId: string,
  invoiceId:  string | null,
  provider:   string,
  reference:  string,
  amount:     number,
  currency:   string,
  status:     ReconciliationStatus,
  matchScore: number,
  notes:      string
): Promise<ReconciliationRecord> => {
  const result = await query(
    `INSERT INTO reconciliation_records
      (id, business_id, invoice_id, provider, reference, amount, currency, status, match_score, notes, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
     RETURNING *`,
    [uuidv4(), businessId, invoiceId, provider, reference, amount, currency, status, matchScore, notes]
  );
  return result.rows[0];
};

// update reconciliation status
export const updateStatus = async (
  id:     string,
  status: ReconciliationStatus,
  notes:  string
): Promise<void> => {
  await query(
    'UPDATE reconciliation_records SET status=$2, notes=$3, updated_at=NOW() WHERE id=$1',
    [id, status, notes]
  );
};

// get all unmatched records for a business
export const getUnmatched = async (businessId: string): Promise<ReconciliationRecord[]> => {
  const result = await query(
    `SELECT * FROM reconciliation_records
     WHERE business_id=$1 AND status='UNMATCHED'
     ORDER BY created_at DESC`,
    [businessId]
  );
  return result.rows;
};

// get reconciliation report for a date range
export const getReport = async (
  businessId: string,
  fromDate:   string,
  toDate:     string
): Promise<{
  matched:   ReconciliationRecord[];
  unmatched: ReconciliationRecord[];
  disputed:  ReconciliationRecord[];
  summary:   { total: number; matched: number; unmatched: number; disputed: number };
}> => {
  const result = await query(
    `SELECT * FROM reconciliation_records
     WHERE business_id=$1
       AND created_at BETWEEN $2 AND $3
     ORDER BY created_at DESC`,
    [businessId, fromDate, toDate]
  );

  const records = result.rows;
  const matched   = records.filter((r: any) => r.status === 'MATCHED');
  const unmatched = records.filter((r: any) => r.status === 'UNMATCHED');
  const disputed  = records.filter((r: any) => r.status === 'DISPUTED');

  return {
    matched,
    unmatched,
    disputed,
    summary: {
      total:     records.length,
      matched:   matched.length,
      unmatched: unmatched.length,
      disputed:  disputed.length,
    },
  };
};

// manually match a payment to an invoice
export const manualMatch = async (
  recordId:  string,
  invoiceId: string,
  businessId: string
): Promise<void> => {
  await withTransaction(async (client) => {
    // update the reconciliation record
    await client.query(
      `UPDATE reconciliation_records
       SET invoice_id=$2, status='MATCHED', match_score=100, updated_at=NOW()
       WHERE id=$1 AND business_id=$3`,
      [recordId, invoiceId, businessId]
    );

    // mark the invoice as paid
    await client.query(
      `UPDATE invoices SET status='PAID', updated_at=NOW()
       WHERE id=$1 AND business_id=$2`,
      [invoiceId, businessId]
    );
  });
};
