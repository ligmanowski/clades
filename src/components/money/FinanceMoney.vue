<template>
  <span :class="['whitespace-nowrap', negative ? 'text-red-600' : '']">
    {{ formatted }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** Raw numeric value to format */
  value: number | string | null | undefined
  /** ISO currency code, e.g. 'BRL' | 'USD' | 'EUR' */
  currency?: string
  /** Locale for formatting. Defaults to 'pt-BR' for BRL, otherwise 'en-US'. */
  locale?: string
  /** Use compact notation like R$ 1,2 mi */
  compact?: boolean
  /** Fraction digits (defaults to 2) */
  fractionDigits?: number
}>()

const numeric = computed(() => {
  const n = Number(props.value)
  return Number.isFinite(n) ? n : 0
})
const negative = computed(() => numeric.value < 0)

const formatted = computed(() => {
  const currency = props.currency ?? 'BRL'
  const locale = props.locale ?? (currency === 'BRL' ? 'pt-BR' : 'en-US')
  const fraction = Number.isFinite(props.fractionDigits as number) ? (props.fractionDigits as number) : 2

  const fmt = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
    notation: props.compact ? 'compact' : 'standard',
    compactDisplay: 'short'
  })

  return fmt.format(numeric.value)
})
</script>
