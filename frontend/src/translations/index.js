// Translation loader
import { en } from './en'
import { pl } from './pl'

const translations = {
  en,
  pl
}

export function getTranslation(language) {
  return translations[language] || translations.en
}

export function t(key, language = 'en', params = {}) {
  const translation = getTranslation(language)
  let value = translation[key] || key

  // Replace template parameters like {page}, {total}
  Object.entries(params).forEach(([param, value]) => {
    value = value.replace(`{${param}}`, value)
  })

  return value
}
