/**
 * API wrapper for Wails backend methods.
 * Centralizes error handling and provides a clean interface for React components.
 */

import {
  GetActiveSessionByCardID,
  ListActiveSessions,
  ListActiveSessionsPaged,
  ListSessionHistory,
  ListSessionHistoryPaged,
  StartSession,
  StopSession,
  StopSessionByCardID,
  ForceStop,
  CalculateFee,
  GetPricing,
  UpdatePricing,
  GetCurrency,
  SetCurrency,
  GetSessionByID,
  StopSessionWithBilling,
  ListDiscounts,
  UpsertDiscount,
  DeleteDiscount
} from '../wailsjs/go/main/App'

/**
 * Wrapper for GetActiveSessionByCardID - check if card has active session
 * @returns {Promise<Session|null>}
 */
export async function getActiveSessionByCardID(cardId) {
  if (!cardId) throw new Error('Card ID required')
  try {
    return await GetActiveSessionByCardID(cardId)
  } catch (err) {
    throw new Error(`Failed to get active session: ${err}`)
  }
}

/**
 * Wrapper for ListActiveSessionsPaged - get paginated active sessions
 * @returns {Promise<{items: Session[], total: number}>}
 */
export async function getActiveSessionsPaged(pageSize = 25, pageNum = 1) {
  try {
    const offset = (pageNum - 1) * pageSize
    return await ListActiveSessionsPaged(pageSize, offset)
  } catch (err) {
    throw new Error(`Failed to load active sessions: ${err}`)
  }
}

/**
 * Wrapper for ListSessionHistoryPaged - get paginated session history
 * @param {number} pageSize - items per page
 * @param {number} pageNum - 1-indexed page number
 * @param {string} query - search query (searches in card_id)
 * @param {string} fromISO - start date in ISO format (or empty)
 * @param {string} toISO - end date in ISO format (or empty)
 * @returns {Promise<{items: SessionHistoryItem[], total: number}>}
 */
export async function getSessionHistoryPaged(pageSize = 50, pageNum = 1, query = '', fromISO = '', toISO = '') {
  try {
    const offset = (pageNum - 1) * pageSize
    return await ListSessionHistoryPaged(pageSize, offset, fromISO, toISO, query)
  } catch (err) {
    throw new Error(`Failed to load history: ${err}`)
  }
}

/**
 * Wrapper for StartSession - start a session for a card ID
 * @returns {Promise<Session>}
 */
export async function startSession(cardId, participantsCount = 1) {
  if (!cardId) {
    throw new Error('Card ID required')
  }
  const count = Number(participantsCount) || 0
  if (count < 1) {
    throw new Error('Participants count must be at least 1')
  }
  try {
    return await StartSession(cardId, count)
  } catch (err) {
    throw new Error(`Failed to start session: ${err}`)
  }
}

/**
 * Wrapper for StopSession - stop a session by session ID
 */
export async function stopSession(sessionId) {
  if (!sessionId) throw new Error('Session ID required')
  try {
    return await StopSession(sessionId)
  } catch (err) {
    throw new Error(`Failed to stop session: ${err}`)
  }
}

/**
 * Wrapper for StopSessionByCardID - stop a session by card ID
 */
export async function stopSessionByCardID(cardId) {
  if (!cardId) throw new Error('Card ID required')
  try {
    return await StopSessionByCardID(cardId)
  } catch (err) {
    throw new Error(`Failed to stop session: ${err}`)
  }
}

/**
 * Wrapper for ForceStop - alias for stop session by ID
 */
export async function forceStop(sessionId) {
  return stopSession(sessionId)
}

// Get a fresh server-side snapshot of a session (with up-to-date duration)
export async function getSessionById(sessionId) {
  if (!sessionId) throw new Error('Session ID required')
  try {
    return await GetSessionByID(sessionId)
  } catch (err) {
    throw new Error(`Failed to load session: ${err}`)
  }
}

/**
 * Wrapper for GetPricing - get current pricing configuration
 * @returns {Promise<Pricing>}
 */
export async function getPricing() {
  try {
    return await GetPricing()
  } catch (err) {
    throw new Error(`Failed to get pricing: ${err}`)
  }
}

/**
 * Wrapper for UpdatePricing - update pricing configuration
 * @param {Pricing} pricing - pricing object with rates and currency
 */
export async function updatePricing(pricing) {
  try {
    return await UpdatePricing(pricing)
  } catch (err) {
    throw new Error(`Failed to update pricing: ${err}`)
  }
}

/**
 * Wrapper for GetCurrency - get current currency code
 * @returns {Promise<string>}
 */
export async function getCurrency() {
  try {
    return await GetCurrency()
  } catch (err) {
    throw new Error(`Failed to get currency: ${err}`)
  }
}

/**
 * Wrapper for SetCurrency - set currency code
 * @param {string} currencyCode - 3-letter currency code (e.g., 'PLN', 'EUR')
 */
export async function setCurrency(currencyCode) {
  try {
    return await SetCurrency(currencyCode)
  } catch (err) {
    throw new Error(`Failed to set currency: ${err}`)
  }
}

/**
 * Wrapper for CalculateFee - calculate session fee with discounts
 * @param {BillingPayload} payload - billing information with duration, mode, and discounts
 * @returns {Promise<FeeCalculation>}
 */
export async function calculateFee(payload) {
  try {
    const payloadWithDefaults = { participantsCount: 1, ...payload }
    return await CalculateFee(payloadWithDefaults)
  } catch (err) {
    throw new Error(`Failed to calculate fee: ${err}`)
  }
}

/**
 * Wrapper for StopSessionWithBilling - stop a session and record billing
 * @param {number} sessionId - session ID to stop
 * @param {BillingPayload} billing - billing information
 */
export async function stopSessionWithBilling(sessionId, billing) {
  if (!sessionId) throw new Error('Session ID required')
  try {
    return await StopSessionWithBilling(sessionId, billing)
  } catch (err) {
    throw new Error(`Failed to stop session with billing: ${err}`)
  }
}

/**
 * Wrapper for ListDiscounts - get all active discounts
 * @returns {Promise<Discount[]>}
 */
export async function listDiscounts() {
  try {
    return await ListDiscounts()
  } catch (err) {
    throw new Error(`Failed to load discounts: ${err}`)
  }
}

/**
 * Wrapper for UpsertDiscount - create or update discount
 * @param {Discount} discount
 * @returns {Promise<Discount>}
 */
export async function upsertDiscount(discount) {
  try {
    return await UpsertDiscount(discount)
  } catch (err) {
    throw new Error(`Failed to save discount: ${err}`)
  }
}

/**
 * Wrapper for DeleteDiscount - deactivate discount by id
 * @param {number} id
 */
export async function deleteDiscount(id) {
  try {
    return await DeleteDiscount(id)
  } catch (err) {
    throw new Error(`Failed to delete discount: ${err}`)
  }
}
