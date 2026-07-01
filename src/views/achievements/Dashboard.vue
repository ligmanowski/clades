<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DataView from 'primevue/dataview'
import Tag from 'primevue/tag'
import ProgressSpinner from 'primevue/progressspinner'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { AchievementService, type Achievement, type AchievementMetadata } from '@/services/AchievementService'

const { t } = useI18n()
const { selectedId } = UsePortfolioSelection()

const loading = ref(false)
const achievements = ref<Achievement[]>([])
const newlyUnlocked = ref<Achievement[]>([])
const error = ref<string | null>(null)

// Load achievements when portfolio changes
watch(selectedId, async (newId) => {
  if (!newId) {
    achievements.value = []
    newlyUnlocked.value = []
    return
  }
  await loadAchievements(newId)
}, { immediate: true })

async function loadAchievements(portfolioId: string) {
  loading.value = true
  error.value = null
  try {
    const response = await AchievementService.listAchievements(portfolioId, true)
    achievements.value = response.achievements
    newlyUnlocked.value = response.newlyUnlocked
  } catch (err: any) {
    console.error('[Achievements] Failed to load:', err)
    error.value = err?.message || 'Failed to load achievements'
    achievements.value = []
    newlyUnlocked.value = []
  } finally {
    loading.value = false
  }
}

function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') selectedId.value = payload
  else if (payload && typeof payload === 'object') selectedId.value = payload.id ?? payload.value ?? null
  else selectedId.value = null as any
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function getTypeSeverity(type: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' | undefined {
  switch (type) {
    case 'PerformanceBadge': return 'info'
    case 'MilestoneBadge': return 'success'
    case 'ConsistencyBadge': return 'contrast'
    case 'DividendBadge': return 'warn'
    default: return 'secondary'
  }
}

function getTypeLabel(type: string): string {
  switch (type) {
    case 'PerformanceBadge': return t('achievements.type-performance')
    case 'MilestoneBadge': return t('achievements.type-milestone')
    case 'ConsistencyBadge': return t('achievements.type-consistency')
    case 'DividendBadge': return t('achievements.type-dividend')
    default: return type
  }
}

function parseMetadata(metadata: string | null | undefined): AchievementMetadata | null {
  return AchievementService.parseMetadata(metadata)
}

function isNewlyUnlocked(achievement: Achievement): boolean {
  return newlyUnlocked.value.some(a => a.id === achievement.id)
}

// Get translated achievement name (falls back to backend name if translation missing)
function getAchievementName(achievement: Achievement): string {
  const key = `achievement-badges.${achievement.code}.name`
  const translated = t(key)
  // If translation exists (not the key itself), use it; otherwise fallback to backend name
  return translated !== key ? translated : achievement.name
}

// Get translated achievement description (falls back to backend description if translation missing)
function getAchievementDescription(achievement: Achievement): string {
  const key = `achievement-badges.${achievement.code}.description`
  const translated = t(key)
  return translated !== key ? translated : achievement.description
}
</script>

<template>
  <div class="card max-w-6xl mx-auto p-6">
    <h2 class="text-2xl font-semibold mb-4">{{ t('achievements.title') }}</h2>

    <!-- Portfolio Selector -->
    <div class="mb-4">
      <FinancePortfolioSelector class="w-full md:w-[28rem]" @change="onPortfolioChange" />
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="flex items-center justify-center py-12">
      <ProgressSpinner style="width: 50px; height: 50px" />
      <span class="ml-3 text-muted-color">{{ t('achievements.loading') }}</span>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="rounded-xl border border-red-200 bg-red-50 text-red-800 p-4">
      {{ error }}
    </div>

    <!-- No Portfolio Selected -->
    <div v-else-if="!selectedId" class="text-muted-color py-8 text-center">
      {{ t('achievements.select-portfolio') }}
    </div>

    <!-- No Achievements -->
    <div v-else-if="achievements.length === 0" class="text-muted-color py-8 text-center">
      <i class="pi pi-trophy text-6xl mb-4 text-surface-300"></i>
      <p>{{ t('achievements.no-achievements') }}</p>
    </div>

    <!-- Achievements DataView -->
    <DataView v-else :value="achievements" :layout="'grid'">
      <template #grid="{ items }">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div
            v-for="achievement in items"
            :key="achievement.id"
            class="p-4 border rounded-xl bg-surface-0 dark:bg-surface-900 shadow-sm hover:shadow-md transition-shadow relative"
            :class="{ 'ring-2 ring-yellow-400 ring-offset-2': isNewlyUnlocked(achievement) }"
          >
            <!-- Newly Unlocked Badge -->
            <div
              v-if="isNewlyUnlocked(achievement)"
              class="absolute -top-2 -right-2 bg-yellow-400 text-yellow-900 text-xs font-bold px-2 py-1 rounded-full"
            >
              {{ t('achievements.newly-unlocked') }}
            </div>

            <!-- Icon and Title -->
            <div class="flex items-start gap-3 mb-3">
              <div class="text-4xl text-primary">
                <i :class="achievement.icon"></i>
              </div>
              <div class="flex-1">
                <h3 class="font-semibold text-lg">{{ getAchievementName(achievement) }}</h3>
                <Tag :severity="getTypeSeverity(achievement.type)" :value="getTypeLabel(achievement.type)" class="text-xs" />
              </div>
            </div>

            <!-- Description -->
            <p class="text-sm text-muted-color mb-3">{{ getAchievementDescription(achievement) }}</p>

            <!-- Metadata (ticker, variation, etc.) -->
            <div v-if="parseMetadata(achievement.metadata)" class="text-xs text-muted-color mb-2">
              <template v-if="parseMetadata(achievement.metadata)?.ticker">
                <span class="font-semibold">{{ parseMetadata(achievement.metadata)?.ticker }}</span>
                <span v-if="parseMetadata(achievement.metadata)?.variationPercent !== undefined">
                  : {{ parseMetadata(achievement.metadata)!.variationPercent! >= 0 ? '+' : '' }}{{ parseMetadata(achievement.metadata)?.variationPercent?.toFixed(2) }}%
                </span>
              </template>
              <template v-else-if="parseMetadata(achievement.metadata)?.portfolioValue">
                R$ {{ parseMetadata(achievement.metadata)?.portfolioValue?.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) }}
              </template>
              <template v-else-if="parseMetadata(achievement.metadata)?.totalDividendsBRL">
                R$ {{ parseMetadata(achievement.metadata)?.totalDividendsBRL?.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) }}
              </template>
              <template v-else-if="parseMetadata(achievement.metadata)?.streakMonths">
                {{ parseMetadata(achievement.metadata)?.streakMonths }} months
              </template>
            </div>

            <!-- Unlock Date -->
            <div class="text-xs text-muted-color border-t pt-2 mt-2">
              <i class="pi pi-calendar mr-1"></i>
              {{ t('achievements.unlocked-at') }} {{ formatDate(achievement.unlockedAt) }}
            </div>
          </div>
        </div>
      </template>
    </DataView>
  </div>
</template>
