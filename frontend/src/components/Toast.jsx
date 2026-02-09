import { useEffect } from 'react'
import '../styles/toast.css'

/**
 * Toast notification component
 * @param {string} message - Toast message
 * @param {boolean} isSuccess - True for success (green), false for error (red)
 * @param {number} duration - How long to show (ms), 0 = permanent
 * @param {function} onClose - Callback when toast closes
 */
export function Toast({ message, isSuccess = true, duration = 3000, onClose }) {
    useEffect(() => {
        if (duration > 0) {
            const timer = setTimeout(() => {
                onClose?.()
            }, duration)
            return () => clearTimeout(timer)
        }
    }, [duration, onClose])

    if (!message) return null

    const className = `toast ${isSuccess ? 'toast-success' : 'toast-error'}`

    return (
        <div className={className}>
            {isSuccess ? '✓' : '✗'} {message}
        </div>
    )
}

export default Toast
