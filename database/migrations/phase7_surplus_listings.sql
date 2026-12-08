-- ============================================================================
-- MEDBRIDGE — Surplus Listings Broadcast Board
-- Allows facilities to explicitly post extra or near-expiry stock so nearby
-- facilities can see and request it.
-- ============================================================================

USE medbridge;

CREATE TABLE IF NOT EXISTS surplus_listings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  medicine_code VARCHAR(32) NULL,
  medicine_name VARCHAR(200) NOT NULL,
  batch_number VARCHAR(100) NOT NULL,
  expiry_date DATE NOT NULL,
  quantity_available INT UNSIGNED NOT NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'units',
  notes VARCHAR(500) NULL,
  status ENUM('available', 'claimed', 'cancelled') NOT NULL DEFAULT 'available',
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_surplus_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_surplus_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_surplus_batch
    FOREIGN KEY (batch_id) REFERENCES medicine_batches(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_surplus_user
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_surplus_status_created (status, created_at),
  INDEX idx_surplus_facility_status (facility_id, status),
  INDEX idx_surplus_med_code (medicine_code)
) ENGINE=InnoDB;
