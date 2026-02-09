import { useEffect, useState } from 'react'

export function useNowTick(intervalMs = 1000, enabled = true) {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        if (!enabled) return
        const id = window.setInterval(() => {
            setNow(Date.now())
        }, intervalMs)
        return () => window.clearInterval(id)
    }, [intervalMs, enabled])

    return now
}
