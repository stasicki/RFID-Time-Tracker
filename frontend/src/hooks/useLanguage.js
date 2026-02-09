import { useContext } from 'react'
import { LanguageContext } from '../contexts/LanguageContext'
import { getTranslation } from '../translations'

/**
 * Custom hook to access language context and translation functions
 * Returns: { language, setLanguage, t(key, params) }
 */
export function useLanguage() {
  const context = useContext(LanguageContext)
  
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }

  // Translation function that uses current language from context
  function t(key, params = {}) {
    const translations = getTranslation(context.language)
    let value = translations[key] || key

    // Replace template parameters like {page}, {total}
    Object.entries(params).forEach(([param, val]) => {
      value = value.replace(`{${param}}`, val)
    })

    return value
  }

  return {
    language: context.language,
    setLanguage: context.setLanguage,
    isLoading: context.isLoading,
    t
  }
}

export default useLanguage
