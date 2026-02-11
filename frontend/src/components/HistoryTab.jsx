import { useState, useEffect } from 'react'
import PaginationControls from './PaginationControls'
import HistoryDetailModal from './HistoryDetailModal'
import { useLanguage } from '../hooks/useLanguage'
import { getCurrency } from '../api'
import '../styles/tabs.css'
import { formatDuration } from '../utils/time'

/**
 * History Tab - View session history with filters
 */
export function HistoryTab({
    historyRows,
    pagination,
    loading,
    onLoadHistory,
    onUpdatePagination,
    onShowToast,
    selectCardInOps
}) {
    const { t } = useLanguage()
    const [currency, setCurrency] = useState('PLN')
    const [selectedItem, setSelectedItem] = useState(null)
    const [filters, setFilters] = useState({
        query: pagination.history.query || '',
        from: pagination.history.from || '',
        to: pagination.history.to || ''
    })

    // Load currency on mount
    useEffect(() => {
        loadCurrency()
    }, [])

    const loadCurrency = async () => {
        try {
            const curr = await getCurrency()
            setCurrency(curr)
        } catch (err) {
            console.error('Failed to load currency:', err)
        }
    }

    const formatAmount = (amountInMinorUnits, amountCurrency) => {
        if (amountInMinorUnits == null || amountInMinorUnits === 0) return '—'
        // Use the amount's currency if available, otherwise fallback to global currency
        const curr = amountCurrency || currency
        return `${(amountInMinorUnits / 100).toFixed(2)} ${curr}`
    }

    const handleSearch = async () => {
        onUpdatePagination('history', {
            query: filters.query,
            from: filters.from,
            to: filters.to,
            page: 1
        })
        await onLoadHistory()
    }

    // History rows are read-only for navigation; do not open card in Ops when clicked.

    return (
        <div className="tab-pane history-tab">
            {/* Filters */}
            <div className="history-filters">
                <input
                    type="text"
                    placeholder={t('history.searchPlaceholder')}
                    value={filters.query}
                    onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                    onFocus={(e) => e.target.select()}
                />
                <input
                    type="date"
                    value={filters.from}
                    onChange={(e) => setFilters({ ...filters, from: e.target.value })}
                />
                <input
                    type="date"
                    value={filters.to}
                    onChange={(e) => setFilters({ ...filters, to: e.target.value })}
                />
                <button className="btn-search" onClick={handleSearch}>
                    {t('history.search')}
                </button>
            </div>

            {/* History Table */}
            {loading.history ? (
                <p>{t('history.loading')}</p>
            ) : historyRows.length > 0 ? (
                <>
                    <table className="data-table history-table">
                        <thead>
                            <tr>
                                <th>{t('history.table.start')}</th>
                                <th>{t('history.table.end')}</th>
                                <th>{t('history.table.duration')}</th>
                                <th>{t('history.table.card')}</th>
                                <th>{t('history.table.participants')}</th>
                                <th>{t('history.table.amount')}</th>
                                <th>{t('history.table.status')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {historyRows.map(item => (
                                <tr
                                    key={item.id}
                                    className="history-row clickable"
                                    onClick={async () => {
                                        if (item.endedAt) {
                                            // Ended session: open details modal
                                            setSelectedItem(item)
                                        } else {
                                            // Active session: navigate to Ops tab and select card
                                            try {
                                                await selectCardInOps(item.cardId)
                                            } catch (err) {
                                                onShowToast(String(err), false)
                                            }
                                        }
                                    }}
                                    style={{ cursor: 'pointer' }}
                                    title={item.endedAt ? '' : t('history.detail.navigateToOps')}
                                >
                                    <td>{new Date(item.startedAt).toLocaleString()}</td>
                                    <td>{item.endedAt ? new Date(item.endedAt).toLocaleString() : t('history.noEndTime')}</td>
                                    <td>{formatDuration(item.durationSec)}</td>
                                    <td>{item.cardId}</td>
                                    <td title={t('history.table.participants')}>×{item.participantsCount || 1}</td>
                                    <td>{formatAmount(item.amount, item.amountCurrency)}</td>
                                    <td>{item.endedAt ? t('history.statusClosed') : t('history.statusActive')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <PaginationControls
                        page={pagination.history.page}
                        pageSize={pagination.history.pageSize}
                        total={pagination.history.total}
                        onPageChange={(p) => {
                            onUpdatePagination('history', { page: p })
                            onLoadHistory()
                        }}
                        onPageSizeChange={(ps) => {
                            onUpdatePagination('history', { pageSize: ps, page: 1 })
                            onLoadHistory()
                        }}
                    />
                </>
            ) : (
                <p className="empty">{t('history.empty')}</p>
            )}

            {/* History Detail Modal */}
            <HistoryDetailModal
                item={selectedItem}
                onClose={() => setSelectedItem(null)}
            />
        </div>
    )
}

export default HistoryTab
