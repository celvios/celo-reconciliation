CREATE TABLE IF NOT EXISTS reconciliation_records (
    id           UUID PRIMARY KEY,
    business_id  UUID NOT NULL,
    invoice_id   UUID,
    provider     VARCHAR(20) NOT NULL,
    reference    VARCHAR(255) NOT NULL,
    amount       NUMERIC(15,2) NOT NULL,
    currency     VARCHAR(10) NOT NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'UNMATCHED'
                 CHECK (status IN ('MATCHED','UNMATCHED','DISPUTED','MANUAL_REVIEW')),
    match_score  INT NOT NULL DEFAULT 0,
    notes        TEXT,
    created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_recon_provider_ref ON reconciliation_records(provider, reference);
CREATE INDEX IF NOT EXISTS idx_recon_business  ON reconciliation_records(business_id);
CREATE INDEX IF NOT EXISTS idx_recon_status    ON reconciliation_records(status);
CREATE INDEX IF NOT EXISTS idx_recon_invoice   ON reconciliation_records(invoice_id);
