import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import * as ReconciliationModel from './models/reconciliation';
import { importMonoStatement, importPaystackTransactions } from './services/statement';
import { reconcilePayments } from './services/matcher';
import logger from './utils/logger';

const packageDef = protoLoader.loadSync(
  path.join(__dirname, '../proto/reconciliation.proto'),
  { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true }
);

const proto = grpc.loadPackageDefinition(packageDef) as any;

const formatRecord = (r: any) => ({
  id:          r.id,
  business_id: r.business_id,
  invoice_id:  r.invoice_id || '',
  provider:    r.provider,
  reference:   r.reference,
  amount:      r.amount,
  currency:    r.currency,
  status:      r.status,
  match_score: r.match_score,
  notes:       r.notes,
  created_at:  r.created_at?.toISOString?.() || r.created_at,
});

const handlers = {
  // get reconciliation report for date range
  GetReport: async (call: any, callback: any) => {
    try {
      const { business_id, from_date, to_date } = call.request;
      const report = await ReconciliationModel.getReport(business_id, from_date, to_date);
      callback(null, {
        matched:   report.matched.map(formatRecord),
        unmatched: report.unmatched.map(formatRecord),
        disputed:  report.disputed.map(formatRecord),
        summary:   report.summary,
      });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  // get all unmatched payments
  GetUnmatched: async (call: any, callback: any) => {
    try {
      const { business_id } = call.request;
      const records = await ReconciliationModel.getUnmatched(business_id);
      callback(null, { records: records.map(formatRecord), total: records.length });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  // manually match a payment to an invoice
  ManualMatch: async (call: any, callback: any) => {
    try {
      const { record_id, invoice_id, business_id } = call.request;
      await ReconciliationModel.manualMatch(record_id, invoice_id, business_id);
      callback(null, { success: true, message: 'Payment matched to invoice' });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  // import and reconcile Mono bank statement
  ImportMonoStatement: async (call: any, callback: any) => {
    try {
      const { business_id, account_id, from_date, to_date } = call.request;
      const result = await importMonoStatement(business_id, account_id, from_date, to_date);
      callback(null, { matched: result.matched, unmatched: result.unmatched });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  // import and reconcile Paystack transactions
  ImportPaystackTransactions: async (call: any, callback: any) => {
    try {
      const { business_id, from_date, to_date } = call.request;
      const result = await importPaystackTransactions(business_id, from_date, to_date);
      callback(null, { matched: result.matched, unmatched: result.unmatched });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  // flag a record as disputed
  FlagDispute: async (call: any, callback: any) => {
    try {
      const { record_id, reason } = call.request;
      await ReconciliationModel.updateStatus(record_id, 'DISPUTED', reason);
      callback(null, { success: true, message: 'Record flagged as disputed' });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },
};

export const startGRPCServer = (port: string) => {
  const server = new grpc.Server();
  server.addService(proto.reconciliation.ReconciliationService.service, handlers);

  server.bindAsync(
    `0.0.0.0:${port}`,
    grpc.ServerCredentials.createInsecure(),
    (err, boundPort) => {
      if (err) { logger.error('Failed to start:', err); process.exit(1); }
      logger.info(`Reconciliation gRPC server running on port ${boundPort}`);
    }
  );
};
