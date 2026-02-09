import { createContext, useState, useEffect } from 'react'

export const ThemeContext = createContext()

/**
 * Theme Provider Component
 * 
 * Manages light/dark theme state globally.
 * - Detects system theme preference on mount
 * - Loads saved user preference from localStorage
 * - Applies theme to document root
 * - User preference overrides system preference
 */
export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState('dark')
    const [isLoading, setIsLoading] = useState(true)

    // Initialize theme on mount
    useEffect(() => {
        // Check for saved user preference
        const savedTheme = localStorage.getItem('app-theme')

        if (savedTheme) {
            // User has manually chosen a theme before
            setTheme(savedTheme)
            applyTheme(savedTheme)
        } else {
            // Try to detect system preference
            const systemPreference = detectSystemTheme()
            setTheme(systemPreference)
            applyTheme(systemPreference)
        }

        setIsLoading(false)
    }, [])

    // Toggle theme and persist
    const toggleTheme = () => {
        setTheme(prev => {
            const newTheme = prev === 'light' ? 'dark' : 'light'
            localStorage.setItem('app-theme', newTheme)
            applyTheme(newTheme)
            return newTheme
        })
    }

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme, isLoading }}>
            {children}
        </ThemeContext.Provider>
    )
}

/**
 * Detect system theme preference
 * Uses CSS media query: prefers-color-scheme
 */
function detectSystemTheme() {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark'
    }
    return 'light'
}

/**
 * Apply theme to document root
 * Sets data-theme attribute used by CSS variables
 */
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme)
}
