import '../styles/tabs.css'
import { useLanguage } from '../hooks/useLanguage'
import { useNowTick } from '../hooks/useNowTick'
import { formatDuration } from '../utils/time'

/**
 * Operations Tab - Scan and manage card sessions
 */
export function OpsTab({
    scanBar,
    scannedCardId,
    activeSessionForCard,
    onClearSelected,
    onStartSession,
    onStopSession,
    startBtnRef
}) {
    const { t } = useLanguage()
    const now = useNowTick(1000, Boolean(activeSessionForCard))

    const getActiveDurationSec = () => {
        if (!activeSessionForCard || !activeSessionForCard.startedAt) return activeSessionForCard?.durationSec
        const startMs = Date.parse(activeSessionForCard.startedAt)
        if (!Number.isFinite(startMs)) return activeSessionForCard?.durationSec
        return Math.max(0, Math.floor((now - startMs) / 1000))
    }

    return (
        <div className="tab-pane ops-tab">
            {/* Scan Bar */}
            {scanBar}

            <div className="ops-grid">
                {/* Left: Selected Card Panel */}
                <div className="selected-card-panel">
                    {scannedCardId ? (
                        <div className="card-details">
                            <div className="panelHeader">
                                <h3 style={{ margin: 0 }}>{t('ops.selectedCard')}</h3>
                                <button
                                    className="closeBtn"
                                    aria-label={t('ops.close') || 'Close'}
                                    onClick={onClearSelected}
                                >
                                    ×
                                </button>
                            </div>

                            <p><strong>{t('ops.cardId')}:</strong> {scannedCardId}</p>

                            {activeSessionForCard ? (
                                <div className="session-info">
                                    <p><strong>{t('ops.status')}:</strong> {t('ops.statusActive')}</p>
                                    <p><strong>{t('ops.duration')}:</strong> {formatDuration(getActiveDurationSec())}</p>
                                    <button
                                        className="btn-stop"
                                        onClick={() => onStopSession(activeSessionForCard.id)}
                                    >
                                        {t('ops.stopButton')}
                                    </button>
                                </div>
                            ) : (
                                <div className="session-form">
                                    <p><strong>{t('ops.status')}:</strong> {t('ops.statusInactive')}</p>
                                    <button
                                        ref={startBtnRef}
                                        type="button"
                                        className="btn-start"
                                        onClick={() => onStartSession()}
                                    >
                                        {t('ops.startButton')}
                                    </button>
                                </div>
                            )}

                            {/* bottom close removed; use top-right close button in header */}
                        </div>
                    ) : (
                        <div className="card-placeholder">
                            <p>{t('ops.scanPrompt')}</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

export default OpsTab
