import { createContext, useState, useEffect } from 'react'

/**
 * Language Context - Provides language state and translation functions
 * Detects system language (navigator.language) and allows user override
 * Persists user choice to localStorage
 */
export const LanguageContext = createContext()

export function LanguageProvider({ children }) {
    const [language, setLanguageState] = useState('en')
    const [isLoading, setIsLoading] = useState(true)

    // Detect system language
    function detectSystemLanguage() {
        const navLang = navigator.language || navigator.userLanguage || 'en'
        return navLang.toLowerCase().startsWith('pl') ? 'pl' : 'en'
    }

    // Apply language to document (useful for CSS if needed)
    function applyLanguage(lang) {
        document.documentElement.lang = lang
    }

    // Initialize on mount
    useEffect(() => {
        // Try to load saved preference
        const saved = localStorage.getItem('app-language')

        if (saved) {
            // Use saved preference
            setLanguageState(saved)
            applyLanguage(saved)
        } else {
            // Detect system language and save it
            const detected = detectSystemLanguage()
            setLanguageState(detected)
            applyLanguage(detected)
            // Save detected language as user preference
            localStorage.setItem('app-language', detected)
        }

        setIsLoading(false)
    }, [])

    // Allow user to change language
    function changeLanguage(lang) {
        if (lang === 'en' || lang === 'pl') {
            setLanguageState(lang)
            applyLanguage(lang)
            localStorage.setItem('app-language', lang)
        }
    }

    const value = {
        language,
        setLanguage: changeLanguage,
        isLoading
    }

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    )
}
