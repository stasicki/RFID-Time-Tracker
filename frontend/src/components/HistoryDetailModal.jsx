import { useEffect } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import '../styles/modal.css'
import { formatDuration } from '../utils/time'

/**
 * HistoryDetailModal - Displays billing details for a session history item
 */
export function HistoryDetailModal({ item, onClose }) {
    const { t } = useLanguage()

    // Handle ESC key to close modal
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                onClose()
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [onClose])

    if (!item) return null

    // Only show modal for ended sessions
    if (!item.endedAt) {
        return (
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                    <div className="modal-header">
                        <h2>{t('history.detail.title')}</h2>
                        <button className="modal-close" onClick={onClose}>×</button>
                    </div>
                    <div className="modal-body">
                        <p style={{ textAlign: 'center', color: 'var(--text-secondary, #666)', margin: '20px 0' }}>
                            {t('history.detail.sessionActive')}
                        </p>
                    </div>
                    <div className="modal-footer">
                        <button className="btn btn-primary" onClick={onClose}>
                            {t('common.close')}
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    const formatAmount = (amountInMinorUnits, amountCurrency) => {
        if (amountInMinorUnits == null || amountInMinorUnits === 0) return '—'
        return `${(amountInMinorUnits / 100).toFixed(2)} ${amountCurrency || 'N/A'}`
    }

    const formatDateTime = (dateTimeString) => {
        if (!dateTimeString) return '—'
        return new Date(dateTimeString).toLocaleString()
    }

    const getRawDurationMinutes = () => {
        return Math.floor(item.durationSec / 60)
    }

    const getKDRDescription = () => {
        if (!item.discountKdr) {
            return t('history.detail.kdrNotApplied')
        }

        if (item.pricingMode === 'hourly') {
            return t('history.detail.kdrHourly')
        } else if (item.pricingMode === 'unlimited') {
            return t('history.detail.kdrUnlimited')
        }

        return '—'
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{t('history.detail.title')}</h2>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>

                <div className="modal-body">
                    <div className="detail-section">
                        <h3>{t('history.detail.sessionInfo')}</h3>
                        <div className="detail-row">
                            <span className="detail-label">{t('ops.cardId')}:</span>
                            <span className="detail-value">{item.cardId}</span>
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('history.detail.participants')}:</span>
                            <span className="detail-value">×{item.participantsCount || 1}</span>
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('history.detail.startTime')}:</span>
                            <span className="detail-value">{formatDateTime(item.startedAt)}</span>
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('history.detail.endTime')}:</span>
                            <span className="detail-value">
                                {item.endedAt ? formatDateTime(item.endedAt) : t('history.noEndTime')}
                            </span>
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('ops.duration')}:</span>
                            <span className="detail-value">{formatDuration(item.durationSec)}</span>
                        </div>
                    </div>

                    <div className="detail-section">
                        <h3>{t('history.detail.billingInfo')}</h3>
                        <div className="detail-row">
                            <span className="detail-label">{t('billing.pricingMode')}:</span>
                            <span className="detail-value">
                                {item.pricingMode === 'hourly' ? t('billing.hourly') : t('billing.unlimited')}
                            </span>
                        </div>
                        <div className="detail-row">
                            <span className="detail-label">{t('history.detail.billableDuration')}:</span>
                            <span className="detail-value">
                                {item.billedMinutes} {t('common.minutes')}
                                {item.billedMinutes !== getRawDurationMinutes() && (
                                    <span className="detail-note">
                                        ({getRawDurationMinutes()} {t('common.minutes')} {t('history.detail.original')})
                                    </span>
                                )}
                            </span>
                        </div>
                    </div>

                    <div className="detail-section">
                        <h3>{t('history.detail.amountBreakdown')}</h3>
                        <div className="detail-row">
                            <span className="detail-label">{t('billing.baseAmount')}:</span>
                            <span className="detail-value">
                                {formatAmount(item.baseAmount, item.baseAmountCurrency)}
                            </span>
                        </div>

                        {(item.discountDisability === 1 || item.discountKdr === 1) && (
                            <div className="detail-section discount-section">
                                <h4>{t('billing.discountsApplied')}</h4>
                                {item.discountDisability === 1 && (
                                    <div className="detail-row discount-row">
                                        <span className="detail-label">✓ {t('billing.disability')}:</span>
                                        <span className="detail-value">−50%</span>
                                    </div>
                                )}
                                {item.discountKdr === 1 && (
                                    <div className="detail-row discount-row">
                                        <span className="detail-label">✓ {t('history.detail.kdrLabel')}:</span>
                                        <span className="detail-value">{getKDRDescription()}</span>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="detail-row amount-total">
                            <span className="detail-label">{t('billing.finalAmount')}:</span>
                            <span className="detail-value amount-highlight">
                                {formatAmount(item.amount, item.amountCurrency)}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button className="btn btn-primary" onClick={onClose}>
                        {t('common.close')}
                    </button>
                </div>
            </div>
        </div>
    )
}

export default HistoryDetailModal
