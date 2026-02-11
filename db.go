package main

import (
	"database/sql"
	"fmt"

	_ "modernc.org/sqlite"
)

const targetSchemaVersion = 2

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
	if err := createBaseSchema(db); err != nil {
		return err
	}

	currentVersion, err := getSchemaVersion(db)
	if err != nil {
		return err
	}

	if currentVersion < targetSchemaVersion {
		if err := addParticipantsCount(db); err != nil {
			return err
		}
		if err := setSchemaVersion(db, targetSchemaVersion); err != nil {
			return err
		}
	}

	return nil
}

func createBaseSchema(db *sql.DB) error {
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
  applied_discount_ids TEXT DEFAULT NULL,
  participants_count INTEGER NOT NULL DEFAULT 1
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

	_, err = db.Exec(`
    INSERT OR IGNORE INTO pricing (id, weekday_hourly_rate, weekday_unlimited_rate, weekend_hourly_rate, weekend_unlimited_rate, default_currency)
    VALUES (1, 2000, 3800, 2500, 4800, 'PLN')
  `)
	return err
}

func getSchemaVersion(db *sql.DB) (int, error) {
	var version int
	err := db.QueryRow(`SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'schema_version'`).Scan(&version)
	if err == sql.ErrNoRows {
		return 1, nil // base version for existing installs
	}
	if err != nil {
		return 0, err
	}
	if version == 0 {
		return 1, nil
	}
	return version, nil
}

func setSchemaVersion(db *sql.DB, version int) error {
	if version < 1 {
		return fmt.Errorf("schema version must be positive, got %d", version)
	}
	_, err := db.Exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('schema_version', ?)`, version)
	return err
}

func addParticipantsCount(db *sql.DB) error {
	exists, err := columnExists(db, "sessions", "participants_count")
	if err != nil {
		return err
	}
	if exists {
		return nil
	}

	if _, err := db.Exec(`ALTER TABLE sessions ADD COLUMN participants_count INTEGER NOT NULL DEFAULT 1`); err != nil {
		return err
	}
	_, err = db.Exec(`UPDATE sessions SET participants_count = 1 WHERE participants_count IS NULL`)
	return err
}

func columnExists(db *sql.DB, table string, column string) (bool, error) {
	rows, err := db.Query(`PRAGMA table_info(` + table + `)`)
	if err != nil {
		return false, err
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name string
		var ctype string
		var notnull int
		var dfltValue sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dfltValue, &pk); err != nil {
			return false, err
		}
		if name == column {
			return true, nil
		}
	}

	if err := rows.Err(); err != nil {
		return false, err
	}

	return false, nil
}
