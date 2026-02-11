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
    participantsCountText,
    participantsError,
    onParticipantsChange,
    onParticipantsBlur,
    onQuickSelect,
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
                                    <div className="participants-group">
                                        <label className="form-label" style={{ display: 'block', marginBottom: 6 }}>
                                            {t('ops.participants')}
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                pattern="[0-9]*"
                                                value={participantsCountText}
                                                onChange={(e) => onParticipantsChange?.(e.target.value)}
                                                onBlur={onParticipantsBlur}
                                                onFocus={(e) => e.target.select()}
                                                className="participants-input"
                                            />
                                        </label>
                                        <div className="participants-quick">
                                            {[1, 2, 3, 4, 5].map((n) => {
                                                const active = participantsCountText === String(n)
                                                return (
                                                    <button
                                                        key={n}
                                                        type="button"
                                                        className={`quick-btn${active ? ' quick-btn-active' : ''}`}
                                                        onClick={() => onQuickSelect?.(n)}
                                                        aria-label={`${t('ops.participants')} ×${n}`}
                                                    >
                                                        ×{n}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                        {participantsError && (
                                            <div className="form-error" role="alert">{participantsError}</div>
                                        )}
                                    </div>
                                    <button
                                        ref={startBtnRef}
                                        type="button"
                                        className="btn-start"
                                        onClick={() => onStartSession(participantsCountText)}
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
