package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// App is the Wails backend.
type App struct {
	ctx context.Context
	db  *sql.DB
}

// NewApp creates a new App application struct.
func NewApp() *App {
	return &App{}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	dataDir, err := getAppDataDir()
	if err != nil {
		panic(err)
	}

	if _, err := ensureLogsDir(dataDir); err != nil {
		panic(err)
	}

	dbPath := filepath.Join(dataDir, dbFileName)
	db, err := openDB(dbPath)
	if err != nil {
		panic(err)
	}
	if err := migrate(db); err != nil {
		panic(err)
	}
	a.db = db

	// Load init file if available (only on first run)
	_ = a.loadInitFile()
}

// ----- DTOs exposed to frontend -----

type Session struct {
	ID                int64  `json:"id"`
	CardID            string `json:"cardId"`
	StartedAt         string `json:"startedAt"`
	Duration          int64  `json:"durationSec"`
	ParticipantsCount int64  `json:"participantsCount"`
}

type SessionHistoryItem struct {
	ID                 int64  `json:"id"`
	CardID             string `json:"cardId"`
	StartedAt          string `json:"startedAt"`
	EndedAt            string `json:"endedAt"`
	DurationSec        int64  `json:"durationSec"`
	Amount             int    `json:"amount"`
	AmountCurrency     string `json:"amountCurrency"`
	PricingMode        string `json:"pricingMode"`
	DiscountDisability int    `json:"discountDisability"`
	DiscountKDR        int    `json:"discountKdr"`
	BilledMinutes      int    `json:"billedMinutes"`
	BaseAmount         int    `json:"baseAmount"`
	BaseAmountCurrency string `json:"baseAmountCurrency"`
	ParticipantsCount  int    `json:"participantsCount"`
}

type Pricing struct {
	WeekdayHourlyRate    int64  `json:"weekdayHourlyRate"`
	WeekdayUnlimitedRate int64  `json:"weekdayUnlimitedRate"`
	WeekendHourlyRate    int64  `json:"weekendHourlyRate"`
	WeekendUnlimitedRate int64  `json:"weekendUnlimitedRate"`
	DefaultCurrency      string `json:"defaultCurrency"`
}

type Discount struct {
	ID                 int64  `json:"id"`
	Name               string `json:"name"`
	Description        string `json:"description"`
	Type               string `json:"type"` // "percent", "fixed_money", "fixed_minutes"
	Value              int64  `json:"value"`
	AppliesToHourly    int    `json:"appliesToHourly"`    // 0/1
	AppliesToUnlimited int    `json:"appliesToUnlimited"` // 0/1
	IsActive           int    `json:"isActive"`           // 0/1
	CreatedAt          string `json:"createdAt"`
	UpdatedAt          string `json:"updatedAt"`
	DeletedAt          string `json:"deletedAt,omitempty"` // NULL if not deleted
}

type BillingPayload struct {
	StartedAt          string  `json:"startedAt"`
	DurationSeconds    int64   `json:"durationSeconds"`
	PricingMode        string  `json:"pricingMode"`
	DiscountDisability bool    `json:"discountDisability"`
	DiscountKDR        bool    `json:"discountKdr"`
	DiscountIDs        []int64 `json:"discountIds"` // New: IDs of selected discounts
	ParticipantsCount  int64   `json:"participantsCount"`
}

type FeeCalculation struct {
	Amount             int64   `json:"amount"`
	AmountCurrency     string  `json:"amountCurrency"`
	BaseAmount         int64   `json:"baseAmount"`
	BaseAmountCurrency string  `json:"baseAmountCurrency"`
	BilledMinutes      int64   `json:"billedMinutes"`
	PricingMode        string  `json:"pricingMode"`
	DiscountDisability bool    `json:"discountDisability"`
	DiscountKDR        bool    `json:"discountKdr"`
	AppliedDiscountIDs []int64 `json:"appliedDiscountIds"` // New: IDs that were actually applied
	IsWeekend          bool    `json:"isWeekend"`
	RateUsed           int64   `json:"rateUsed"`
	ParticipantsCount  int64   `json:"participantsCount"`
}

type PagedResult struct {
	Items interface{} `json:"items"`
	Total int         `json:"total"`
}

// StartSession creates a new session for a card ID.
// Returns error if an active session already exists for this card_id.
func (a *App) StartSession(cardID string, participantsCount int64) (*Session, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}

	cardID = normalizeCardID(cardID)
	if cardID == "" {
		return nil, errors.New("empty card ID")
	}

	if participantsCount == 0 {
		participantsCount = 1
	}
	if participantsCount < 1 {
		return nil, errors.New("participants count must be at least 1")
	}

	tx, err := a.db.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	now := time.Now().UTC()

	// Check if there's already an active session for this card_id.
	var existingID int64
	err = tx.QueryRow(
		`SELECT id FROM sessions WHERE card_id=? AND ended_at IS NULL LIMIT 1`,
		cardID,
	).Scan(&existingID)
	if err == nil {
		// Active session already exists.
		_ = tx.Rollback()
		return nil, errors.New("active session already exists for this card")
	}
	if err != sql.ErrNoRows {
		return nil, err
	}

	// Create new session.
	res, err := tx.Exec(
		`INSERT INTO sessions(card_id, started_at, participants_count) VALUES(?, ?, ?)`,
		cardID, now.Format(time.RFC3339), participantsCount,
	)
	if err != nil {
		return nil, err
	}
	sessionID, err := res.LastInsertId()
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	// Fetch the created session.
	session, err := a.getSessionByID(sessionID)
	if err != nil {
		return nil, err
	}

	return &session, nil
}

// StopSession ends an active session by session ID.
func (a *App) StopSession(sessionID int64) error {
	if a.db == nil {
		return errors.New("database not ready")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	_, err := a.db.Exec(`
		UPDATE sessions
		SET ended_at=?
		WHERE id=? AND ended_at IS NULL
	`, now, sessionID)
	return err
}

// StopSessionByCardID stops the active session for a given card ID.
// Returns error if no active session exists for this card.
func (a *App) StopSessionByCardID(cardID string) error {
	if a.db == nil {
		return errors.New("database not ready")
	}

	cardID = normalizeCardID(cardID)
	if cardID == "" {
		return errors.New("empty card ID")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	result, err := a.db.Exec(`
		UPDATE sessions
		SET ended_at=?
		WHERE card_id=? AND ended_at IS NULL
	`, now, cardID)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return errors.New("no active session found for this card")
	}

	return nil
}

// GetActiveSessionByCardID returns the active session for a card ID, or nil if none exists.
func (a *App) GetActiveSessionByCardID(cardID string) (*Session, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}

	cardID = normalizeCardID(cardID)
	if cardID == "" {
		return nil, errors.New("empty card ID")
	}

	var s Session
	err := a.db.QueryRow(`
		SELECT s.id, s.card_id, s.started_at, COALESCE(s.participants_count, 1)
		FROM sessions s
		WHERE s.card_id=? AND s.ended_at IS NULL
		ORDER BY s.id DESC
		LIMIT 1
	`, cardID).Scan(&s.ID, &s.CardID, &s.StartedAt, &s.ParticipantsCount)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	startedAt, _ := time.Parse(time.RFC3339, s.StartedAt)
	s.Duration = int64(time.Since(startedAt).Seconds())
	if s.Duration < 0 {
		s.Duration = 0
	}
	return &s, nil
}

func (a *App) ListActiveSessions() ([]Session, error) {
	rows, err := a.db.Query(`
		SELECT s.id, s.card_id, s.started_at, COALESCE(s.participants_count, 1)
		FROM sessions s
		WHERE s.ended_at IS NULL
		ORDER BY s.started_at ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	now := time.Now().UTC()
	var out []Session
	for rows.Next() {
		var s Session
		if err := rows.Scan(&s.ID, &s.CardID, &s.StartedAt, &s.ParticipantsCount); err != nil {
			return nil, err
		}
		startedAt, _ := time.Parse(time.RFC3339, s.StartedAt)
		s.Duration = int64(now.Sub(startedAt).Seconds())
		if s.Duration < 0 {
			s.Duration = 0
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (a *App) ListActiveSessionsPaged(limit int, offset int) (PagedResult, error) {
	if a.db == nil {
		return PagedResult{}, errors.New("database not ready")
	}

	// Get total count
	var total int
	err := a.db.QueryRow(`SELECT COUNT(*) FROM sessions WHERE ended_at IS NULL`).Scan(&total)
	if err != nil {
		return PagedResult{}, err
	}

	// Get paginated results
	rows, err := a.db.Query(`
		SELECT s.id, s.card_id, s.started_at, COALESCE(s.participants_count, 1)
		FROM sessions s
		WHERE s.ended_at IS NULL
		ORDER BY s.started_at ASC
		LIMIT ? OFFSET ?
	`, limit, offset)
	if err != nil {
		return PagedResult{}, err
	}
	defer rows.Close()

	now := time.Now().UTC()
	var items []Session
	for rows.Next() {
		var s Session
		if err := rows.Scan(&s.ID, &s.CardID, &s.StartedAt, &s.ParticipantsCount); err != nil {
			return PagedResult{}, err
		}
		startedAt, _ := time.Parse(time.RFC3339, s.StartedAt)
		s.Duration = int64(now.Sub(startedAt).Seconds())
		if s.Duration < 0 {
			s.Duration = 0
		}
		items = append(items, s)
	}

	return PagedResult{Items: items, Total: total}, rows.Err()
}

func (a *App) ForceStop(sessionID int64) error {
	return a.StopSession(sessionID)
}

// ListSessionHistory returns paginated session history with optional filtering.
// limit: max rows to return (default 100 if 0)
// offset: pagination offset
// fromISO, toISO: filter by started_at date range (ISO format, both optional)
// query: search in card_id
func (a *App) ListSessionHistory(limit int, offset int, fromISO string, toISO string, query string) ([]SessionHistoryItem, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}

	if limit <= 0 {
		limit = 100
	}

	where := []string{}
	args := []interface{}{}

	// Date range filter: started_at within range
	if fromISO != "" {
		where = append(where, "s.started_at >= ?")
		args = append(args, fromISO)
	}
	if toISO != "" {
		where = append(where, "s.started_at <= ?")
		args = append(args, toISO)
	}

	// Search filter: query in card_id
	if query != "" {
		searchPattern := "%" + query + "%"
		where = append(where, "(s.card_id LIKE ?)")
		args = append(args, searchPattern)
	}

	whereClause := ""
	if len(where) > 0 {
		whereClause = "WHERE " + strings.Join(where, " AND ")
	}

	querySQL := `
		SELECT s.id, s.card_id, s.started_at, COALESCE(s.ended_at, ''), COALESCE(s.participants_count, 1)
		FROM sessions s
		` + whereClause + `
		ORDER BY s.started_at DESC
		LIMIT ? OFFSET ?
	`
	args = append(args, limit, offset)

	rows, err := a.db.Query(querySQL, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []SessionHistoryItem
	for rows.Next() {
		var item SessionHistoryItem
		if err := rows.Scan(&item.ID, &item.CardID, &item.StartedAt, &item.EndedAt, &item.ParticipantsCount); err != nil {
			return nil, err
		}
		item.DurationSec = computeDurationSeconds(item.StartedAt, item.EndedAt)
		out = append(out, item)
	}
	return out, rows.Err()
}

// ListSessionHistoryPaged returns paginated session history with filtering.
func (a *App) ListSessionHistoryPaged(limit int, offset int, fromISO string, toISO string, query string) (PagedResult, error) {
	if a.db == nil {
		return PagedResult{}, errors.New("database not ready")
	}

	if limit <= 0 {
		limit = 50
	}

	where := []string{}
	args := []interface{}{}

	// Date range filter: started_at within range
	if fromISO != "" {
		where = append(where, "s.started_at >= ?")
		args = append(args, fromISO)
	}
	if toISO != "" {
		where = append(where, "s.started_at <= ?")
		args = append(args, toISO)
	}

	// Search filter: query in card_id
	if query != "" {
		searchPattern := "%" + query + "%"
		where = append(where, "(s.card_id LIKE ?)")
		args = append(args, searchPattern)
	}

	whereClause := ""
	if len(where) > 0 {
		whereClause = "WHERE " + strings.Join(where, " AND ")
	}

	// Get total count
	countQuery := `SELECT COUNT(*) FROM sessions s ` + whereClause
	var total int
	err := a.db.QueryRow(countQuery, args...).Scan(&total)
	if err != nil {
		return PagedResult{}, err
	}

	// Get paginated results
	selectQuery := `
		SELECT s.id, s.card_id, s.started_at, COALESCE(s.ended_at, ''),
		       COALESCE(s.amount, 0), COALESCE(s.amount_currency, ''), 
		       COALESCE(s.pricing_mode, ''),
		       COALESCE(s.discount_disability, 0), COALESCE(s.discount_kdr, 0),
		       COALESCE(s.billed_minutes, 0), COALESCE(s.base_amount, 0), 
		       COALESCE(s.base_amount_currency, ''), COALESCE(s.participants_count, 1)
		FROM sessions s
		` + whereClause + `
		ORDER BY s.started_at DESC
		LIMIT ? OFFSET ?
	`
	selectArgs := append(args, limit, offset)

	rows, err := a.db.Query(selectQuery, selectArgs...)
	if err != nil {
		return PagedResult{}, err
	}
	defer rows.Close()

	var items []SessionHistoryItem
	for rows.Next() {
		var item SessionHistoryItem
		if err := rows.Scan(&item.ID, &item.CardID, &item.StartedAt, &item.EndedAt,
			&item.Amount, &item.AmountCurrency, &item.PricingMode,
			&item.DiscountDisability, &item.DiscountKDR,
			&item.BilledMinutes, &item.BaseAmount, &item.BaseAmountCurrency, &item.ParticipantsCount); err != nil {
			return PagedResult{}, err
		}
		item.DurationSec = computeDurationSeconds(item.StartedAt, item.EndedAt)
		items = append(items, item)
	}

	if err = rows.Err(); err != nil {
		return PagedResult{}, err
	}

	return PagedResult{Items: items, Total: total}, nil
}

// ---- internal helpers ----

func (a *App) getSessionByID(sessionID int64) (Session, error) {
	var s Session
	err := a.db.QueryRow(`
		SELECT id, card_id, started_at, COALESCE(participants_count, 1)
		FROM sessions
		WHERE id=?
	`, sessionID).Scan(&s.ID, &s.CardID, &s.StartedAt, &s.ParticipantsCount)
	if err != nil {
		return Session{}, err
	}
	startedAt, _ := time.Parse(time.RFC3339, s.StartedAt)
	s.Duration = int64(time.Since(startedAt).Seconds())
	if s.Duration < 0 {
		s.Duration = 0
	}
	return s, nil
}

// GetPricing returns the current pricing configuration
func (a *App) GetPricing() (*Pricing, error) {
	var p Pricing
	err := a.db.QueryRow(`
		SELECT weekday_hourly_rate, weekday_unlimited_rate, 
		       weekend_hourly_rate, weekend_unlimited_rate, 
		       default_currency
		FROM pricing WHERE id = 1
	`).Scan(&p.WeekdayHourlyRate, &p.WeekdayUnlimitedRate,
		&p.WeekendHourlyRate, &p.WeekendUnlimitedRate,
		&p.DefaultCurrency)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// UpdatePricing updates the pricing configuration
func (a *App) UpdatePricing(p Pricing) error {
	_, err := a.db.Exec(`
		UPDATE pricing 
		SET weekday_hourly_rate = ?, weekday_unlimited_rate = ?,
		    weekend_hourly_rate = ?, weekend_unlimited_rate = ?,
		    default_currency = ?
		WHERE id = 1
	`, p.WeekdayHourlyRate, p.WeekdayUnlimitedRate,
		p.WeekendHourlyRate, p.WeekendUnlimitedRate,
		p.DefaultCurrency)
	return err
}

// GetCurrency returns the currently configured default currency code
func (a *App) GetCurrency() (string, error) {
	var currency string
	err := a.db.QueryRow("SELECT default_currency FROM pricing WHERE id = 1").Scan(&currency)
	if err != nil {
		return "PLN", err
	}
	return currency, nil
}

// SetCurrency updates the default currency code for new billing operations
func (a *App) SetCurrency(currencyCode string) error {
	_, err := a.db.Exec("UPDATE pricing SET default_currency = ? WHERE id = 1", currencyCode)
	return err
}

// CalculateFee calculates session fee with discount logic
func (a *App) CalculateFee(payload BillingPayload) (*FeeCalculation, error) {
	participantsCount := payload.ParticipantsCount
	if participantsCount == 0 {
		participantsCount = 1
	}
	if participantsCount < 1 {
		return nil, errors.New("participants count must be at least 1")
	}

	// Get pricing configuration
	pricing, err := a.GetPricing()
	if err != nil {
		return nil, err
	}

	// Parse start time to determine weekend vs weekday
	startTime, err := time.Parse(time.RFC3339, payload.StartedAt)
	if err != nil {
		return nil, err
	}

	// Check if weekend (Saturday or Sunday)
	isWeekend := startTime.Weekday() == time.Saturday || startTime.Weekday() == time.Sunday

	// Calculate duration in minutes (round up - charge for every started minute)
	// Using integer ceiling division: ceil(seconds / 60) = (seconds + 59) / 60
	durationMinutes := (payload.DurationSeconds + 59) / 60

	// Load selected discounts from database
	var appliedDiscountIDs []int64
	var minDiscount int64 = 0
	var percentDiscount float64 = 0
	var moneyDiscount int64 = 0

	if len(payload.DiscountIDs) > 0 {
		// Build placeholders for IN query
		placeholders := make([]string, len(payload.DiscountIDs))
		args := make([]interface{}, len(payload.DiscountIDs))
		for i, id := range payload.DiscountIDs {
			placeholders[i] = "?"
			args[i] = id
		}

		query := "SELECT id, type, value, applies_to_hourly, applies_to_unlimited FROM discounts WHERE id IN (" + strings.Join(placeholders, ",") + ") AND is_active = 1 AND deleted_at IS NULL"
		rows, err := a.db.Query(query, args...)
		if err != nil {
			return nil, err
		}
		defer rows.Close()

		for rows.Next() {
			var id int64
			var discountType string
			var value int64
			var appliesToHourly bool
			var appliesToUnlimited bool

			if err := rows.Scan(&id, &discountType, &value, &appliesToHourly, &appliesToUnlimited); err != nil {
				return nil, err
			}

			// Check if discount applies to this pricing mode
			applicable := false
			if payload.PricingMode == "hourly" && appliesToHourly {
				applicable = true
			} else if payload.PricingMode == "unlimited" && appliesToUnlimited {
				applicable = true
			}

			if !applicable {
				continue // Skip this discount for this pricing mode
			}

			// Accumulate discount by type
			switch discountType {
			case "fixed_minutes":
				minDiscount += value
				appliedDiscountIDs = append(appliedDiscountIDs, id)
			case "percent":
				percentDiscount += float64(value)
				appliedDiscountIDs = append(appliedDiscountIDs, id)
			case "fixed_money":
				moneyDiscount += value
				appliedDiscountIDs = append(appliedDiscountIDs, id)
			}
		}
		if err := rows.Err(); err != nil {
			return nil, err
		}
	}

	// Apply minutes discount (only in hourly mode, already filtered above)
	billedMinutes := durationMinutes
	if minDiscount > 0 && payload.PricingMode == "hourly" {
		if billedMinutes >= minDiscount {
			billedMinutes -= minDiscount
		} else {
			billedMinutes = 0
		}
	}

	// Calculate base amount based on pricing mode
	var baseAmount int64
	var rateUsed int64

	if payload.PricingMode == "unlimited" {
		// Unlimited mode: fixed price
		if isWeekend {
			baseAmount = pricing.WeekendUnlimitedRate
			rateUsed = pricing.WeekendUnlimitedRate
		} else {
			baseAmount = pricing.WeekdayUnlimitedRate
			rateUsed = pricing.WeekdayUnlimitedRate
		}
	} else { // "hourly"
		// Hourly mode: charge per-minute proportionally with proper rounding
		var hourlyRate int64
		if isWeekend {
			hourlyRate = pricing.WeekendHourlyRate
			rateUsed = pricing.WeekendHourlyRate
		} else {
			hourlyRate = pricing.WeekdayHourlyRate
			rateUsed = pricing.WeekdayHourlyRate
		}
		// Calculate proportional amount per-minute with half-up rounding
		// Formula: (billed_minutes * hourly_rate + 30) / 60
		baseAmount = (billedMinutes*hourlyRate + 30) / 60
	}

	// Apply percent discount(s) with proper rounding
	finalAmount := baseAmount
	if percentDiscount > 0 {
		// Apply percent discount: amount - (amount * percent / 100)
		// With half-up rounding: (amount * (100 - percent) + 50) / 100
		percentRemaining := 100 - percentDiscount
		finalAmount = (finalAmount*int64(percentRemaining) + 50) / 100
	}

	// Apply money discount(s) (stack/sum them)
	if moneyDiscount > 0 {
		if finalAmount >= moneyDiscount {
			finalAmount -= moneyDiscount
		} else {
			finalAmount = 0
		}
	}

	finalAmount = finalAmount * participantsCount
	baseAmount = baseAmount * participantsCount

	return &FeeCalculation{
		Amount:             finalAmount,
		AmountCurrency:     pricing.DefaultCurrency,
		BaseAmount:         baseAmount,
		BaseAmountCurrency: pricing.DefaultCurrency,
		BilledMinutes:      billedMinutes,
		PricingMode:        payload.PricingMode,
		DiscountDisability: false, // Deprecated, kept for backwards compatibility
		DiscountKDR:        false, // Deprecated, kept for backwards compatibility
		IsWeekend:          isWeekend,
		RateUsed:           rateUsed,
		AppliedDiscountIDs: appliedDiscountIDs,
		ParticipantsCount:  participantsCount,
	}, nil
}

// StopSessionWithBilling stops a session and records billing information with currency
func (a *App) StopSessionWithBilling(sessionID int64, billing BillingPayload) error {
	// Get session to verify it exists and get start time
	var startedAt string
	var participantsCount int64
	err := a.db.QueryRow("SELECT started_at, COALESCE(participants_count, 1) FROM sessions WHERE id = ? AND ended_at IS NULL", sessionID).Scan(&startedAt, &participantsCount)
	if err != nil {
		return err
	}

	// Use provided start time or fall back to database value
	if billing.StartedAt == "" {
		billing.StartedAt = startedAt
	}
	billing.ParticipantsCount = participantsCount

	// Recompute duration on the server side to avoid stale client values
	startTime, err := time.Parse(time.RFC3339, startedAt)
	if err != nil {
		return err
	}
	billing.DurationSeconds = int64(time.Since(startTime).Seconds())
	if billing.DurationSeconds < 0 {
		billing.DurationSeconds = 0
	}

	// Calculate the fee
	feeCalc, err := a.CalculateFee(billing)
	if err != nil {
		return err
	}

	// Marshal applied discount IDs to JSON
	discountIDsJSON, err := json.Marshal(feeCalc.AppliedDiscountIDs)
	if err != nil {
		return err
	}

	// Stop the session with billing data (amount, currency, and fee breakdown)
	now := time.Now().UTC().Format(time.RFC3339)
	_, err = a.db.Exec(`
		UPDATE sessions 
		SET ended_at = ?, 
		    amount = ?,
		    amount_currency = ?,
		    pricing_mode = ?,
		    discount_disability = ?,
		    discount_kdr = ?,
		    billed_minutes = ?,
		    base_amount = ?,
		    base_amount_currency = ?,
		    applied_discount_ids = ?
		WHERE id = ? AND ended_at IS NULL
	`, now, feeCalc.Amount, feeCalc.AmountCurrency, feeCalc.PricingMode,
		feeCalc.DiscountDisability, feeCalc.DiscountKDR,
		feeCalc.BilledMinutes, feeCalc.BaseAmount, feeCalc.BaseAmountCurrency, string(discountIDsJSON), sessionID)

	return err
}

// GetSessionByID returns the current session row with duration calculated from startedAt at request time.
// The duration is computed in-memory; the underlying DB row is not mutated.
func (a *App) GetSessionByID(sessionID int64) (*Session, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}
	s, err := a.getSessionByID(sessionID)
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func computeDurationSeconds(startedAt string, endedAt string) int64 {
	startTime, err := time.Parse(time.RFC3339, startedAt)
	if err != nil {
		return 0
	}

	if endedAt != "" {
		endTime, err := time.Parse(time.RFC3339, endedAt)
		if err == nil {
			sec := int64(endTime.Sub(startTime).Seconds())
			if sec < 0 {
				return 0
			}
			return sec
		}
	}

	sec := int64(time.Since(startTime).Seconds())
	if sec < 0 {
		return 0
	}
	return sec
}

// ListDiscounts returns all discounts
func (a *App) ListDiscounts() ([]Discount, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}

	rows, err := a.db.Query(`
		SELECT id, name, description, type, value, applies_to_hourly, applies_to_unlimited, 
		       is_active, created_at, updated_at, deleted_at
		FROM discounts
		WHERE deleted_at IS NULL
		ORDER BY name ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var discounts []Discount
	for rows.Next() {
		var d Discount
		var deletedAt sql.NullString
		if err := rows.Scan(&d.ID, &d.Name, &d.Description, &d.Type, &d.Value,
			&d.AppliesToHourly, &d.AppliesToUnlimited, &d.IsActive, &d.CreatedAt, &d.UpdatedAt, &deletedAt); err != nil {
			return nil, err
		}
		if deletedAt.Valid {
			d.DeletedAt = deletedAt.String
		}
		discounts = append(discounts, d)
	}

	return discounts, rows.Err()
}

// GetDiscount returns a single discount by ID
func (a *App) GetDiscount(id int64) (*Discount, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}

	var d Discount
	var deletedAt sql.NullString
	err := a.db.QueryRow(`
		SELECT id, name, description, type, value, applies_to_hourly, applies_to_unlimited, 
		       is_active, created_at, updated_at, deleted_at
		FROM discounts WHERE id = ? AND deleted_at IS NULL
	`, id).Scan(&d.ID, &d.Name, &d.Description, &d.Type, &d.Value,
		&d.AppliesToHourly, &d.AppliesToUnlimited, &d.IsActive, &d.CreatedAt, &d.UpdatedAt, &deletedAt)

	if err != nil {
		return nil, err
	}
	if deletedAt.Valid {
		d.DeletedAt = deletedAt.String
	}
	return &d, nil
}

// UpsertDiscount creates or updates a discount
func (a *App) UpsertDiscount(d Discount) (*Discount, error) {
	if a.db == nil {
		return nil, errors.New("database not ready")
	}

	now := time.Now().UTC().Format(time.RFC3339)

	if d.ID == 0 {
		// Insert
		d.CreatedAt = now
		d.UpdatedAt = now
		result, err := a.db.Exec(`
			INSERT INTO discounts (name, description, type, value, applies_to_hourly, applies_to_unlimited, is_active, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, d.Name, d.Description, d.Type, d.Value, d.AppliesToHourly, d.AppliesToUnlimited, d.IsActive, d.CreatedAt, d.UpdatedAt)
		if err != nil {
			return nil, err
		}
		id, err := result.LastInsertId()
		if err != nil {
			return nil, err
		}
		d.ID = id
	} else {
		// Update
		d.UpdatedAt = now
		_, err := a.db.Exec(`
			UPDATE discounts 
			SET name = ?, description = ?, type = ?, value = ?, 
			    applies_to_hourly = ?, applies_to_unlimited = ?, is_active = ?, updated_at = ?
			WHERE id = ? AND deleted_at IS NULL
		`, d.Name, d.Description, d.Type, d.Value, d.AppliesToHourly, d.AppliesToUnlimited, d.IsActive, d.UpdatedAt, d.ID)
		if err != nil {
			return nil, err
		}
	}

	return &d, nil
}

// DeleteDiscount soft-deletes a discount by setting deleted_at timestamp
func (a *App) DeleteDiscount(id int64) error {
	if a.db == nil {
		return errors.New("database not ready")
	}

	now := time.Now().UTC().Format(time.RFC3339)
	_, err := a.db.Exec(`UPDATE discounts SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`, now, now, id)
	return err
}

func normalizeCardID(cardID string) string {
	cardID = strings.TrimSpace(cardID)
	cardID = strings.Trim(cardID, "\r\n\t ")
	return cardID
}

// loadInitFile loads default configuration from init.json if it exists and hasn't been applied yet
func (a *App) loadInitFile() error {
	if a.db == nil {
		return nil
	}

	// Check if seed already applied
	var appliedValue string
	row := a.db.QueryRow("SELECT COALESCE(value, '0') FROM settings WHERE key = 'seed_applied'")
	err := row.Scan(&appliedValue)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	if appliedValue == "1" {
		fmt.Println("init.json: seed already applied; skipping")
		return nil // Already initialized
	}

	exeDir, err := legacyDataDir()
	if err != nil {
		return err
	}

	srcPath := filepath.Join(exeDir, configFileName)
	if _, err := os.Stat(srcPath); err != nil {
		if os.IsNotExist(err) {
			fmt.Printf("init.json: not found at %s; skipping seeding\n", srcPath)
			return nil
		}
		return err
	}

	fmt.Printf("init.json: exe dir=%s, found=%t\n", exeDir, true)

	initData, err := os.ReadFile(srcPath)
	if err != nil {
		return err
	}

	// Parse init file (canonical JSON keys only)
	var initConfig struct {
		Pricing struct {
			WeekdayHourlyRate    int64  `json:"weekdayHourlyRate"`
			WeekdayUnlimitedRate int64  `json:"weekdayUnlimitedRate"`
			WeekendHourlyRate    int64  `json:"weekendHourlyRate"`
			WeekendUnlimitedRate int64  `json:"weekendUnlimitedRate"`
			DefaultCurrency      string `json:"defaultCurrency"`
		} `json:"pricing"`
		Discounts []struct {
			Name               string `json:"name"`
			Type               string `json:"type"`
			Value              int64  `json:"value"`
			AppliesToHourly    *int   `json:"appliesToHourly"`
			AppliesToUnlimited *int   `json:"appliesToUnlimited"`
			IsActive           *int   `json:"isActive"`
			Description        string `json:"description"`
		} `json:"discounts"`
	}

	if err := json.Unmarshal(initData, &initConfig); err != nil {
		return err
	}

	// Validate required pricing fields (canonical keys only)
	pricing := initConfig.Pricing
	if pricing.WeekdayHourlyRate == 0 {
		return fmt.Errorf("init.json: missing or invalid required field 'pricing.weekdayHourlyRate'")
	}
	if pricing.WeekdayUnlimitedRate == 0 {
		return fmt.Errorf("init.json: missing or invalid required field 'pricing.weekdayUnlimitedRate'")
	}
	if pricing.WeekendHourlyRate == 0 {
		return fmt.Errorf("init.json: missing or invalid required field 'pricing.weekendHourlyRate'")
	}
	if pricing.WeekendUnlimitedRate == 0 {
		return fmt.Errorf("init.json: missing or invalid required field 'pricing.weekendUnlimitedRate'")
	}
	if pricing.DefaultCurrency == "" {
		return fmt.Errorf("init.json: missing required field 'pricing.defaultCurrency'")
	}

	// Apply pricing from canonical fields
	_ = a.UpdatePricing(Pricing{
		WeekdayHourlyRate:    pricing.WeekdayHourlyRate,
		WeekdayUnlimitedRate: pricing.WeekdayUnlimitedRate,
		WeekendHourlyRate:    pricing.WeekendHourlyRate,
		WeekendUnlimitedRate: pricing.WeekendUnlimitedRate,
		DefaultCurrency:      pricing.DefaultCurrency,
	})

	// Insert discounts (require canonical fields)
	now := time.Now().UTC().Format(time.RFC3339)
	for i, d := range initConfig.Discounts {
		if d.Name == "" {
			return fmt.Errorf("init.json: discounts[%d].name is required", i)
		}
		if d.Type == "" {
			return fmt.Errorf("init.json: discounts[%d].type is required", i)
		}
		if d.Value == 0 {
			return fmt.Errorf("init.json: discounts[%d].value is required and must be non-zero", i)
		}
		if d.AppliesToHourly == nil {
			return fmt.Errorf("init.json: discounts[%d].appliesToHourly is required", i)
		}
		if d.AppliesToUnlimited == nil {
			return fmt.Errorf("init.json: discounts[%d].appliesToUnlimited is required", i)
		}
		if d.IsActive == nil {
			return fmt.Errorf("init.json: discounts[%d].isActive is required", i)
		}

		_, err := a.db.Exec(`
			INSERT OR IGNORE INTO discounts 
			(name, description, type, value, applies_to_hourly, applies_to_unlimited, is_active, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, d.Name, d.Description, d.Type, d.Value, *d.AppliesToHourly, *d.AppliesToUnlimited, *d.IsActive, now, now)
		if err != nil {
			return err
		}
	}

	// Mark seed as applied
	_, err = a.db.Exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('seed_applied', '1')")
	if err != nil {
		return err
	}

	fmt.Printf("init.json applied from %s\n", srcPath)

	return nil
}
