-- TrackBuddy MySQL 8.0 Schema (001_init.sql)
-- Monetary amounts are stored as signed integer cents (BIGINT) to prevent floating-point drift.
-- Group table is named `expense_groups` because `GROUPS` is a reserved keyword in MySQL 8.0.

CREATE DATABASE IF NOT EXISTS trackbuddy
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE trackbuddy;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  default_currency CHAR(3) NOT NULL DEFAULT 'USD',
  monthly_budget_cents BIGINT NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_resets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_password_resets_token (token_hash),
  KEY idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expense_groups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(140) NOT NULL,
  category ENUM('Trips', 'Home', 'Friends', 'Events') NOT NULL DEFAULT 'Friends',
  budget_cents BIGINT NULL DEFAULT NULL,
  status ENUM('ACTIVE', 'SETTLED') NOT NULL DEFAULT 'ACTIVE',
  default_split_type ENUM('EQUAL', 'EXACT', 'PERCENT') NOT NULL DEFAULT 'EQUAL',
  settled_at TIMESTAMP NULL DEFAULT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_groups_created_by (created_by),
  CONSTRAINT fk_groups_created_by
    FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_members (
  group_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role ENUM('admin', 'member') NOT NULL DEFAULT 'member',
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, user_id),
  KEY idx_group_members_user (user_id),
  CONSTRAINT fk_group_members_group
    FOREIGN KEY (group_id) REFERENCES expense_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_group_members_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_id BIGINT UNSIGNED NOT NULL,
  paid_by BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  amount_cents BIGINT NOT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'General',
  split_type ENUM('EQUAL', 'EXACT', 'PERCENT') NOT NULL DEFAULT 'EQUAL',
  expense_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_expenses_group_date (group_id, expense_date DESC),
  KEY idx_expenses_paid_by (paid_by),
  KEY idx_expenses_category (category),
  CONSTRAINT chk_expenses_amount_positive CHECK (amount_cents > 0),
  CONSTRAINT fk_expenses_group
    FOREIGN KEY (group_id) REFERENCES expense_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_expenses_paid_by
    FOREIGN KEY (paid_by) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expense_splits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  expense_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  share_cents BIGINT NOT NULL,
  percentage_bps INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_expense_splits_expense_user (expense_id, user_id),
  KEY idx_expense_splits_user (user_id),
  CONSTRAINT chk_expense_splits_non_negative CHECK (share_cents >= 0),
  CONSTRAINT fk_expense_splits_expense
    FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE,
  CONSTRAINT fk_expense_splits_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settlements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_id BIGINT UNSIGNED NOT NULL,
  from_user_id BIGINT UNSIGNED NOT NULL,
  to_user_id BIGINT UNSIGNED NOT NULL,
  amount_cents BIGINT NOT NULL,
  status ENUM('PENDING', 'SETTLED') NOT NULL DEFAULT 'SETTLED',
  note VARCHAR(255) NULL,
  settled_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_settlements_group_status (group_id, status),
  KEY idx_settlements_from_user (from_user_id),
  KEY idx_settlements_to_user (to_user_id),
  CONSTRAINT chk_settlements_amount_positive CHECK (amount_cents > 0),
  CONSTRAINT chk_settlements_distinct_users CHECK (from_user_id <> to_user_id),
  CONSTRAINT fk_settlements_group
    FOREIGN KEY (group_id) REFERENCES expense_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_settlements_from_user
    FOREIGN KEY (from_user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT fk_settlements_to_user
    FOREIGN KEY (to_user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB;
