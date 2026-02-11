import { useState, useEffect, useRef } from 'react'
import {
    getActiveSessionsPaged,
    getSessionHistoryPaged,
    getActiveSessionByCardID,
    startSession,
    stopSession,
    stopSessionByCardID,
    stopSessionWithBilling,
    getSessionById
} from '../api'
import { useGlobalRFIDScan } from '../hooks/useGlobalRFIDScan'
import { useTheme } from '../hooks/useTheme'
import { useLanguage } from '../hooks/useLanguage'
import { useConfirm } from '../hooks/useConfirm'
import Toast from './Toast'
import ScanBar from './ScanBar'
import OpsTab from './OpsTab'
import ActiveSessionsTab from './ActiveSessionsTab'
import HistoryTab from './HistoryTab'
import { PricingTab } from './PricingTab'
import { BillingModal } from './BillingModal'
import '../styles/appshell.css'

/**
 * Main app shell - manages tabs, global state, polling, and global actions
 */
export function AppShell() {
    const { t } = useLanguage()
    const confirm = useConfirm()

    // ===== Tab State =====
    const [activeTab, setActiveTab] = useState('ops')

    // ===== Toast State =====
    const [toast, setToast] = useState({ message: '', isSuccess: true })

    // ===== Scanned Card State =====
    const [scannedCardId, setScannedCardId] = useState(null)
    const [activeSessionForCard, setActiveSessionForCard] = useState(null)

    // ===== Participants State =====
    const [participantsCountText, setParticipantsCountText] = useState('1')
    const [participantsError, setParticipantsError] = useState('')

    // ===== Pagination State =====
    const [pagination, setPagination] = useState({
        active: { page: 1, pageSize: 25, total: 0 },
        history: { page: 1, pageSize: 50, total: 0, query: '', from: '', to: '' }
    })

    // ===== Data Caches =====
    const [activeSessions, setActiveSessions] = useState([])
    const [historyRows, setHistoryRows] = useState([])
    const [loading, setLoading] = useState({})
    const requestSeq = useRef({ active: 0, history: 0 })

    // ===== Billing Modal State =====
    const [billingModalSession, setBillingModalSession] = useState(null)

    // ===== Form Input Refs =====
    const startBtnRef = useRef(null)
    const pricingTabRef = useRef(null)

    // ===== Helper Functions =====
    const showToast = (message, isSuccess = true) => {
        setToast({ message, isSuccess })
    }

    const handleParticipantsChange = (text) => {
        setParticipantsCountText(text)
        setParticipantsError('')
    }

    const handleParticipantsBlur = () => {
        if (participantsCountText.trim() === '') {
            setParticipantsCountText('1')
        }
    }

    const handleQuickSelect = (value) => {
        setParticipantsCountText(String(value))
        setParticipantsError('')
    }

    const updatePaginationState = (listType, updates) => {
        setPagination(prev => ({
            ...prev,
            [listType]: { ...prev[listType], ...updates }
        }))
    }

    // ===== Load Functions =====
    const loadActiveSessions = async () => {
        const reqId = ++requestSeq.current.active
        try {
            setLoading(prev => ({ ...prev, active: true }))
            const result = await getActiveSessionsPaged(pagination.active.pageSize, pagination.active.page)
            if (requestSeq.current.active !== reqId) return null
            setActiveSessions(result.items || [])
            updatePaginationState('active', { total: result.total })
            return result
        } catch (err) {
            if (requestSeq.current.active === reqId) {
                showToast(String(err), false)
            }
        } finally {
            if (requestSeq.current.active === reqId) {
                setLoading(prev => ({ ...prev, active: false }))
            }
        }
        return null
    }

    const loadHistory = async () => {
        const reqId = ++requestSeq.current.history
        try {
            setLoading(prev => ({ ...prev, history: true }))
            const result = await getSessionHistoryPaged(
                pagination.history.pageSize,
                pagination.history.page,
                pagination.history.query,
                pagination.history.from,
                pagination.history.to
            )
            if (requestSeq.current.history !== reqId) return
            setHistoryRows(result.items || [])
            updatePaginationState('history', { total: result.total })
        } catch (err) {
            if (requestSeq.current.history === reqId) {
                showToast(String(err), false)
            }
        } finally {
            if (requestSeq.current.history === reqId) {
                setLoading(prev => ({ ...prev, history: false }))
            }
        }
    }

    // ===== Refresh Logic =====
    // Refresh only the data relevant to the current tab.
    const refreshCurrentTab = async () => {
        const tab = activeTab

        if (tab === 'activeSessions') {
            await loadActiveSessions()
        } else if (tab === 'ops') {
            const cardId = scannedCardId
            if (cardId) {
                try {
                    const session = await getActiveSessionByCardID(cardId)
                    setActiveSessionForCard(session)
                    if (session) {
                        setParticipantsCountText(String(session.participantsCount || 1))
                        setParticipantsError('')
                    }
                } catch (err) {
                    console.error('Failed to refresh scanned card:', err)
                }
            }
        } else if (tab === 'history') {
            await loadHistory()
        } else if (tab === 'pricing') {
            await pricingTabRef.current?.refreshCurrent?.()
        }
        // other tabs: no-op
    }

    // ===== Action Handlers =====
    const handleStartSession = async (countOverrideText) => {
        if (!scannedCardId) {
            showToast(t('errors.noCardSelected'), false)
            return
        }

        const rawText = typeof countOverrideText === 'string' ? countOverrideText : participantsCountText
        const trimmed = rawText.trim()
        const normalized = trimmed === '' ? '1' : trimmed
        const isValid = /^[1-9][0-9]*$/.test(normalized)
        if (!isValid) {
            setParticipantsError(t('errors.participantsInvalid'))
            return
        }

        const count = parseInt(normalized, 10)
        setParticipantsError('')

        try {
            await startSession(scannedCardId, count)
            showToast(t('session.started'), true)
            if (activeTab === 'activeSessions') {
                await loadActiveSessions()
            }
            // Update active session for this card
            const session = await getActiveSessionByCardID(scannedCardId)
            setActiveSessionForCard(session)
            setParticipantsCountText('1')
            setParticipantsError('')
        } catch (err) {
            showToast(String(err), false)
        }
    }

    const handleStopSession = async (sessionId) => {
        if (!sessionId) {
            showToast(t('errors.sessionNotFound'), false)
            return
        }

        try {
            const freshSession = await getSessionById(sessionId)
            if (!freshSession) {
                showToast(t('errors.sessionNotFound'), false)
                return
            }
            setBillingModalSession(freshSession)
        } catch (err) {
            showToast(String(err), false)
        }
    }

    const handleBillingConfirm = async (billing) => {
        if (!billingModalSession) return

        try {
            await stopSessionWithBilling(billingModalSession.id, billing)
            showToast(`${t('session.stopped')}: #${billingModalSession.id}`, true)
            setBillingModalSession(null)
            if (activeTab === 'activeSessions') {
                await loadActiveSessions()
            } else if (activeTab === 'history') {
                await loadHistory()
            }
            setScannedCardId(null)
            setActiveSessionForCard(null)
        } catch (err) {
            showToast(String(err), false)
        }
    }

    const handleBillingCancel = () => {
        setBillingModalSession(null)
    }

    // ===== Load on Tab Change =====
    useEffect(() => {
        if (activeTab === 'activeSessions') {
            loadActiveSessions()
        } else if (activeTab === 'history') {
            loadHistory()
        } else if (activeTab === 'pricing') {
            pricingTabRef.current?.refreshCurrent?.()
        }
    }, [activeTab])

    // ===== Tab Change Handler =====
    const handleTabChange = (tab) => {
        setActiveTab(tab)
    }

    // ===== Navigation helpers =====
    const selectCardInOps = async (cardId) => {
        if (!cardId) return
        try {
            const session = await getActiveSessionByCardID(cardId)
            setScannedCardId(cardId)
            setActiveSessionForCard(session)
            setParticipantsCountText(String(session?.participantsCount || 1))
            setParticipantsError('')
            setActiveTab('ops')
            showToast(`${t('card.selected')}: ${cardId}`, true)
            try {
                window.dispatchEvent(new CustomEvent('card:opened', { detail: { uid: cardId } }))
            } catch (err) {
                // ignore
            }
        } catch (err) {
            showToast(String(err), false)
        }
    }

    const openHistoryForCard = async (cardId) => {
        if (!cardId) return
        updatePaginationState('history', { query: cardId, page: 1 })
        setActiveTab('history')
        await loadHistory()
    }

    // ===== Scan Handler (uses centralized navigation) =====
    const handleScan = async (cardId) => {
        await selectCardInOps(cardId)
    }

    // ===== Global RFID Scan Detection (Keyboard Wedge) =====
    // Detects fast RFID scanner input globally, regardless of which element has focus
    useGlobalRFIDScan(handleScan)

    // ===== Focus Behavior for START Form =====
    const needsStartForm = scannedCardId && !activeSessionForCard

    // ===== Auto-focus Start Button for START Form =====
    useEffect(() => {
        if (!needsStartForm) return

        // Prefer participant input focus (handled in OpsTab). Only fall back to start button if the input is absent.
        const participantInput = document.querySelector('.participants-input')
        if (participantInput) return

        if (startBtnRef && startBtnRef.current) {
            setTimeout(() => startBtnRef.current?.focus(), 50)
        }
    }, [needsStartForm, startBtnRef])

    // ===== Clear selected card with focus return =====
    const handleClearSelected = () => {
        setScannedCardId(null)
        setActiveSessionForCard(null)
        setParticipantsCountText('1')
        setParticipantsError('')
        // Try to restore focus to scan input if safe
        try {
            const active = document.activeElement
            const tag = active && active.tagName && active.tagName.toLowerCase()
            if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
                const scanEl = document.getElementById('scanInput')
                if (scanEl) scanEl.focus()
            }
        } catch (e) {
            // ignore
        }
    }

    // Close selected card on Escape
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape' && scannedCardId) {
                handleClearSelected()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [scannedCardId])

    return (
        <div className="app-container">
            {/* Header */}
            <header className="app-header">
                <h1>{t('header.title')}</h1>
                <div className="header-controls">
                    <LanguageSelector />
                    <ThemeToggleButton />
                    <button className="btn-refresh" onClick={refreshCurrentTab}>{t('header.refresh')}</button>
                </div>
            </header>

            {/* Toast Notification */}
            {toast.message && (
                <Toast
                    message={toast.message}
                    isSuccess={toast.isSuccess}
                    duration={3000}
                    onClose={() => setToast({ message: '', isSuccess: true })}
                />
            )}

            {/* Tabs */}
            <nav className="tabs">
                <button
                    className={`tab-btn ${activeTab === 'ops' ? 'active' : ''}`}
                    onClick={() => handleTabChange('ops')}
                >
                    {t('tabs.ops')}
                </button>
                <button
                    className={`tab-btn ${activeTab === 'activeSessions' ? 'active' : ''}`}
                    onClick={() => handleTabChange('activeSessions')}
                >
                    {t('tabs.activeSessions')}
                </button>
                <button
                    className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
                    onClick={() => handleTabChange('history')}
                >
                    {t('tabs.history')}
                </button>
                <button
                    className={`tab-btn ${activeTab === 'pricing' ? 'active' : ''}`}
                    onClick={() => handleTabChange('pricing')}
                >
                    {t('tabs.pricing')}
                </button>
            </nav>

            {/* Tab Content */}
            <div className="tab-content">
                {activeTab === 'ops' && (
                    <OpsTab
                        scanBar={<ScanBar onScan={handleScan} />}
                        scannedCardId={scannedCardId}
                        activeSessionForCard={activeSessionForCard}
                        participantsCountText={participantsCountText}
                        participantsError={participantsError}
                        onClearSelected={handleClearSelected}
                        onStartSession={handleStartSession}
                        onStopSession={handleStopSession}
                        onParticipantsChange={handleParticipantsChange}
                        onParticipantsBlur={handleParticipantsBlur}
                        onQuickSelect={handleQuickSelect}
                        startBtnRef={startBtnRef}
                    />
                )}

                {activeTab === 'activeSessions' && (
                    <ActiveSessionsTab
                        activeSessions={activeSessions}
                        pagination={pagination}
                        loading={loading}
                        onLoadActiveSessions={loadActiveSessions}
                        onUpdatePagination={updatePaginationState}
                        onShowToast={showToast}
                        selectCardInOps={selectCardInOps}
                        onStopSession={handleStopSession}
                    />
                )}

                {activeTab === 'history' && (
                    <HistoryTab
                        historyRows={historyRows}
                        pagination={pagination}
                        loading={loading}
                        onLoadHistory={loadHistory}
                        onUpdatePagination={updatePaginationState}
                        onShowToast={showToast}
                        selectCardInOps={selectCardInOps}
                    />
                )}

                {activeTab === 'pricing' && (
                    <PricingTab ref={pricingTabRef} />
                )}
            </div>

            {/* Billing Modal */}
            {billingModalSession && (
                <BillingModal
                    session={billingModalSession}
                    onConfirm={handleBillingConfirm}
                    onCancel={handleBillingCancel}
                />
            )}
        </div>
    )
}

/**
 * Language Selector Component
 */
function LanguageSelector() {
    const { language, setLanguage, t } = useLanguage()

    return (
        <select
            className="btn-language-selector"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            aria-label={t('language.label')}
            title={t('language.label')}
        >
            <option value="en">{t('language.english')}</option>
            <option value="pl">{t('language.polish')}</option>
        </select>
    )
}

/**
 * Theme Toggle Button Component
 */
function ThemeToggleButton() {
    const { theme, toggleTheme } = useTheme()
    const isDark = theme === 'dark'

    return (
        <button
            className="btn-theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light Mode' : 'Dark Mode'}
        >
            {isDark ? '☀️' : '🌙'}
        </button>
    )
}

export default AppShell
