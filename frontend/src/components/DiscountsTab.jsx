import { useEffect, useState, forwardRef, useImperativeHandle } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { useConfirm } from '../hooks/useConfirm'
import { deleteDiscount, getCurrency, listDiscounts, upsertDiscount } from '../api'
import '../styles/tabs.css'

// Action button icons
const ACTION_ICONS = {
    EDIT: '✏️',
    ACTIVATE: '✅',
    DEACTIVATE: '⏸️',
    DELETE: '🗑️'
}

/**
 * DiscountsTab - Admin interface for managing discounts
 */
export const DiscountsTab = forwardRef(function DiscountsTab(_props, ref) {
    const { t } = useLanguage()
    const confirm = useConfirm()
    const [discounts, setDiscounts] = useState([])
    const [currency, setCurrency] = useState('PLN')
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [error, setError] = useState(null)
    const [showForm, setShowForm] = useState(false)
    const [editingId, setEditingId] = useState(null)

    const [formName, setFormName] = useState('')
    const [formDescription, setFormDescription] = useState('')
    const [formType, setFormType] = useState('percent')
    const [formValue, setFormValue] = useState('')
    const [formAppliesToHourly, setFormAppliesToHourly] = useState(true)
    const [formAppliesToUnlimited, setFormAppliesToUnlimited] = useState(true)
    const [formIsActive, setFormIsActive] = useState(true)

    useEffect(() => {
        loadDiscounts()
        loadCurrency()
    }, [])

    const loadCurrency = async () => {
        try {
            const curr = await getCurrency()
            setCurrency(curr || 'PLN')
        } catch (err) {
            console.error('Failed to load currency:', err)
        }
    }

    const loadDiscounts = async () => {
        setIsLoading(true)
        setError(null)
        try {
            const result = await listDiscounts()
            setDiscounts(result || [])
        } catch (err) {
            setError(err.message || 'Failed to load discounts')
            console.error('Failed to load discounts:', err)
        } finally {
            setIsLoading(false)
        }
    }

    useImperativeHandle(ref, () => ({
        refresh: () => loadDiscounts()
    }))

    const resetForm = () => {
        setEditingId(null)
        setFormName('')
        setFormDescription('')
        setFormType('percent')
        setFormValue('')
        setFormAppliesToHourly(true)
        setFormAppliesToUnlimited(true)
        setFormIsActive(true)
    }

    const openAddForm = () => {
        resetForm()
        setShowForm(true)
    }

    const openEditForm = (discount) => {
        setEditingId(discount.id)
        setFormName(discount.name || '')
        setFormDescription(discount.description || '')
        setFormType(discount.type || 'percent')
        if (discount.type === 'fixed_money') {
            setFormValue(((discount.value || 0) / 100).toFixed(2))
        } else {
            setFormValue(String(discount.value ?? ''))
        }
        setFormAppliesToHourly(Boolean(discount.appliesToHourly))
        setFormAppliesToUnlimited(Boolean(discount.appliesToUnlimited))
        setFormIsActive(Boolean(discount.isActive))
        setShowForm(true)
    }

    const formatValue = (discount) => {
        switch (discount.type) {
            case 'percent':
                return `${discount.value}%`
            case 'fixed_money':
                return `${(discount.value / 100).toFixed(2)} ${currency}`
            case 'fixed_minutes':
                return `${discount.value} ${t('common.minutes')}`
            default:
                return '—'
        }
    }

    const getTypeLabel = (type) => {
        const labels = {
            percent: t('pricing.discountsTypePercent'),
            fixed_money: t('pricing.discountsTypeMoney'),
            fixed_minutes: t('pricing.discountsTypeMinutes')
        }
        return labels[type] || type
    }

    const getModeLabel = (discount) => {
        const modes = []
        if (discount.appliesToHourly) modes.push(t('pricing.discountsModeHourly'))
        if (discount.appliesToUnlimited) modes.push(t('pricing.discountsModeUnlimited'))
        return modes.length > 0 ? modes.join(', ') : '—'
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setIsSaving(true)
        setError(null)

        const trimmedName = formName.trim()
        if (!trimmedName) {
            setError(t('pricing.discountsNameRequired'))
            setIsSaving(false)
            return
        }

        if (!formAppliesToHourly && !formAppliesToUnlimited) {
            setError(t('pricing.discountsModeRequired'))
            setIsSaving(false)
            return
        }

        let value = 0
        if (formType === 'fixed_money') {
            const parsed = parseFloat(formValue)
            if (Number.isNaN(parsed)) {
                setError(t('pricing.discountsValueRequired'))
                setIsSaving(false)
                return
            }
            value = Math.round(parsed * 100)
        } else {
            const parsed = parseInt(formValue, 10)
            if (Number.isNaN(parsed)) {
                setError(t('pricing.discountsValueRequired'))
                setIsSaving(false)
                return
            }
            value = parsed
        }

        try {
            const payload = {
                id: editingId || 0,
                name: trimmedName,
                description: formDescription.trim(),
                type: formType,
                value,
                appliesToHourly: formAppliesToHourly ? 1 : 0,
                appliesToUnlimited: formAppliesToUnlimited ? 1 : 0,
                isActive: formIsActive ? 1 : 0
            }
            await upsertDiscount(payload)
            await loadDiscounts()
            setShowForm(false)
            resetForm()
        } catch (err) {
            setError(err.message || 'Failed to save discount')
        } finally {
            setIsSaving(false)
        }
    }

    const handleDelete = async (discount) => {
        const confirmed = await confirm({
            title: t('confirm.deleteDiscountTitle'),
            message: t('confirm.deleteDiscountMessage'),
            confirmText: t('confirm.delete'),
            cancelText: t('confirm.cancel')
        })

        if (!confirmed) return

        try {
            await deleteDiscount(discount.id)
            await loadDiscounts()
        } catch (err) {
            setError(err.message || 'Failed to delete discount')
        }
    }

    const handleToggleActive = async (discount) => {
        try {
            const payload = {
                id: discount.id,
                name: discount.name,
                description: discount.description,
                type: discount.type,
                value: discount.value,
                appliesToHourly: discount.appliesToHourly,
                appliesToUnlimited: discount.appliesToUnlimited,
                isActive: discount.isActive ? 0 : 1
            }
            await upsertDiscount(payload)
            await loadDiscounts()
        } catch (err) {
            setError(err.message || 'Failed to update discount')
        }
    }

    if (isLoading) {
        return (
            <div className="tab-content">
                <p className="loading-message">{t('common.loading')}</p>
            </div>
        )
    }

    return (
        <div className="tab-content">
            <div className="ops-header">
                <h2>{t('pricing.discounts')}</h2>
                <button className="btn btn-primary" onClick={openAddForm} style={{
                    float: 'right',
                    display: 'inline-block',
                    marginTop: '-45px'
                }}>
                    {t('pricing.discountsAdd')}
                </button>
            </div>

            {error && (
                <div className="error-message">{error}</div>
            )}

            {showForm && (
                <form className="new-discount-form" onSubmit={handleSubmit} style={{
                    backgroundColor: '#f5f5f5',
                    padding: '20px',
                    borderRadius: '8px',
                    marginBottom: '20px',
                    border: '1px solid #ddd'
                }}>
                    <h3>{editingId ? t('pricing.discountsEditTitle') : t('pricing.discountsAddTitle')}</h3>

                    <div className="form-row">
                        <label>{t('pricing.discountsName')}:</label>
                        <input
                            type="text"
                            value={formName}
                            onChange={(e) => setFormName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-row">
                        <label>{t('pricing.discountsDescription')}:</label>
                        <input
                            type="text"
                            value={formDescription}
                            onChange={(e) => setFormDescription(e.target.value)}
                        />
                    </div>

                    <div className="form-row">
                        <label>{t('pricing.discountsType')}:</label>
                        <select value={formType} onChange={(e) => setFormType(e.target.value)}>
                            <option value="percent">{t('pricing.discountsTypePercent')}</option>
                            <option value="fixed_money">{t('pricing.discountsTypeMoney')}</option>
                            <option value="fixed_minutes">{t('pricing.discountsTypeMinutes')}</option>
                        </select>
                    </div>

                    <div className="form-row">
                        <label>{t('pricing.discountsValue')}:</label>
                        <input
                            type="text"
                            value={formValue}
                            onChange={(e) => setFormValue(e.target.value)}
                            required
                        />
                        <span className="field-hint">
                            {formType === 'fixed_money' ? currency : formType === 'percent' ? '%' : t('common.minutes')}
                        </span>
                    </div>

                    <div className="form-row">
                        <label>{t('pricing.discountsAppliesTo')}:</label>
                        <label style={{ marginRight: '12px' }}>
                            <input
                                type="checkbox"
                                checked={formAppliesToHourly}
                                onChange={(e) => setFormAppliesToHourly(e.target.checked)}
                            />
                            {t('pricing.discountsModeHourly')}
                        </label>
                        <label>
                            <input
                                type="checkbox"
                                checked={formAppliesToUnlimited}
                                onChange={(e) => setFormAppliesToUnlimited(e.target.checked)}
                            />
                            {t('pricing.discountsModeUnlimited')}
                        </label>
                    </div>

                    <div className="form-row">
                        <label>{t('pricing.discountsActive')}:</label>
                        <input
                            type="checkbox"
                            checked={formIsActive}
                            onChange={(e) => setFormIsActive(e.target.checked)}
                        />
                    </div>

                    <div className="form-actions" style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
                        <button type="submit" className="btn btn-primary" disabled={isSaving}>
                            {t('pricing.discountsSave')}
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => { setShowForm(false); resetForm() }}
                            disabled={isSaving}
                        >
                            {t('confirm.cancel')}
                        </button>
                    </div>
                </form>
            )}

            <div className="discounts-table-wrapper">
                {discounts.length > 0 ? (
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>{t('pricing.discountsName')}</th>
                                <th>{t('pricing.discountsType')}</th>
                                <th>{t('pricing.discountsValue')}</th>
                                <th>{t('pricing.discountsAppliesTo')}</th>
                                <th>{t('pricing.discountsActive')}</th>
                                <th>{t('pricing.discountsActions')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {discounts.map(discount => (
                                <tr key={discount.id}>
                                    <td>
                                        <strong>{discount.name}</strong>
                                        {discount.description && (
                                            <div style={{ fontSize: '0.85em', color: 'var(--text-secondary)', marginTop: '4px' }}>
                                                {discount.description}
                                            </div>
                                        )}
                                    </td>
                                    <td>{getTypeLabel(discount.type)}</td>
                                    <td><strong>{formatValue(discount)}</strong></td>
                                    <td>{getModeLabel(discount)}</td>
                                    <td style={{ textAlign: 'center' }}>
                                        {discount.isActive ? (
                                            <span style={{ color: 'var(--success)', fontWeight: 'bold' }}>✓</span>
                                        ) : (
                                            <span style={{ color: 'var(--error)' }}>✗</span>
                                        )}
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-start', alignItems: 'center' }}>
                                            <button
                                                className="btn btn-table-action"
                                                onClick={() => openEditForm(discount)}
                                                title={t('pricing.discountsEdit')}
                                                aria-label={t('pricing.discountsEdit')}
                                            >
                                                {ACTION_ICONS.EDIT}
                                            </button>
                                            <button
                                                className="btn btn-table-action"
                                                onClick={() => handleToggleActive(discount)}
                                                title={discount.isActive ? t('pricing.discountsDeactivate') : t('pricing.discountsActivate')}
                                                aria-label={discount.isActive ? t('pricing.discountsDeactivate') : t('pricing.discountsActivate')}
                                            >
                                                {discount.isActive ? ACTION_ICONS.DEACTIVATE : ACTION_ICONS.ACTIVATE}
                                            </button>
                                            <button
                                                className="btn btn-table-action btn-danger"
                                                onClick={() => handleDelete(discount)}
                                                title={t('pricing.discountsDelete')}
                                                aria-label={t('pricing.discountsDelete')}
                                            >
                                                {ACTION_ICONS.DELETE}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <p className="no-data-message">{t('pricing.discountsEmpty')}</p>
                )}
            </div>
        </div>
    )
})

export default DiscountsTab;
