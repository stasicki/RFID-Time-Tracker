import { useState, useEffect, useRef } from 'react'
import {
    getActiveSessionsPaged,
    getSessionHistoryPaged,
    getActiveSessionByCardID,
    startSession,
    stopSession,
    stopSessionByCardID,
    stopSessionWithBilling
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

    // ===== Pagination State =====
    const [pagination, setPagination] = useState({
        active: { page: 1, pageSize: 25, total: 0 },
        history: { page: 1, pageSize: 50, total: 0, query: '', from: '', to: '' }
    })

    // ===== Data Caches =====
    const [activeSessions, setActiveSessions] = useState([])
    const [historyRows, setHistoryRows] = useState([])
    const [loading, setLoading] = useState({})

    // ===== Billing Modal State =====
    const [billingModalSession, setBillingModalSession] = useState(null)

    // ===== Form Input Refs =====
    const startBtnRef = useRef(null)

    // ===== Helper Functions =====
    const showToast = (message, isSuccess = true) => {
        setToast({ message, isSuccess })
    }

    const updatePaginationState = (listType, updates) => {
        setPagination(prev => ({
            ...prev,
            [listType]: { ...prev[listType], ...updates }
        }))
    }

    // ===== Load Functions =====
    const loadActiveSessions = async () => {
        try {
            setLoading(prev => ({ ...prev, active: true }))
            const result = await getActiveSessionsPaged(pagination.active.pageSize, pagination.active.page)
            setActiveSessions(result.items || [])
            updatePaginationState('active', { total: result.total })
        } catch (err) {
            showToast(String(err), false)
        } finally {
            setLoading(prev => ({ ...prev, active: false }))
        }
    }

    const loadHistory = async () => {
        try {
            setLoading(prev => ({ ...prev, history: true }))
            const result = await getSessionHistoryPaged(
                pagination.history.pageSize,
                pagination.history.page,
                pagination.history.query,
                pagination.history.from,
                pagination.history.to
            )
            setHistoryRows(result.items || [])
            updatePaginationState('history', { total: result.total })
        } catch (err) {
            showToast(String(err), false)
        } finally {
            setLoading(prev => ({ ...prev, history: false }))
        }
    }

    // ===== Refresh Logic =====
    const refreshAll = async () => {
        await loadActiveSessions()
        if (scannedCardId) {
            try {
                const session = await getActiveSessionByCardID(scannedCardId)
                setActiveSessionForCard(session)
            } catch (err) {
                console.error('Failed to refresh scanned card:', err)
            }
        }
        if (activeTab === 'history') {
            await loadHistory()
        }
    }

    // ===== Action Handlers =====
    const handleStartSession = async () => {
        if (!scannedCardId) {
            showToast(t('errors.noCardSelected'), false)
            return
        }

        try {
            await startSession(scannedCardId)
            showToast(t('session.started'), true)
            // Refresh
            await refreshAll()
            // Update active session for this card
            const session = await getActiveSessionByCardID(scannedCardId)
            setActiveSessionForCard(session)
        } catch (err) {
            showToast(String(err), false)
        }
    }

    const handleStopSession = async (sessionId) => {
        if (!sessionId) {
            showToast(t('errors.sessionNotFound'), false)
            return
        }

        // Find the session to get its details for the billing modal
        const session = activeSessions.find(s => s.id === sessionId) || activeSessionForCard

        if (!session) {
            showToast(t('errors.sessionNotFound'), false)
            return
        }

        // Show billing modal
        setBillingModalSession(session)
    }

    const handleBillingConfirm = async (billing) => {
        if (!billingModalSession) return

        try {
            await stopSessionWithBilling(billingModalSession.id, billing)
            showToast(`${t('session.stopped')}: #${billingModalSession.id}`, true)
            setBillingModalSession(null)
            await refreshAll()
            setScannedCardId(null)
            setActiveSessionForCard(null)
        } catch (err) {
            showToast(String(err), false)
        }
    }

    const handleBillingCancel = () => {
        setBillingModalSession(null)
    }

    // ===== Polling (10s interval, background refresh) =====
    useEffect(() => {
        // Continue polling all lists in background regardless of active tab
        const interval = setInterval(() => {
            try {
                refreshAll()
            } catch (err) {
                console.error('Polling error:', err)
            }
        }, 10000)

        return () => clearInterval(interval)
    }, [scannedCardId, refreshAll])

    // ===== Initial Load =====
    useEffect(() => {
        loadActiveSessions()
    }, [])

    // ===== Tab Change Handler =====
    const handleTabChange = (tab) => {
        setActiveTab(tab)
        if (tab === 'history') {
            loadHistory()
        }
    }

    // ===== Navigation helpers =====
    const selectCardInOps = async (cardId) => {
        if (!cardId) return
        try {
            const session = await getActiveSessionByCardID(cardId)
            setScannedCardId(cardId)
            setActiveSessionForCard(session)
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
        if (needsStartForm && startBtnRef && startBtnRef.current) {
            // Small delay to ensure DOM is ready
            setTimeout(() => startBtnRef.current?.focus(), 50)
        }
    }, [needsStartForm, startBtnRef])

    // ===== Clear selected card with focus return =====
    const handleClearSelected = () => {
        setScannedCardId(null)
        setActiveSessionForCard(null)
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
                    <button className="btn-refresh" onClick={refreshAll}>{t('header.refresh')}</button>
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
                        onClearSelected={handleClearSelected}
                        onStartSession={handleStartSession}
                        onStopSession={handleStopSession}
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
                    <PricingTab />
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
