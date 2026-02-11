import { useState, useEffect } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { calculateFee, getCurrency, listDiscounts } from '../api'
import { formatDuration } from '../utils/time'
import '../styles/modal.css'

/**
 * BillingModal - Modal for entering billing information when stopping a session
 */
export function BillingModal({ session, onConfirm, onCancel }) {
    const { t } = useLanguage()
    const [pricingMode, setPricingMode] = useState('hourly')
    const [selectedDiscountIds, setSelectedDiscountIds] = useState([])
    const [availableDiscounts, setAvailableDiscounts] = useState([])
    const [isLoadingDiscounts, setIsLoadingDiscounts] = useState(false)
    const [feeCalculation, setFeeCalculation] = useState(null)
    const [currency, setCurrency] = useState('PLN')
    const [isCalculating, setIsCalculating] = useState(false)
    const [calcError, setCalcError] = useState('')

    // Load currency and discounts on mount
    useEffect(() => {
        loadCurrency()
        loadDiscounts()
    }, [])

    // Calculate fee whenever inputs change
    useEffect(() => {
        if (session) {
            calculateSessionFee()
        }
    }, [pricingMode, selectedDiscountIds, session])

    const loadCurrency = async () => {
        try {
            const curr = await getCurrency()
            setCurrency(curr)
        } catch (err) {
            console.error('Failed to load currency:', err)
        }
    }

    const loadDiscounts = async () => {
        setIsLoadingDiscounts(true)
        try {
            const discounts = await listDiscounts()
            setAvailableDiscounts(discounts || [])
        } catch (err) {
            console.error('Failed to load discounts:', err)
        } finally {
            setIsLoadingDiscounts(false)
        }
    }

    // Filter discounts applicable to the current pricing mode
    const getApplicableDiscounts = () => {
        return availableDiscounts.filter(d => {
            const isActive = Boolean(d.isActive)
            if (!isActive) return false
            if (pricingMode === 'hourly') {
                return Boolean(d.appliesToHourly)
            }
            return Boolean(d.appliesToUnlimited)
        })
    }

    const calculateSessionFee = async () => {
        if (!session) return

        setIsCalculating(true)
        setCalcError('')
        try {
            const durationSeconds = session.durationSec ?? session.duration ?? session.Duration ?? 0
            const payload = {
                startedAt: session.startedAt,
                durationSeconds,
                pricingMode,
                discountIds: selectedDiscountIds,
                participantsCount: session.participantsCount || 1
            }
            const result = await calculateFee(payload)
            setFeeCalculation(result)
        } catch (err) {
            console.error('Failed to calculate fee:', err)
            setCalcError(t('common.error') + ': ' + (err.message || String(err)))
            setFeeCalculation(null)
        } finally {
            setIsCalculating(false)
        }
    }

    const formatAmount = (amountInMinorUnits, currency) => {
        if (amountInMinorUnits == null) return '—'
        return `${(amountInMinorUnits / 100).toFixed(2)} ${currency || 'N/A'}`
    }

    const handleDiscountChange = (discountId, isSelected) => {
        if (isSelected) {
            setSelectedDiscountIds([...selectedDiscountIds, discountId])
        } else {
            setSelectedDiscountIds(selectedDiscountIds.filter(id => id !== discountId))
        }
    }

    const handleConfirm = () => {
        const billing = {
            startedAt: session.startedAt,
            durationSeconds: session.durationSec || 0,
            pricingMode,
            discountIds: selectedDiscountIds,
            participantsCount: session.participantsCount || 1
        }
        onConfirm(billing)
    }

    if (!session) return null

    return (
        <div className="modal-overlay" onClick={onCancel}>
            <div className="modal-content billing-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{t('billing.stopSession')}</h2>
                    <button className="modal-close" onClick={onCancel}>×</button>
                </div>

                <div className="modal-body billing-layout">
                    <div className="billing-left">
                        <div className="session-info">
                            <span className="session-chip"><strong>{t('ops.cardId')}:</strong> {session.cardId}</span>
                            <span className="session-chip"><strong>{t('billing.participants')}:</strong> ×{session.participantsCount || 1}</span>
                            <span className="session-chip"><strong>{t('ops.duration')}:</strong> {formatDuration(session.durationSec || 0)}</span>
                        </div>

                        <div className="billing-form">
                            {/* Pricing Mode */}
                            <div className="form-group">
                                <label>{t('billing.pricingMode')}:</label>
                                <div className="radio-group">
                                    <label className="radio-label">
                                        <input
                                            type="radio"
                                            value="hourly"
                                            checked={pricingMode === 'hourly'}
                                            onChange={(e) => setPricingMode(e.target.value)}
                                        />
                                        <span>{t('billing.hourly')}</span>
                                    </label>
                                    <label className="radio-label">
                                        <input
                                            type="radio"
                                            value="unlimited"
                                            checked={pricingMode === 'unlimited'}
                                            onChange={(e) => setPricingMode(e.target.value)}
                                        />
                                        <span>{t('billing.unlimited')}</span>
                                    </label>
                                </div>
                            </div>

                            {/* Discounts */}
                            <div className="form-group">
                                <label>{t('billing.discounts')}:</label>
                                <div className="checkbox-group">
                                    {isLoadingDiscounts ? (
                                        <p className="no-discounts-message">{t('common.loading')}</p>
                                    ) : getApplicableDiscounts().length > 0 ? (
                                        getApplicableDiscounts().map(discount => (
                                            <label key={discount.id} className="checkbox-label">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedDiscountIds.includes(discount.id)}
                                                    onChange={(e) => handleDiscountChange(discount.id, e.target.checked)}
                                                />
                                                <span>{discount.name}</span>
                                            </label>
                                        ))
                                    ) : (
                                        <p className="no-discounts-message">{t('billing.noApplicableDiscounts')}</p>
                                    )}
                                </div>
                            </div>

                            {/* Fee Calculation Preview (still left column for tab order) */}
                            <div className="fee-preview mobile-only">
                                <h3>{t('billing.feeBreakdown')}</h3>

                                {isCalculating && (
                                    <div className="calculating-message">{t('common.calculating')}</div>
                                )}

                                {calcError && !isCalculating && (
                                    <div className="error-message" style={{ marginBottom: '8px' }}>
                                        {calcError}
                                        <button className="btn btn-link" onClick={calculateSessionFee} style={{ marginLeft: '8px' }}>
                                            {t('common.retry')}
                                        </button>
                                    </div>
                                )}

                                {feeCalculation && !isCalculating && !calcError && (
                                    <>
                                        <div className="fee-row">
                                            <span>{t('billing.participants')}:</span>
                                            <strong>×{feeCalculation.participantsCount || session.participantsCount || 1}</strong>
                                        </div>
                                        <div className="fee-row">
                                            <span>{t('billing.baseAmount')}:</span>
                                            <strong>{formatAmount(feeCalculation.baseAmount, feeCalculation.baseAmountCurrency)}</strong>
                                        </div>
                                        <div className="fee-row">
                                            <span>{t('billing.billedMinutes')}:</span>
                                            <strong>{feeCalculation.billedMinutes} {t('common.minutes')}</strong>
                                        </div>
                                        {selectedDiscountIds.length > 0 && (
                                            <div className="fee-row discount-applied">
                                                <span className="discount-label">{t('billing.discountsApplied')}:</span>
                                                <span className="discount-list">
                                                    {getApplicableDiscounts()
                                                        .filter(d => selectedDiscountIds.includes(d.id))
                                                        .map(d => d.name)
                                                        .join(', ')}
                                                </span>
                                            </div>
                                        )}
                                        <div className="fee-row fee-total">
                                            <span>{t('billing.finalAmount')}:</span>
                                            <strong className="amount-highlight">
                                                {formatAmount(feeCalculation.amount, feeCalculation.amountCurrency)}
                                            </strong>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="billing-summary">
                        <div className="fee-preview summary-card">
                            <h3>{t('billing.feeBreakdown')}</h3>

                            {isCalculating && (
                                <div className="calculating-message">{t('common.calculating')}</div>
                            )}

                            {calcError && !isCalculating && (
                                <div className="error-message" style={{ marginBottom: '8px' }}>
                                    {calcError}
                                    <button className="btn btn-link" onClick={calculateSessionFee} style={{ marginLeft: '8px' }}>
                                        {t('common.retry')}
                                    </button>
                                </div>
                            )}

                            {feeCalculation && !isCalculating && !calcError && (
                                <>
                                    <div className="fee-row">
                                        <span>{t('billing.participants')}:</span>
                                        <strong>×{feeCalculation.participantsCount || session.participantsCount || 1}</strong>
                                    </div>
                                    <div className="fee-row">
                                        <span>{t('billing.billedMinutes')}:</span>
                                        <strong>{feeCalculation.billedMinutes} {t('common.minutes')}</strong>
                                    </div>
                                    <div className="fee-row">
                                        <span>{t('billing.baseAmount')}:</span>
                                        <strong>{formatAmount(feeCalculation.baseAmount, feeCalculation.baseAmountCurrency)}</strong>
                                    </div>
                                    {selectedDiscountIds.length > 0 && (
                                        <div className="fee-row discount-applied">
                                            <span className="discount-label">{t('billing.discountsApplied')}:</span>
                                            <span className="discount-list">
                                                {getApplicableDiscounts()
                                                    .filter(d => selectedDiscountIds.includes(d.id))
                                                    .map(d => d.name)
                                                    .join(', ')}
                                            </span>
                                        </div>
                                    )}
                                    <div className="fee-row fee-total">
                                        <span>{t('billing.finalAmount')}:</span>
                                        <strong className="amount-highlight">
                                            {formatAmount(feeCalculation.amount, feeCalculation.amountCurrency)}
                                        </strong>
                                    </div>
                                </>
                            )}

                            {!feeCalculation && !isCalculating && !calcError && (
                                <div className="calculating-message">{t('billing.feeBreakdown')}</div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onCancel}>
                        {t('confirm.cancel')}
                    </button>
                    <button className="btn btn-primary" onClick={handleConfirm}>
                        {t('billing.confirmStop')}
                    </button>
                </div>
            </div>
        </div>
    )
}
