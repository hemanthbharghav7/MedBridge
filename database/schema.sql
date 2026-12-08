-- ============================================================================
-- MEDBRIDGE — Shared Production Database Schema
-- Target: MySQL 8.0+
-- Zero demo/mock data. All records originate from real application workflows.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS medbridge
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE medbridge;

-- ----------------------------------------------------------------------------
-- 1. Healthcare Facilities
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facilities (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_name VARCHAR(150) NOT NULL,
  facility_type ENUM('Hospital', 'Clinic', 'Primary Healthcare Centre', 'Other') NOT NULL,
  address_line VARCHAR(255) NULL,
  pin_code VARCHAR(10) NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  latitude DECIMAL(10, 7) NULL,
  longitude DECIMAL(10, 7) NULL,
  contact_phone VARCHAR(20) NULL,
  contact_email VARCHAR(150) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_facilities_pin_code (pin_code),
  INDEX idx_facilities_city_state (city, state)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. Authenticated Users (Facility Managers & Administrators)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone_number VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('facility_manager', 'admin') NOT NULL DEFAULT 'facility_manager',
  accepted_terms BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notification_prefs_json JSON NULL,
  last_login_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE SET NULL,
  INDEX idx_users_facility_id (facility_id),
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3. Shared Medicine Catalogue
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medicines (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  medicine_code VARCHAR(32) NULL UNIQUE,
  medicine_name VARCHAR(200) NOT NULL,
  normalized_name VARCHAR(200) NOT NULL UNIQUE,
  generic_name VARCHAR(200) NULL,
  category VARCHAR(100) NULL,
  dosage_form VARCHAR(80) NULL,
  strength VARCHAR(80) NULL,
  unit VARCHAR(40) NOT NULL DEFAULT 'units',
  default_min_threshold INT UNSIGNED NOT NULL DEFAULT 20,
  default_max_threshold INT UNSIGNED NOT NULL DEFAULT 500,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_medicines_name (medicine_name),
  INDEX idx_medicines_category (category)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 4. Facility-Scoped Medicine Batches (Inventory)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medicine_batches (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_number VARCHAR(100) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 0,
  initial_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  unit VARCHAR(40) NOT NULL DEFAULT 'units',
  supplier_id BIGINT UNSIGNED NULL,
  supplier_name VARCHAR(150) NULL,
  min_threshold INT UNSIGNED NOT NULL DEFAULT 20,
  max_threshold INT UNSIGNED NOT NULL DEFAULT 500,
  unit_price DECIMAL(10, 2) NULL,
  expiry_date DATE NOT NULL,
  received_at DATE NULL,
  status ENUM('active', 'low_stock', 'critical', 'near_expiry', 'expired', 'depleted') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_batches_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_batches_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE RESTRICT,
  UNIQUE KEY uq_facility_medicine_batch (facility_id, medicine_id, batch_number),
  INDEX idx_batches_facility_expiry (facility_id, expiry_date),
  INDEX idx_batches_facility_medicine (facility_id, medicine_id),
  INDEX idx_batches_status (status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 5. Stock Movement & Consumption Ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_transactions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NULL,
  performed_by BIGINT UNSIGNED NULL,
  transaction_type ENUM('initial_stock', 'stock_in', 'dispensed', 'internal_usage', 'damaged', 'expired', 'adjustment', 'consumption', 'transfer_out', 'transfer_in', 'expired_writeoff') NOT NULL,
  quantity INT NOT NULL,
  balance_after INT UNSIGNED NULL,
  reference_id BIGINT UNSIGNED NULL,
  reference_type VARCHAR(60) NULL,
  remarks VARCHAR(500) NULL,
  transaction_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_transactions_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_transactions_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_transactions_batch
    FOREIGN KEY (batch_id) REFERENCES medicine_batches(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_transactions_user
    FOREIGN KEY (performed_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_tx_facility_date (facility_id, transaction_date),
  INDEX idx_tx_facility_type (facility_id, transaction_type),
  INDEX idx_tx_medicine (medicine_id)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 6. Medicine Suppliers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NULL,
  supplier_name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(120) NULL,
  email VARCHAR(150) NULL,
  phone_number VARCHAR(20) NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pin_code VARCHAR(10) NULL,
  license_number VARCHAR(100) NULL,
  lead_time_days INT UNSIGNED NOT NULL DEFAULT 3,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_suppliers_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  INDEX idx_suppliers_facility (facility_id),
  INDEX idx_suppliers_name (supplier_name)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 7. Purchase Orders (Procurement)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS purchase_orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  order_number VARCHAR(60) NOT NULL UNIQUE,
  quantity_ordered INT UNSIGNED NOT NULL,
  quantity_received INT UNSIGNED NOT NULL DEFAULT 0,
  unit_cost DECIMAL(10, 2) NULL,
  total_cost DECIMAL(12, 2) NULL,
  status ENUM('draft', 'pending', 'approved', 'ordered', 'partially_received', 'received', 'cancelled') NOT NULL DEFAULT 'pending',
  expected_delivery_date DATE NULL,
  received_at TIMESTAMP NULL,
  notes VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_po_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_po_supplier
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_po_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_po_created_by
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_po_facility_status (facility_id, status),
  INDEX idx_po_expected_delivery (expected_delivery_date)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 8. AI Demand Forecasts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS demand_forecasts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  forecast_date DATE NOT NULL,
  horizon_days INT UNSIGNED NOT NULL DEFAULT 30,
  predicted_demand DECIMAL(12, 2) NOT NULL,
  confidence_score DECIMAL(5, 2) NULL,
  model_version VARCHAR(60) NULL,
  factors_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_forecasts_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_forecasts_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_forecast_facility_med_date_horizon (facility_id, medicine_id, forecast_date, horizon_days),
  INDEX idx_forecasts_facility_date (facility_id, forecast_date)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 9. Inter-Facility Stock Transfer Requests
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transfer_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  from_facility_id BIGINT UNSIGNED NOT NULL,
  to_facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NULL,
  requested_by BIGINT UNSIGNED NULL,
  quantity_requested INT UNSIGNED NOT NULL,
  quantity_approved INT UNSIGNED NULL,
  source_approved BOOLEAN NOT NULL DEFAULT FALSE,
  destination_approved BOOLEAN NOT NULL DEFAULT FALSE,
  stock_reserved BOOLEAN NOT NULL DEFAULT FALSE,
  quantity_dispatched INT UNSIGNED NULL,
  quantity_received INT UNSIGNED NULL,
  urgency ENUM('normal', 'high', 'critical') NOT NULL DEFAULT 'normal',
  status ENUM(
    'suggested',
    'awaiting_approval',
    'approved',
    'dispatched',
    'received',
    'completed',
    'rejected',
    'cancelled',
    'pending',
    'in_transit'
  ) NOT NULL DEFAULT 'suggested',
  reason VARCHAR(500) NULL,
  discrepancy_notes VARCHAR(500) NULL,
  needed_by_date DATE NULL,
  dispatched_at TIMESTAMP NULL,
  received_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_transfer_from_facility
    FOREIGN KEY (from_facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_transfer_to_facility
    FOREIGN KEY (to_facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_transfer_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_transfer_batch
    FOREIGN KEY (batch_id) REFERENCES medicine_batches(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_transfer_requested_by
    FOREIGN KEY (requested_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_transfer_from_status (from_facility_id, status),
  INDEX idx_transfer_to_status (to_facility_id, status)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 10. Transfer Approvals & Decision History
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transfer_approvals (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transfer_request_id BIGINT UNSIGNED NOT NULL,
  approved_by BIGINT UNSIGNED NULL,
  decision ENUM(
    'proposed',
    'source_approved',
    'destination_approved',
    'approved',
    'dispatched',
    'received',
    'completed',
    'rejected',
    'cancelled'
  ) NOT NULL,
  remarks VARCHAR(500) NULL,
  decided_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_approval_transfer
    FOREIGN KEY (transfer_request_id) REFERENCES transfer_requests(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_approval_user
    FOREIGN KEY (approved_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_approval_transfer (transfer_request_id)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 11. Facility Notifications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  type ENUM('expiry_alert', 'low_stock', 'transfer_request', 'transfer_update', 'procurement', 'ai_insight', 'system') NOT NULL DEFAULT 'system',
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_notifications_facility_read (facility_id, is_read, created_at)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 12. AI Operational Insights
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_insights (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id BIGINT UNSIGNED NOT NULL,
  medicine_id BIGINT UNSIGNED NULL,
  insight_type ENUM('stockout_risk', 'expiry_risk', 'surplus_redistribution', 'demand_spike', 'procurement_recommendation', 'general') NOT NULL DEFAULT 'general',
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
  is_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  metadata_json JSON NULL,
  expires_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_insights_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_insights_medicine
    FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    ON DELETE SET NULL,
  INDEX idx_insights_facility_created (facility_id, is_dismissed, created_at)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 13. Security & Compliance Audit Logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  facility_id BIGINT UNSIGNED NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  details_json JSON NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_audit_facility
    FOREIGN KEY (facility_id) REFERENCES facilities(id)
    ON DELETE SET NULL,
  INDEX idx_audit_facility_created (facility_id, created_at),
  INDEX idx_audit_user_created (user_id, created_at),
  INDEX idx_audit_action (action)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 14. Facility Requests for New Catalogue Medicines
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 15. Network Shortage Needs Broadcast Board
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 16. Network Surplus Stock Broadcast Board
-- ----------------------------------------------------------------------------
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

-- ============================================================================
-- Verification Queries
-- ============================================================================
SHOW DATABASES LIKE 'medbridge';
SHOW TABLES IN medbridge;
