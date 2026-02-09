import { useContext } from 'react'
import { ThemeContext } from '../contexts/ThemeContext'

/**
 * Custom hook to use theme context
 * @returns {object} { theme, toggleTheme, isLoading }
 */
export function useTheme() {
    const context = useContext(ThemeContext)
    if (!context) {
        throw new Error('useTheme must be used within ThemeProvider')
    }
    return context
}
