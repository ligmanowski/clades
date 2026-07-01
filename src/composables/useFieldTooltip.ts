import { useI18n } from 'vue-i18n'

/**
 * Composable to provide tooltip text for form fields
 * Usage:
 * const { getTooltip } = useFieldTooltip('moduleName')
 * Then in template: v-tooltip="getTooltip('fieldName')"
 *
 * This will look for locale key: moduleName.tooltips.fieldName
 * If not found, returns a default helper message
 */
export function useFieldTooltip(modulePrefix: string) {
  const { t, te } = useI18n()

  const getTooltip = (fieldName: string, fallback?: string): string => {
    const tooltipKey = `${modulePrefix}.tooltips.${fieldName}`

    // Check if the tooltip key exists in locales
    if (te(tooltipKey)) {
      return t(tooltipKey)
    }

    // Return fallback or a generic message
    return fallback || `Enter ${fieldName}`
  }

  const hasTooltip = (fieldName: string): boolean => {
    const tooltipKey = `${modulePrefix}.tooltips.${fieldName}`
    return te(tooltipKey)
  }

  return {
    getTooltip,
    hasTooltip
  }
}
