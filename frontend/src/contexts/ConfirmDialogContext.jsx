import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import '../styles/confirm-dialog.css'

const ConfirmDialogContext = createContext({
    confirm: async () => false
})

export function ConfirmDialogProvider({ children }) {
    const { t } = useLanguage()
    const [dialog, setDialog] = useState(null)
    const dialogRef = useRef(null)
    const confirmBtnRef = useRef(null)
    const cancelBtnRef = useRef(null)
    const previousActiveRef = useRef(null)

    const closeDialog = useCallback((result) => {
        if (!dialog) return
        dialog.resolve(result)
        setDialog(null)
    }, [dialog])

    const confirm = useCallback((options) => {
        return new Promise((resolve) => {
            setDialog({
                title: options?.title || t('confirm.title'),
                message: options?.message || '',
                confirmText: options?.confirmText || t('confirm.confirm'),
                cancelText: options?.cancelText || t('confirm.cancel'),
                resolve
            })
        })
    }, [t])

    useEffect(() => {
        if (!dialog) return
        previousActiveRef.current = document.activeElement
        const id = window.requestAnimationFrame(() => {
            if (confirmBtnRef.current) {
                confirmBtnRef.current.focus()
            } else if (dialogRef.current) {
                dialogRef.current.focus()
            }
        })

        return () => {
            window.cancelAnimationFrame(id)
            const prev = previousActiveRef.current
            if (prev && prev.focus) {
                prev.focus()
            }
        }
    }, [dialog])

    const handleKeyDown = (e) => {
        if (!dialog) return

        if (e.key === 'Escape') {
            e.preventDefault()
            closeDialog(false)
            return
        }

        if (e.key === 'Enter') {
            e.preventDefault()
            closeDialog(true)
            return
        }

        if (e.key === 'Tab') {
            const focusables = dialogRef.current
                ? dialogRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
                : []

            if (!focusables.length) return

            const first = focusables[0]
            const last = focusables[focusables.length - 1]

            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault()
                last.focus()
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault()
                first.focus()
            }
        }
    }

    const contextValue = useMemo(() => ({ confirm }), [confirm])

    return (
        <ConfirmDialogContext.Provider value={contextValue}>
            {children}
            {dialog && (
                <div className="confirm-overlay" role="presentation" onKeyDown={handleKeyDown}>
                    <div
                        className="confirm-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="confirm-dialog-title"
                        aria-describedby="confirm-dialog-message"
                        ref={dialogRef}
                        tabIndex={-1}
                    >
                        <div className="confirm-header">
                            <h3 id="confirm-dialog-title" className="confirm-title">{dialog.title}</h3>
                        </div>
                        {dialog.message && (
                            <div id="confirm-dialog-message" className="confirm-message">
                                {dialog.message}
                            </div>
                        )}
                        <div className="confirm-actions">
                            <button
                                className="btn-secondary"
                                type="button"
                                ref={cancelBtnRef}
                                onClick={() => closeDialog(false)}
                            >
                                {dialog.cancelText}
                            </button>
                            <button
                                className="btn-primary"
                                type="button"
                                ref={confirmBtnRef}
                                onClick={() => closeDialog(true)}
                            >
                                {dialog.confirmText}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ConfirmDialogContext.Provider>
    )
}

export default ConfirmDialogContext
