// src/composables/useDateFormat.ts
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Composable for locale-aware date formatting.
 * Returns dates in DD/MM/YYYY for pt/es locales, MM/DD/YYYY for en.
 */
export function useDateFormat() {
  const { locale } = useI18n()

  /**
   * PrimeVue Calendar dateFormat for the current locale.
   * dd/mm/yy for Portuguese and Spanish, mm/dd/yy for English.
   */
  const calendarDateFormat = computed(() => {
    if (locale.value === 'pt' || locale.value === 'es') {
      return 'dd/mm/yy'
    }
    return 'mm/dd/yy'
  })

  /**
   * Format a date based on the current locale.
   * @param v - Date string, Date object, or null/undefined
   * @returns Formatted date string or empty string
   */
  function formatDate(v: unknown): string {
    if (!v) return ''
    const d = new Date(String(v))
    if (Number.isNaN(d.getTime())) return String(v ?? '')

    const day = String(d.getDate()).padStart(2, '0')
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const year = d.getFullYear()

    // DD/MM/YYYY for Portuguese and Spanish, MM/DD/YYYY for English
    if (locale.value === 'pt' || locale.value === 'es') {
      return `${day}/${month}/${year}`
    }
    return `${month}/${day}/${year}`
  }

  /**
   * Format a date in ISO format (YYYY-MM-DD).
   * @param v - Date string, Date object, or null/undefined
   * @returns ISO formatted date string or empty string
   */
  function formatDateISO(v: unknown): string {
    if (!v) return ''
    const d = new Date(String(v))
    if (Number.isNaN(d.getTime())) return String(v ?? '')
    return d.toISOString().slice(0, 10)
  }

  return {
    formatDate,
    formatDateISO,
    calendarDateFormat
  }
}

export default useDateFormat
