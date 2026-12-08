-- ============================================================================
-- MEDBRIDGE — Phase 6 Non-Destructive Migration
-- Expands transfer_requests & transfer_approvals for complete 9-step workflow,
-- and adds facility contact/address & user notification preferences.
-- ============================================================================

USE medbridge;

ALTER TABLE facilities
  ADD COLUMN address_line VARCHAR(255) NULL AFTER facility_type,
  ADD COLUMN contact_phone VARCHAR(20) NULL AFTER longitude,
  ADD COLUMN contact_email VARCHAR(150) NULL AFTER contact_phone;

ALTER TABLE users
  ADD COLUMN notification_prefs_json JSON NULL AFTER is_active;

ALTER TABLE transfer_requests
  MODIFY COLUMN status ENUM(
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
  ADD COLUMN source_approved BOOLEAN NOT NULL DEFAULT FALSE AFTER quantity_approved,
  ADD COLUMN destination_approved BOOLEAN NOT NULL DEFAULT FALSE AFTER source_approved,
  ADD COLUMN stock_reserved BOOLEAN NOT NULL DEFAULT FALSE AFTER destination_approved,
  ADD COLUMN quantity_dispatched INT UNSIGNED NULL AFTER stock_reserved,
  ADD COLUMN quantity_received INT UNSIGNED NULL AFTER quantity_dispatched,
  ADD COLUMN discrepancy_notes VARCHAR(500) NULL AFTER reason,
  ADD COLUMN dispatched_at TIMESTAMP NULL AFTER needed_by_date,
  ADD COLUMN received_at TIMESTAMP NULL AFTER dispatched_at;

ALTER TABLE transfer_approvals
  MODIFY COLUMN decision ENUM(
    'proposed',
    'source_approved',
    'destination_approved',
    'approved',
    'dispatched',
    'received',
    'completed',
    'rejected',
    'cancelled'
  ) NOT NULL;
