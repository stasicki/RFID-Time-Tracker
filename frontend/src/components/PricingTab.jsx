import { useState, useEffect, forwardRef, useImperativeHandle, useRef } from 'react'
import '../styles/tabs.css'
import { useLanguage } from '../hooks/useLanguage'
import { getPricing, updatePricing } from '../api'
import { DiscountsTab } from './DiscountsTab'

/**
 * Pricing Tab - Configure pricing rates and currency
 */
export const PricingTab = forwardRef(function PricingTab(_props, ref) {
    const { t } = useLanguage()
    const [activeSubTab, setActiveSubTab] = useState('rates') // 'rates' or 'discounts'
    const [pricing, setPricing] = useState(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [error, setError] = useState(null)
    const [successMessage, setSuccessMessage] = useState(null)

    // Form state
    const [hourlyWeekday, setHourlyWeekday] = useState('')
    const [unlimitedWeekday, setUnlimitedWeekday] = useState('')
    const [hourlyWeekend, setHourlyWeekend] = useState('')
    const [unlimitedWeekend, setUnlimitedWeekend] = useState('')
    const [currency, setCurrency] = useState('PLN')

    const discountsRef = useRef(null)

    // Load pricing on mount
    useEffect(() => {
        loadPricing()
    }, [])

    const loadPricing = async () => {
        setIsLoading(true)
        setError(null)
        try {
            const data = await getPricing()
            setPricing(data)
            // Convert from minor units (cents/grosze) to whole units for display
            setHourlyWeekday((data.weekdayHourlyRate / 100).toFixed(2))
            setUnlimitedWeekday((data.weekdayUnlimitedRate / 100).toFixed(2))
            setHourlyWeekend((data.weekendHourlyRate / 100).toFixed(2))
            setUnlimitedWeekend((data.weekendUnlimitedRate / 100).toFixed(2))
            setCurrency(data.defaultCurrency || 'PLN')
        } catch (err) {
            setError(err.message)
        } finally {
            setIsLoading(false)
        }
    }

    useImperativeHandle(ref, () => ({
        refreshCurrent: async () => {
            if (activeSubTab === 'discounts') {
                return discountsRef.current?.refresh?.()
            }
            return loadPricing()
        },
        refreshPricing: () => loadPricing(),
        refreshDiscounts: () => discountsRef.current?.refresh?.()
    }))

    const handleSave = async (e) => {
        e.preventDefault()
        setIsSaving(true)
        setError(null)
        setSuccessMessage(null)

        try {
            // Convert from whole units to minor units (cents/grosze)
            const newPricing = {
                weekdayHourlyRate: Math.round(parseFloat(hourlyWeekday) * 100),
                weekdayUnlimitedRate: Math.round(parseFloat(unlimitedWeekday) * 100),
                weekendHourlyRate: Math.round(parseFloat(hourlyWeekend) * 100),
                weekendUnlimitedRate: Math.round(parseFloat(unlimitedWeekend) * 100),
                defaultCurrency: currency.toUpperCase()
            }

            await updatePricing(newPricing)
            setPricing(newPricing)
            setSuccessMessage(t('pricing.saveSuccess'))

            // Clear success message after 3 seconds
            setTimeout(() => setSuccessMessage(null), 3000)
        } catch (err) {
            setError(err.message)
        } finally {
            setIsSaving(false)
        }
    }

    const handleReset = () => {
        if (!pricing) return
        setHourlyWeekday((pricing.weekdayHourlyRate / 100).toFixed(2))
        setUnlimitedWeekday((pricing.weekdayUnlimitedRate / 100).toFixed(2))
        setHourlyWeekend((pricing.weekendHourlyRate / 100).toFixed(2))
        setUnlimitedWeekend((pricing.weekendUnlimitedRate / 100).toFixed(2))
        setCurrency(pricing.defaultCurrency || 'PLN')
        setError(null)
        setSuccessMessage(null)
    }

    if (isLoading) {
        return (
            <div className="tab-pane pricing-tab">
                <div className="loading-message">{t('common.loading')}</div>
            </div>
        )
    }

    return (
        <div className="tab-pane pricing-tab">
            <div className="pricing-container">
                <h2>{t('pricing.title')}</h2>

                {/* Sub-tabs for Pricing and Discounts */}
                <div className="sub-tabs" style={{
                    display: 'flex',
                    borderBottom: '2px solid var(--border-primary)',
                    marginBottom: '24px',
                    gap: '0'
                }}>
                    <button
                        className={`sub-tab-button ${activeSubTab === 'rates' ? 'active' : ''}`}
                        onClick={() => setActiveSubTab('rates')}
                        style={{
                            padding: '12px 20px',
                            border: 'none',
                            background: activeSubTab === 'rates' ? 'var(--bg-primary)' : 'var(--bg-secondary)',
                            borderBottom: activeSubTab === 'rates' ? '3px solid var(--accent-primary)' : 'none',
                            cursor: 'pointer',
                            fontSize: '1em',
                            fontWeight: activeSubTab === 'rates' ? 'bold' : 'normal',
                            color: activeSubTab === 'rates' ? 'var(--accent-primary)' : 'var(--text-secondary)'
                        }}
                    >
                        {t('pricing.rates')}
                    </button>
                    <button
                        className={`sub-tab-button ${activeSubTab === 'discounts' ? 'active' : ''}`}
                        onClick={() => setActiveSubTab('discounts')}
                        style={{
                            padding: '12px 20px',
                            border: 'none',
                            background: activeSubTab === 'discounts' ? 'var(--bg-primary)' : 'var(--bg-secondary)',
                            borderBottom: activeSubTab === 'discounts' ? '3px solid var(--accent-primary)' : 'none',
                            cursor: 'pointer',
                            fontSize: '1em',
                            fontWeight: activeSubTab === 'discounts' ? 'bold' : 'normal',
                            color: activeSubTab === 'discounts' ? 'var(--accent-primary)' : 'var(--text-secondary)'
                        }}
                    >
                        {t('pricing.discounts')}
                    </button>
                </div>

                {/* Rates Tab Content */}
                {activeSubTab === 'rates' && (
                    <>
                        <p className="pricing-description">{t('pricing.description')}</p>

                        {error && (
                            <div className="error-message" style={{
                                padding: '12px',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--error)',
                                borderRadius: '4px',
                                marginBottom: '16px',
                                color: 'var(--error)'
                            }}>
                                {error}
                            </div>
                        )}

                        {successMessage && (
                            <div className="success-message" style={{
                                padding: '12px',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--success)',
                                borderRadius: '4px',
                                marginBottom: '16px',
                                color: 'var(--success)'
                            }}>
                                {successMessage}
                            </div>
                        )}

                        <form onSubmit={handleSave} className="pricing-form">
                            {/* Currency Settings */}
                            <section className="pricing-section">
                                <h3>{t('pricing.currencySettings')}</h3>
                                <div className="form-row">
                                    <label htmlFor="currency">{t('pricing.currencyCode')}:</label>
                                    <input
                                        type="text"
                                        id="currency"
                                        value={currency}
                                        onChange={(e) => setCurrency(e.target.value)}
                                        maxLength={3}
                                        style={{ width: '100px', textTransform: 'uppercase' }}
                                        required
                                    />
                                    <span className="field-hint">{t('pricing.currencyHint')}</span>
                                </div>
                            </section>

                            {/* Weekday Rates */}
                            <section className="pricing-section">
                                <h3>{t('pricing.weekdayRates')}</h3>
                                <p className="section-note">{t('pricing.weekdayNote')}</p>

                                <div className="form-row">
                                    <label htmlFor="hourlyWeekday">{t('pricing.hourlyRate')}:</label>
                                    <input
                                        type="number"
                                        id="hourlyWeekday"
                                        value={hourlyWeekday}
                                        onChange={(e) => setHourlyWeekday(e.target.value)}
                                        step="0.01"
                                        min="0"
                                        required
                                    />
                                    <span className="field-unit">{currency}</span>
                                </div>

                                <div className="form-row">
                                    <label htmlFor="unlimitedWeekday">{t('pricing.unlimitedRate')}:</label>
                                    <input
                                        type="number"
                                        id="unlimitedWeekday"
                                        value={unlimitedWeekday}
                                        onChange={(e) => setUnlimitedWeekday(e.target.value)}
                                        step="0.01"
                                        min="0"
                                        required
                                    />
                                    <span className="field-unit">{currency}</span>
                                </div>
                            </section>

                            {/* Weekend Rates */}
                            <section className="pricing-section">
                                <h3>{t('pricing.weekendRates')}</h3>
                                <p className="section-note">{t('pricing.weekendNote')}</p>

                                <div className="form-row">
                                    <label htmlFor="hourlyWeekend">{t('pricing.hourlyRate')}:</label>
                                    <input
                                        type="number"
                                        id="hourlyWeekend"
                                        value={hourlyWeekend}
                                        onChange={(e) => setHourlyWeekend(e.target.value)}
                                        step="0.01"
                                        min="0"
                                        required
                                    />
                                    <span className="field-unit">{currency}</span>
                                </div>

                                <div className="form-row">
                                    <label htmlFor="unlimitedWeekend">{t('pricing.unlimitedRate')}:</label>
                                    <input
                                        type="number"
                                        id="unlimitedWeekend"
                                        value={unlimitedWeekend}
                                        onChange={(e) => setUnlimitedWeekend(e.target.value)}
                                        step="0.01"
                                        min="0"
                                        required
                                    />
                                    <span className="field-unit">{currency}</span>
                                </div>
                            </section>

                            {/* Action Buttons */}
                            <div className="form-actions" style={{
                                marginTop: '24px',
                                display: 'flex',
                                gap: '12px'
                            }}>
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={isSaving}
                                >
                                    {isSaving ? t('common.saving') : t('common.save')}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleReset}
                                    disabled={isSaving}
                                >
                                    {t('common.reset')}
                                </button>
                            </div>
                        </form>
                    </>
                )}

                {/* Discounts Tab Content */}
                {activeSubTab === 'discounts' && (
                    <DiscountsTab ref={discountsRef} />
                )}
            </div>
        </div>
    )
})
