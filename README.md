# celo-reconciliation

Reconciliation Service for Celo — payment matching engine, bank statement import via Mono, Paystack transaction import, dispute flagging, and daily automated reconciliation.

## Stack

Node.js · TypeScript · PostgreSQL · gRPC · Mono API · Paystack API

## Matching Strategy

| Score | Strategy | Action |
|---|---|---|
| 100 | Exact reference match | Auto-reconcile, mark invoice PAID |
| 85 | Invoice number in narration | Match, flag for review |
| 75 | Same amount + currency | Match, flag for review |
| 0 | No match | Flag as UNMATCHED |

## What It Does

| RPC | Description |
|---|---|
| GetReport | Reconciliation report for a date range |
| GetUnmatched | All unmatched payments needing attention |
| ManualMatch | Manually link a payment to an invoice |
| ImportMonoStatement | Pull bank statement and reconcile |
| ImportPaystackTransactions | Pull Paystack transactions and reconcile |
| FlagDispute | Flag a record as disputed |

## Automated Schedule

Daily at midnight — pulls all Paystack transactions from the previous day and runs reconciliation across all businesses.

## Run

```bash
docker-compose up --build
```

## Author

Tolu King · Systems Architect & Blockchain Engineer
[LinkedIn](https://linkedin.com/in/toluking) · [Celvios Systems](https://github.com/celvios)
