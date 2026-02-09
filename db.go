package main

import (
	"database/sql"

	_ "modernc.org/sqlite"
)

func openDB(filename string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", filename)
	if err != nil {
		return nil, err
	}
	_, _ = db.Exec(`PRAGMA journal_mode=WAL;`)
	_, _ = db.Exec(`PRAGMA foreign_keys=ON;`)
	return db, nil
}

func migrate(db *sql.DB) error {
	// Create sessions table with clean schema including billing fields
	// No backward compatibility needed - this is the first public release
	// Billing amounts are stored in minor units (cents/grosze) with their currency
	_, err := db.Exec(`
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT NULL,
  amount INTEGER DEFAULT 0,
  amount_currency TEXT DEFAULT NULL,
  pricing_mode TEXT DEFAULT NULL,
  discount_disability INTEGER DEFAULT 0,
  discount_kdr INTEGER DEFAULT 0,
  billed_minutes INTEGER DEFAULT 0,
  base_amount INTEGER DEFAULT 0,
  base_amount_currency TEXT DEFAULT NULL,
  applied_discount_ids TEXT DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_card ON sessions(card_id);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(ended_at);

CREATE TABLE IF NOT EXISTS discounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT NULL,
  type TEXT NOT NULL,
  value INTEGER NOT NULL,
  applies_to_hourly INTEGER DEFAULT 1,
  applies_to_unlimited INTEGER DEFAULT 1,
  is_active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS pricing (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  weekday_hourly_rate INTEGER NOT NULL DEFAULT 2000,
  weekday_unlimited_rate INTEGER NOT NULL DEFAULT 3800,
  weekend_hourly_rate INTEGER NOT NULL DEFAULT 2500,
  weekend_unlimited_rate INTEGER NOT NULL DEFAULT 4800,
  default_currency TEXT NOT NULL DEFAULT 'PLN'
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`)
	if err != nil {
		return err
	}

	// Initialize default pricing if not exists
	_, err = db.Exec(`
		INSERT OR IGNORE INTO pricing (id, weekday_hourly_rate, weekday_unlimited_rate, weekend_hourly_rate, weekend_unlimited_rate, default_currency)
		VALUES (1, 2000, 3800, 2500, 4800, 'PLN')
	`)
	return err
}
