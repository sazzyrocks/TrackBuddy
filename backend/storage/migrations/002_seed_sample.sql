-- Optional TrackBuddy Sample Seed Data (002_seed_sample.sql)
-- Matches the realistic frontend mock data for testing queries in MySQL Workbench.

USE trackbuddy;

INSERT INTO users (id, name, email, password_hash, default_currency) VALUES
  (1, 'Aarav Mehta', 'aarav@trackbuddy.app', '$pbkdf2$demo_hash_placeholder', 'USD'),
  (2, 'Priya Nair', 'priya@trackbuddy.app', '$pbkdf2$demo_hash_placeholder', 'USD'),
  (3, 'Rohan Kapoor', 'rohan@trackbuddy.app', '$pbkdf2$demo_hash_placeholder', 'USD'),
  (4, 'Maya Lin', 'maya@trackbuddy.app', '$pbkdf2$demo_hash_placeholder', 'USD'),
  (5, 'Samir Patel', 'samir@trackbuddy.app', '$pbkdf2$demo_hash_placeholder', 'USD')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO expense_groups (id, name, category, created_by) VALUES
  (1, 'Goa Winter Escape', 'Trips', 1),
  (2, 'Maple Street Apt 4B', 'Home', 1),
  (3, 'Weekend Ramen & Trivia', 'Friends', 1),
  (4, 'Priya''s Rooftop Birthday', 'Events', 2)
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT IGNORE INTO group_members (group_id, user_id, role) VALUES
  (1, 1, 'admin'), (1, 2, 'member'), (1, 3, 'member'), (1, 4, 'member'),
  (2, 1, 'admin'), (2, 3, 'member'), (2, 5, 'member'),
  (3, 1, 'admin'), (3, 2, 'member'), (3, 4, 'member'),
  (4, 2, 'admin'), (4, 1, 'member'), (4, 3, 'member'), (4, 4, 'member'), (4, 5, 'member');

INSERT INTO expenses (id, group_id, paid_by, title, description, amount_cents, category, split_type, expense_date) VALUES
  (1, 1, 1, 'Beachfront Villa Deposit', '3-night beachfront villa booking', 84000, 'Stay', 'EQUAL', '2026-12-08'),
  (2, 2, 3, 'Fiber Internet & Electricity', 'Monthly apartment utilities', 15900, 'Utilities', 'EQUAL', '2026-12-07'),
  (3, 3, 1, 'Midnight Izakaya Dinner', 'Ramen, gyoza, and drinks', 16200, 'Dining', 'PERCENT', '2026-12-05'),
  (4, 1, 4, 'Scooter Rentals (3 days)', '3 scooters for Goa coastal ride (Priya excluded)', 12000, 'Transport', 'EQUAL', '2026-12-04')
ON DUPLICATE KEY UPDATE title = VALUES(title);

INSERT IGNORE INTO expense_splits (expense_id, user_id, share_cents, percentage_bps) VALUES
  -- Expense 1: $840.00 split equally among 4 ($210.00 each)
  (1, 1, 21000, NULL), (1, 2, 21000, NULL), (1, 3, 21000, NULL), (1, 4, 21000, NULL),
  -- Expense 2: $159.00 split equally among 3 ($53.00 each)
  (2, 1, 5300, NULL), (2, 3, 5300, NULL), (2, 5, 5300, NULL),
  -- Expense 3: $162.00 percentage split (33.34%, 33.33%, 33.33%)
  (3, 1, 5401, 3334), (3, 2, 5400, 3333), (3, 4, 5399, 3333),
  -- Expense 4: $120.00 split equally among 3 (Priya excluded -> $40.00 each)
  (4, 1, 4000, NULL), (4, 3, 4000, NULL), (4, 4, 4000, NULL);

INSERT INTO settlements (id, group_id, from_user_id, to_user_id, amount_cents, status, note, settled_at) VALUES
  (1, 2, 5, 1, 4200, 'SETTLED', 'Settled November groceries', '2026-12-06 18:30:00')
ON DUPLICATE KEY UPDATE note = VALUES(note);
