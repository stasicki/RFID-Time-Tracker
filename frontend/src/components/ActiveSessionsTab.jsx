import { useState, useEffect } from 'react'
import PaginationControls from './PaginationControls'
import { useLanguage } from '../hooks/useLanguage'
import { useNowTick } from '../hooks/useNowTick'
import { getCurrency, calculateFee } from '../api'
import '../styles/tabs.css'
import { formatDuration } from '../utils/time'

/**
 * Active Sessions Tab - View and manage active sessions
 */
export function ActiveSessionsTab({
    activeSessions,
    pagination,
    loading,
    onLoadActiveSessions,
    onUpdatePagination,
    onShowToast,
    selectCardInOps,
    onStopSession
}) {
    const { t } = useLanguage()
    const now = useNowTick(1000, activeSessions.length > 0)
    const [estimates, setEstimates] = useState({})
    const [currency, setCurrency] = useState('PLN')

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

    // Calculate estimated cost on duration change
    useEffect(() => {
        const calculateEstimates = async () => {
            const newEstimates = {}
            for (const session of activeSessions) {
                try {
                    const durationSec = getSessionDurationSec(session)
                    const result = await calculateFee({
                        startedAt: session.startedAt,
                        durationSeconds: durationSec,
                        pricingMode: 'hourly',
                        discountDisability: false,
                        discountKDR: false,
                        participantsCount: session.participantsCount || 1
                    })
                    newEstimates[session.id] = result.amount / 100
                } catch (err) {
                    console.error(`Failed to calculate estimate for session ${session.id}:`, err)
                }
            }
            setEstimates(newEstimates)
        }

        if (activeSessions.length > 0) {
            calculateEstimates()
        }
    }, [now, activeSessions])

    const getSessionDurationSec = (session) => {
        if (!session || !session.startedAt) return session?.durationSec
        const startMs = Date.parse(session.startedAt)
        if (!Number.isFinite(startMs)) return session?.durationSec
        return Math.max(0, Math.floor((now - startMs) / 1000))
    }

    const handleRowClick = async (session) => {
        try {
            await selectCardInOps(session.cardId)
        } catch (err) {
            onShowToast(String(err), false)
        }
    }

    return (
        <div className="tab-pane activeSessions-tab">
            <div className="tab-content-inner">
                <h2>{t('activeSessions.title')} ({pagination.active.total})</h2>

                {loading.active ? (
                    <p>{t('activeSessions.loading')}</p>
                ) : activeSessions.length > 0 ? (
                    <>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>{t('activeSessions.table.duration')}</th>
                                    <th>{t('activeSessions.table.participants')}</th>
                                    <th>{t('activeSessions.estimatedCost')}</th>
                                    <th>{t('activeSessions.table.card')}</th>
                                    <th>{t('activeSessions.table.action')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activeSessions.map(session => (
                                    <tr
                                        key={session.id}
                                        onClick={() => handleRowClick(session)}
                                        style={{ cursor: 'pointer' }}
                                    >
                                        <td>{formatDuration(getSessionDurationSec(session))}</td>
                                        <td title={t('activeSessions.table.participants')} style={{ whiteSpace: 'nowrap' }}>
                                            ×{session.participantsCount || 1}
                                        </td>
                                        <td>
                                            {estimates[session.id] !== undefined ? (
                                                <span title={t('activeSessions.estimatedCostNote')}>
                                                    {estimates[session.id].toFixed(2)} {currency}
                                                    <br />
                                                    <small style={{ color: 'var(--text-secondary, #666)' }}>
                                                        {t('activeSessions.estimatedCostNote')}
                                                    </small>
                                                </span>
                                            ) : (
                                                <span style={{ color: 'var(--text-secondary, #666)' }}>—</span>
                                            )}
                                        </td>
                                        <td>
                                            {session.cardId}
                                        </td>
                                        <td>
                                            <button
                                                className="btn btn-table-action"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    onStopSession(session.id)
                                                }}
                                                title={t('ops.stopButton')}
                                                aria-label={t('ops.stopButton')}
                                            >
                                                ⏹
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <PaginationControls
                            page={pagination.active.page}
                            pageSize={pagination.active.pageSize}
                            total={pagination.active.total}
                            onPageChange={(p) => {
                                onUpdatePagination('active', { page: p })
                                onLoadActiveSessions()
                            }}
                            onPageSizeChange={(ps) => {
                                onUpdatePagination('active', { pageSize: ps, page: 1 })
                                onLoadActiveSessions()
                            }}
                        />
                    </>
                ) : (
                    <p className="empty">{t('activeSessions.empty')}</p>
                )}
            </div>
        </div>
    )
}

export default ActiveSessionsTab
