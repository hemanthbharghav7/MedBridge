-- ============================================================================
-- MEDBRIDGE — Phase 2 Non-Destructive Migration
-- Adds unit & optional supplier fields to medicine_batches, expands
-- stock_transactions.transaction_type ENUM for Remove Stock types, and adds
-- medicine_requests for requesting new medicines unavailable in catalogue.
-- ============================================================================

USE medbridge;

-- 1. Add unit, supplier_id, supplier_name to medicine_batches
ALTER TABLE medicine_batches
  ADD COLUMN unit VARCHAR(40) NOT NULL DEFAULT 'units' AFTER initial_quantity,
  ADD COLUMN supplier_id BIGINT UNSIGNED NULL AFTER unit,
  ADD COLUMN supplier_name VARCHAR(150) NULL AFTER supplier_id;

-- 2. Expand stock_transactions.transaction_type ENUM
ALTER TABLE stock_transactions
  MODIFY COLUMN transaction_type ENUM(
    'initial_stock',
    'stock_in',
    'dispensed',
    'internal_usage',
    'damaged',
    'expired',
    'adjustment',
    'consumption',
    'transfer_out',
    'transfer_in',
    'expired_writeoff'
  ) NOT NULL;

-- 3. Create medicine_requests table
CREATE TABLE IF NOT EXISTS medicine_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NULL,
  medicine_name VARCHAR(200) NOT NULL,
  generic_name VARCHAR(200) NULL,
  strength VARCHAR(80) NULL,
  dosage_form VARCHAR(80) NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'units',
  reason VARCHAR(500) NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_med_req_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_med_req_user
    FOREIGN KEY (requested_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_med_req_facility_status (facility_id, status)
) ENGINE=InnoDB;
