-- ============================================================================
-- MEDBRIDGE — Phase 4 Non-Destructive Migration
-- 1. Adds shared cross-facility medicine_code on medicines
-- 2. Creates shortage_requests table for facility shortage broadcasts
-- ============================================================================

USE medbridge;

-- 1. Add shared medicine_code column to medicines
ALTER TABLE medicines
  ADD COLUMN medicine_code VARCHAR(32) NULL AFTER id,
  ADD UNIQUE INDEX uq_medicines_code (medicine_code);

-- Backfill deterministic medicine_code for any existing medicines
UPDATE medicines
SET medicine_code = CONCAT('MB-MED-', LPAD(id, 4, '0'))
WHERE medicine_code IS NULL;

-- 2. Create shortage_requests table so facilities with 0/low stock can list needs
CREATE TABLE IF NOT EXISTS shortage_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NULL,
  medicine_code VARCHAR(32) NULL,
  medicine_name VARCHAR(200) NOT NULL,
  quantity_needed INT UNSIGNED NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'units',
  urgency ENUM('critical', 'high', 'normal') NOT NULL DEFAULT 'high',
  needed_by_date DATE NULL,
  notes VARCHAR(500) NULL,
  status ENUM('open', 'matched', 'fulfilled', 'cancelled') NOT NULL DEFAULT 'open',
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_shortage_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_shortage_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_shortage_user
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_shortage_status_created (status, created_at),
  INDEX idx_shortage_facility_status (facility_id, status),
  INDEX idx_shortage_med_code (medicine_code)
) ENGINE=InnoDB;
