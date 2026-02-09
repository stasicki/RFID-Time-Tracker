import { useEffect, useRef, useState } from 'react'
import '../styles/scanbar.css'
import { useLanguage } from '../hooks/useLanguage'

/**
 * RFID Scan Input Display
 * 
 * This component:
 * - Displays a manual input field for fallback scanning (operator can type UID manually)
 * - The global RFID scanner (keyboard-wedge) detects fast scanning patterns independently
 * - Manual entry: operator types slowly, presses Enter, and the typed UID is treated as a scanned value
 * 
 * @param {function} onScan - callback(uid) called when a UID is submitted (either by scan or manual entry)
 */
export function ScanBar({ onScan }) {
    const { t } = useLanguage()
    const [manualInput, setManualInput] = useState('')
    const inputRef = useRef(null)

    // Clear manual input when a real scan completes (removes any leaked chars from state)
    useEffect(() => {
        const handleScanComplete = () => {
            setManualInput('')
        }
        window.addEventListener('rfid:scan-complete', handleScanComplete)
        return () => window.removeEventListener('rfid:scan-complete', handleScanComplete)
    }, [])

    const handleKeyDown = (e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        e.stopPropagation()

        const uid = (manualInput || '').trim()
        if (uid.length < 1) return

        // Call the scan handler with the manual entry
        if (onScan) {
            onScan(uid)
        }

        // Clear the input after submission
        setManualInput('')

        // Remove focus so scanner keystrokes don't append here
        if (inputRef.current) {
            inputRef.current.blur()
        }
    }

    return (
        <div className="scan-bar">
            <label htmlFor="scanInput">{t('scanbar.label')}</label>
            <input
                id="scanInput"
                ref={inputRef}
                type="text"
                placeholder={t('scanbar.placeholder')}
                autoComplete="off"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                onKeyDown={handleKeyDown}
            />
        </div>
    )
}

export default ScanBar
