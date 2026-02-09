import { useEffect, useRef } from 'react'

/**
 * useGlobalRFIDScan - Detects RFID scanner input globally via keyboard wedge
 * 
 * RFID scanners type UIDs very fast (~10 chars in < 200ms) followed by Enter.
 * This hook detects that pattern globally, regardless of which element has focus.
 * 
 * Detection logic:
 * - Collects printable characters in a buffer with timestamps
 * - When Enter is pressed, checks if buffer has chars typed very quickly
 * - Average time per character < 50ms is typical for RFID scanners
 * - If detected as scan AND buffer has 5+ chars, calls onScan() and prevents default Enter
 * - Otherwise, allows normal keyboard behavior (form submission, etc)
 * 
 * Benefits:
 * - Works regardless of which input has focus
 * - Doesn't break normal form field typing
 * - Prevents false Enter key submissions from scanner
 * - No autofocus mechanism needed
 * - Listener attached only once, callback updated via ref (prevents re-attachment race condition)
 * 
 * @param {function} onScan - (uid: string) => void - called with detected UID
 */
export function useGlobalRFIDScan(onScan) {
    const bufferRef = useRef([]) // {char, timestamp}
    const onScanRef = useRef(onScan) // Always has latest callback
    const isScanningRef = useRef(false)
    const lastKeyTimeRef = useRef(0)
    const MIN_UID_LENGTH = 5
    const RFID_SPEED_MS = 50 // characters typed faster than 50ms apart = RFID scanner
    const IDLE_RESET_MS = 200 // reset buffer after brief idle to avoid slow typing contamination
    
    // Update the callback ref whenever onScan changes
    useEffect(() => {
        onScanRef.current = onScan
    }, [onScan])
    
    // Attach listener only once (no dependency array means it runs once on mount)
    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
            const char = e.key
            const now = Date.now()
            const buffer = bufferRef.current

            // Clear buffer if typing paused for too long (likely human input)
            if (buffer.length > 0) {
                const last = buffer[buffer.length - 1]
                if (last && now - last.timestamp > IDLE_RESET_MS) {
                    buffer.length = 0
                    isScanningRef.current = false
                }
            }
            
            // Collect printable characters (letters, numbers, common control chars)
            if (char.length === 1 && /[a-zA-Z0-9\-:;._\/]/.test(char)) {
                const lastTime = lastKeyTimeRef.current
                if (lastTime > 0 && now - lastTime < RFID_SPEED_MS) {
                    if (!isScanningRef.current) {
                        isScanningRef.current = true
                        
                        // Clear any leaked characters from the focused input
                        try {
                            const active = document.activeElement
                            if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
                                // Clear the input entirely to remove leaked char(s)
                                active.value = ''
                                active.blur()
                            }
                        } catch (err) {
                            // ignore
                        }
                    }
                }

                if (isScanningRef.current) {
                    // Prevent scanner keystrokes from reaching inputs
                    e.preventDefault()
                    e.stopPropagation()
                }

                buffer.push({ char, timestamp: now })
                lastKeyTimeRef.current = now
                // Keep buffer size reasonable (discard very old entries)
                if (buffer.length > 50) {
                    buffer.shift()
                }
                return
            }
            
            // Handle Enter key
            if (char === 'Enter') {
                if (isScanningRef.current) {
                    e.preventDefault()
                    e.stopPropagation()
                }

                if (buffer.length < MIN_UID_LENGTH) {
                    buffer.length = 0
                    isScanningRef.current = false
                    return
                }

                // Calculate if buffer was typed at RFID speed
                const firstChar = buffer[0]
                const lastChar = buffer[buffer.length - 1]
                const timespan = lastChar.timestamp - firstChar.timestamp
                const avgTimePerChar = timespan / (buffer.length - 1)
                
                // If all characters were typed very quickly, it's likely an RFID scan
                if (avgTimePerChar < RFID_SPEED_MS) {
                    const uid = buffer.map(b => b.char).join('')

                    // Clear buffer immediately
                    buffer.length = 0
                    isScanningRef.current = false

                    // Prevent default (stop form submission, etc)
                    e.preventDefault()
                    e.stopPropagation()

                    // Call scan handler with latest callback. If it returns a promise,
                    // wait for it so we can emit a completion event afterwards.
                    try {
                        const maybePromise = onScanRef.current?.(uid)
                        Promise.resolve(maybePromise)
                            .catch(() => {})
                            .then(() => {
                                // Remove any leaked UID characters from focused inputs
                                try {
                                    const active = document.activeElement
                                    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
                                        const val = active.value || ''
                                        if (val.includes(uid)) {
                                            // Remove all occurrences of the uid (most likely appended at end)
                                            active.value = val.split(uid).join('')
                                            // Also try to move caret to end
                                            if (active.setSelectionRange) {
                                                const len = active.value.length
                                                active.setSelectionRange(len, len)
                                            }
                                        }
                                    }
                                } catch (err) {
                                    // ignore
                                }

                                // Dispatch a global event so callers can focus safely after scan finalized
                                try {
                                    window.dispatchEvent(new CustomEvent('rfid:scan-complete', { detail: { uid } }))
                                } catch (err) {
                                    // ignore
                                }
                            })
                    } catch (err) {
                        // ignore
                    }
                } else {
                    // Not a scan; reset buffer so slow typing doesn't block future scans
                    buffer.length = 0
                    isScanningRef.current = false
                }
            }
            
            // Backspace/Delete: allow normal behavior
            // Other keys: allow normal behavior
        }
        
        window.addEventListener('keydown', handleGlobalKeyDown, true) // Use capture phase
        return () => window.removeEventListener('keydown', handleGlobalKeyDown, true)
    }, []) // Empty array: only attach once, never detach or re-attach
}
