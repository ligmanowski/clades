<!-- src/components/accordion/FinanceAccordion.vue -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'

type Metric = {
  label?: string
  value: string | number
  trend?: 'up' | 'down' | null
  /** Responsive priority: 1 = always visible (sm+), 2 = md+, 3 = lg+, 4 = xl+ */
  priority?: 1 | 2 | 3 | 4
}

const props = defineProps<{
  title: string
  icon?: string
  /** URL for company/asset logo (takes precedence over icon) */
  logoUrl?: string | null
  badge?: number | string | null
  rightText?: string | null
  metrics?: Metric[] | null
  defaultOpen?: boolean
}>()

const open = ref(!!props.defaultOpen)
watch(() => props.defaultOpen, v => (open.value = !!v))

/* Handle logo load errors - fallback to icon */
const logoError = ref(false)
function onLogoError() { logoError.value = true }
watch(() => props.logoUrl, () => { logoError.value = false })

/* Parse "Total R$ X • P/L Y% • Alloc Z%" into tokens with auto-priority */
const parsedFromRightText = computed<Metric[]>(() => {
  const src = (props.rightText || '')
    .split('•')
    .map(s => s.trim())
    .filter(Boolean)

  return src.map((part, idx) => {
    const m = part.match(/^([^:]+?)\s*[: ]\s*(.+)$/)
    const label = m ? m[1].trim() : ''
    const value = (m ? m[2] : part).trim()
    let trend: Metric['trend'] = null
    const num = Number(value.replace(/[^\d\-+.]/g, ''))
    if (!Number.isNaN(num) && /%$/.test(value)) trend = num >= 0 ? 'up' : 'down'
    // Auto-assign priority: first 2 = high priority, rest = lower
    const priority = (idx < 2 ? 1 : idx < 3 ? 2 : idx < 4 ? 3 : 4) as Metric['priority']
    return { label, value, trend, priority }
  })
})

/* Structured metrics take precedence */
const displayMetrics = computed<Metric[]>(() => {
  if (Array.isArray(props.metrics) && props.metrics.length) return props.metrics
  return parsedFromRightText.value
})

/* Group metrics by priority for responsive display */
const metricsByPriority = computed(() => ({
  p1: displayMetrics.value.filter(m => (m.priority ?? 1) === 1),
  p2: displayMetrics.value.filter(m => (m.priority ?? 1) === 2),
  p3: displayMetrics.value.filter(m => (m.priority ?? 1) === 3),
  p4: displayMetrics.value.filter(m => (m.priority ?? 1) === 4),
}))

function toggle() { open.value = !open.value }
</script>

<template>
  <!-- mb-* gives spacing between accordions; border stays, no inner divider -->
  <div class="mb-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-900/40">
    <!-- Header -->
    <button type="button" class="w-full" @click="toggle">
      <!-- MOBILE: Stacked layout (below sm) -->
      <div class="sm:hidden px-3 py-3">
        <!-- Row 1: Title + Badge + Caret -->
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2 min-w-0">
            <!-- Logo or Icon -->
            <span
              v-if="logoUrl && !logoError"
              class="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white dark:bg-gray-800 overflow-hidden flex-shrink-0"
            >
              <img :src="logoUrl" alt="" class="w-6 h-6 object-contain" @error="onLogoError" />
            </span>
            <span
              v-else-if="icon"
              class="inline-flex h-8 w-8 items-center justify-center rounded-md bg-surface-100 text-surface-700 dark:bg-gray-800 dark:text-gray-200 flex-shrink-0"
            >
              <i :class="icon" class="text-sm" />
            </span>

            <span class="text-sm font-medium text-surface-900 dark:text-surface-0 truncate">{{ title }}</span>
            <span
              v-if="badge !== null && badge !== undefined"
              class="inline-flex min-w-[24px] justify-center rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex-shrink-0"
            >
              {{ badge }}
            </span>
          </div>
          <i class="pi text-gray-500 text-sm flex-shrink-0 ml-2" :class="open ? 'pi-chevron-up' : 'pi-chevron-down'" />
        </div>

        <!-- Row 2: All metrics stacked horizontally, wrapping -->
        <div v-if="displayMetrics.length" class="flex flex-wrap gap-x-3 gap-y-1">
          <template v-for="(m, i) in displayMetrics" :key="`mob-${i}`">
            <div class="flex items-center gap-1 leading-tight">
              <span class="text-[10px] text-muted-color" v-if="m.label">{{ m.label }}</span>
              <span
                class="text-xs font-semibold"
                :class="[
                  m.trend === 'up' ? 'text-emerald-600' : '',
                  m.trend === 'down' ? 'text-red-500' : '',
                  !m.trend ? 'text-surface-900 dark:text-surface-0' : ''
                ]"
              >
                {{ m.value }}
                <i v-if="m.trend" :class="['pi text-[10px]', m.trend === 'up' ? 'pi-arrow-up-right' : 'pi-arrow-down-right']" />
              </span>
            </div>
          </template>
        </div>
      </div>

      <!-- DESKTOP: Inline layout (sm and above) -->
      <div
        class="hidden sm:grid items-center gap-2 sm:gap-4 px-3 sm:px-5 py-3 sm:py-4"
        style="grid-template-columns: minmax(0,1fr) auto 1.25rem;"
      >
        <!-- Left: logo/icon + title + badge -->
        <div class="flex items-center gap-2 sm:gap-3 min-h-[36px] sm:min-h-[40px]">
          <!-- Logo or Icon -->
          <span
            v-if="logoUrl && !logoError"
            class="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md bg-white dark:bg-gray-800 overflow-hidden flex-shrink-0"
          >
            <img
              :src="logoUrl"
              alt=""
              class="w-6 h-6 sm:w-7 sm:h-7 object-contain"
              @error="onLogoError"
            />
          </span>
          <span
            v-else-if="icon"
            class="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md bg-surface-100 text-surface-700 dark:bg-gray-800 dark:text-gray-200 flex-shrink-0"
          >
            <i :class="icon" class="text-sm sm:text-base" />
          </span>

          <!-- Title + Badge -->
          <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span class="text-sm sm:text-base font-medium text-surface-900 dark:text-surface-0 truncate">
              {{ title }}
            </span>
            <span
              v-if="badge !== null && badge !== undefined"
              class="inline-flex min-w-[24px] sm:min-w-[32px] justify-center rounded-full bg-emerald-500/15 px-1.5 sm:px-2 py-0.5 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300 flex-shrink-0"
            >
              {{ badge }}
            </span>
          </div>
        </div>

        <!-- Right: Responsive metrics -->
        <div class="flex items-center gap-3 sm:gap-4 md:gap-6 text-right">
          <!-- Priority 1: Always visible (sm+) -->
          <template v-for="(m, i) in metricsByPriority.p1" :key="`p1-${i}`">
            <div class="flex flex-col items-end justify-center leading-tight">
              <span class="text-xs text-muted-color" v-if="m.label">{{ m.label }}</span>
              <span
                class="text-xs sm:text-sm font-semibold"
                :class="[
                  m.trend === 'up' ? 'text-emerald-600' : '',
                  m.trend === 'down' ? 'text-red-500' : '',
                  !m.trend ? 'text-surface-900 dark:text-surface-0' : ''
                ]"
              >
                {{ m.value }}
                <i v-if="m.trend" :class="['pi text-[10px] sm:text-xs', m.trend === 'up' ? 'pi-arrow-up-right' : 'pi-arrow-down-right']" />
              </span>
            </div>
          </template>

          <!-- Priority 2: md+ screens -->
          <template v-for="(m, i) in metricsByPriority.p2" :key="`p2-${i}`">
            <div class="hidden md:flex flex-col items-end justify-center leading-tight">
              <span class="text-xs text-muted-color" v-if="m.label">{{ m.label }}</span>
              <span
                class="text-sm font-semibold"
                :class="[
                  m.trend === 'up' ? 'text-emerald-600' : '',
                  m.trend === 'down' ? 'text-red-500' : '',
                  !m.trend ? 'text-surface-900 dark:text-surface-0' : ''
                ]"
              >
                {{ m.value }}
                <i v-if="m.trend" :class="['pi text-xs', m.trend === 'up' ? 'pi-arrow-up-right' : 'pi-arrow-down-right']" />
              </span>
            </div>
          </template>

          <!-- Priority 3: lg+ screens -->
          <template v-for="(m, i) in metricsByPriority.p3" :key="`p3-${i}`">
            <div class="hidden lg:flex flex-col items-end justify-center leading-tight">
              <span class="text-xs text-muted-color" v-if="m.label">{{ m.label }}</span>
              <span
                class="text-sm font-semibold"
                :class="[
                  m.trend === 'up' ? 'text-emerald-600' : '',
                  m.trend === 'down' ? 'text-red-500' : '',
                  !m.trend ? 'text-surface-900 dark:text-surface-0' : ''
                ]"
              >
                {{ m.value }}
                <i v-if="m.trend" :class="['pi text-xs', m.trend === 'up' ? 'pi-arrow-up-right' : 'pi-arrow-down-right']" />
              </span>
            </div>
          </template>

          <!-- Priority 4: xl+ screens -->
          <template v-for="(m, i) in metricsByPriority.p4" :key="`p4-${i}`">
            <div class="hidden xl:flex flex-col items-end justify-center leading-tight">
              <span class="text-xs text-muted-color" v-if="m.label">{{ m.label }}</span>
              <span
                class="text-sm font-semibold"
                :class="[
                  m.trend === 'up' ? 'text-emerald-600' : '',
                  m.trend === 'down' ? 'text-red-500' : '',
                  !m.trend ? 'text-surface-900 dark:text-surface-0' : ''
                ]"
              >
                {{ m.value }}
                <i v-if="m.trend" :class="['pi text-xs', m.trend === 'up' ? 'pi-arrow-up-right' : 'pi-arrow-down-right']" />
              </span>
            </div>
          </template>
        </div>

        <!-- Caret -->
        <i
          class="pi justify-self-end text-gray-500 text-sm sm:text-base"
          :class="open ? 'pi-chevron-up' : 'pi-chevron-down'"
        />
      </div>
    </button>

    <!-- Content -->
    <transition name="fade">
      <div v-show="open" class="px-3 sm:px-5 pb-4 sm:pb-5">
        <slot />
      </div>
    </transition>
  </div>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity .16s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.text-muted-color { @apply text-gray-500 dark:text-gray-400; }
.bg-surface-100 { @apply bg-gray-100 dark:bg-gray-800/60; }
.text-surface-900 { @apply text-gray-900; }
.text-surface-0 { @apply text-white; }
</style>
