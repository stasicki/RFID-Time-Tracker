import '../styles/pagination.css'
import { useLanguage } from '../hooks/useLanguage'

/**
 * Reusable pagination controls
 * @param {number} page - Current page (1-indexed)
 * @param {number} pageSize - Items per page
 * @param {number} total - Total items
 * @param {function} onPageChange - (newPage) => void
 * @param {function} onPageSizeChange - (newPageSize) => void
 * @param {string} pageSizeOptions - Comma-separated page sizes (e.g. "25,50,100")
 */
export function PaginationControls({
    page = 1,
    pageSize = 25,
    total = 0,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = '25,50,100'
}) {
    const maxPage = total > 0 ? Math.ceil(total / pageSize) : 0
    const { t } = useLanguage()

    const handlePrev = () => {
        if (page > 1) onPageChange?.(page - 1)
    }

    const handleNext = () => {
        if (page < maxPage) onPageChange?.(page + 1)
    }

    const handlePageSizeChange = (e) => {
        const newSize = parseInt(e.target.value)
        onPageSizeChange?.(newSize)
    }

    const sizes = pageSizeOptions.split(',').map(s => parseInt(s.trim()))

    return (
        <div className="pagination-container">
            <button
                className="pagination-btn"
                onClick={handlePrev}
                disabled={page <= 1}
            >
                {t('pagination.previous')}
            </button>

            <span className="pagination-info">
                {t('pagination.page', { page: maxPage > 0 ? page : 0, total: maxPage })}
            </span>

            <button
                className="pagination-btn"
                onClick={handleNext}
                disabled={page >= maxPage || maxPage === 0}
            >
                {t('pagination.next')}
            </button>

            <select
                className="pagination-pagesize"
                value={pageSize}
                onChange={handlePageSizeChange}
            >
                {sizes.map(size => (
                    <option key={size} value={size}>{size}</option>
                ))}
            </select>
        </div>
    )
}

export default PaginationControls
