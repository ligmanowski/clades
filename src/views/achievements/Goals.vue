<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Dropdown from 'primevue/dropdown'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Calendar from 'primevue/calendar'
import ProgressBar from 'primevue/progressbar'
import ProgressSpinner from 'primevue/progressspinner'
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import Card from 'primevue/card'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import FinancePortfolioSelector from '@/components/dropdown/FinancePortfolioSelector.vue'
import FinanceMoney from '@/components/money/FinanceMoney.vue'
import { UsePortfolioSelection } from '@/composables/UsePortfolioSelection'
import { UsePortfolioKpis } from '@/composables/UsePortfolioKpis'
import { GoalService, type Goal, type GoalType, type CreateGoalRequest } from '@/services/GoalService'

const { t } = useI18n()
const toast = useToast()
const confirm = useConfirm()
const { selectedId } = UsePortfolioSelection()
const kpis = UsePortfolioKpis()

// State
const loading = ref(false)
const goals = ref<Goal[]>([])
const error = ref<string | null>(null)

// Dialog state
const dialogVisible = ref(false)
const dialogMode = ref<'create' | 'edit'>('create')
const saving = ref(false)

// Form state
const formGoalId = ref<string | null>(null)
const formGoalType = ref<GoalType>('TotalCurrentValue')
const formTargetValue = ref<number>(0)
const formName = ref<string>('')
const formNotes = ref<string>('')
const formTargetDate = ref<Date | null>(null)

// Goal type options - expanded to include all available metrics
const goalTypeOptions = computed(() => [
  { value: 'TotalCurrentValue', label: t('achievements.goal-type-value'), icon: 'pi-chart-line', color: 'text-sky-500' },
  { value: 'TotalInvestedMoney', label: t('achievements.goal-type-invested'), icon: 'pi-wallet', color: 'text-blue-500' },
  { value: 'AverageDividendsPerMonth', label: t('achievements.goal-type-dividends'), icon: 'pi-calendar', color: 'text-green-500' },
  { value: 'Last12MonthsDividends', label: t('achievements.goal-type-12m-dividends'), icon: 'pi-chart-bar', color: 'text-emerald-500' },
  { value: 'TotalDividends', label: t('achievements.goal-type-total-dividends'), icon: 'pi-dollar', color: 'text-green-600' },
  { value: 'AvgYield', label: t('achievements.goal-type-avg-yield'), icon: 'pi-percentage', color: 'text-amber-500' },
  { value: 'AvgYieldOnCost', label: t('achievements.goal-type-yoc'), icon: 'pi-percentage', color: 'text-orange-500' }
])

// Get current value for a goal type from KPIs
function getCurrentValueForGoalType(goalType: GoalType | string): number {
  switch (goalType) {
    case 'TotalCurrentValue':
      return kpis.currentValue.value
    case 'TotalInvestedMoney':
      return kpis.invested.value
    case 'AverageDividendsPerMonth':
      return kpis.monthlyDividendsAvg.value
    case 'Last12MonthsDividends':
      return kpis.last12MonthsDividends.value
    case 'TotalDividends':
      return kpis.totalDividends.value
    case 'AvgYield':
      return kpis.avgYield.value
    case 'AvgYieldOnCost':
      return kpis.avgYieldOnCost.value
    default:
      return 0
  }
}

// Check if a goal type uses percentage
function isPercentageGoal(goalType: GoalType | string): boolean {
  return goalType === 'AvgYield' || goalType === 'AvgYieldOnCost'
}

// Load goals when portfolio changes
watch(selectedId, async (newId) => {
  if (!newId) {
    goals.value = []
    kpis.reset()
    return
  }
  await loadGoals(newId)
  await kpis.load(newId)
}, { immediate: true })

async function loadGoals(portfolioId: string) {
  loading.value = true
  error.value = null
  try {
    goals.value = await GoalService.listGoals(portfolioId)
  } catch (err: any) {
    console.error('[Goals] Failed to load:', err)
    error.value = err?.message || 'Failed to load goals'
    goals.value = []
  } finally {
    loading.value = false
  }
}

function onPortfolioChange(payload: any) {
  if (typeof payload === 'string') selectedId.value = payload
  else if (payload && typeof payload === 'object') selectedId.value = payload.id ?? payload.value ?? null
  else selectedId.value = null as any
}

function openCreateDialog() {
  dialogMode.value = 'create'
  formGoalId.value = null
  formGoalType.value = 'TotalCurrentValue'
  formTargetValue.value = 0
  formName.value = ''
  formNotes.value = ''
  formTargetDate.value = null
  dialogVisible.value = true
}

function openEditDialog(goal: Goal) {
  dialogMode.value = 'edit'
  formGoalId.value = goal.id
  formGoalType.value = goal.goalType
  formTargetValue.value = goal.targetValue
  formName.value = goal.name || ''
  formNotes.value = goal.notes || ''
  formTargetDate.value = goal.targetDate ? new Date(goal.targetDate) : null
  dialogVisible.value = true
}

async function saveGoal() {
  if (!selectedId.value) return
  if (formTargetValue.value <= 0) {
    toast.add({ severity: 'warn', summary: t('achievements.goal-error'), detail: t('achievements.goal-target-required'), life: 3000 })
    return
  }

  saving.value = true
  try {
    if (dialogMode.value === 'create') {
      const request: CreateGoalRequest = {
        portfolioId: selectedId.value,
        goalType: formGoalType.value,
        targetValue: formTargetValue.value,
        name: formName.value.trim() || null,
        notes: formNotes.value.trim() || null,
        targetDate: formTargetDate.value?.toISOString() || null
      }
      const response = await GoalService.createGoal(request)
      if (response.success) {
        toast.add({ severity: 'success', summary: t('achievements.goal-created'), detail: response.message, life: 3000 })
        await loadGoals(selectedId.value)
        dialogVisible.value = false
      } else {
        toast.add({ severity: 'error', summary: t('achievements.goal-error'), detail: response.message, life: 5000 })
      }
    } else {
      if (!formGoalId.value) return
      const response = await GoalService.updateGoal({
        id: formGoalId.value,
        targetValue: formTargetValue.value,
        name: formName.value.trim() || null,
        notes: formNotes.value.trim() || null,
        targetDate: formTargetDate.value?.toISOString() || null
      })
      if (response.success) {
        toast.add({ severity: 'success', summary: t('achievements.goal-updated'), detail: response.message, life: 3000 })
        await loadGoals(selectedId.value)
        dialogVisible.value = false
      } else {
        toast.add({ severity: 'error', summary: t('achievements.goal-error'), detail: response.message, life: 5000 })
      }
    }
  } catch (err: any) {
    console.error('[Goals] Save failed:', err)
    toast.add({ severity: 'error', summary: t('achievements.goal-error'), detail: err?.message || 'Failed to save goal', life: 5000 })
  } finally {
    saving.value = false
  }
}

function confirmDelete(goal: Goal) {
  confirm.require({
    message: t('achievements.goal-delete-confirm'),
    header: t('achievements.goal-delete'),
    icon: 'pi pi-exclamation-triangle',
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        const response = await GoalService.deleteGoal(goal.id)
        if (response.success) {
          toast.add({ severity: 'success', summary: t('achievements.goal-deleted'), detail: response.message, life: 3000 })
          if (selectedId.value) await loadGoals(selectedId.value)
        } else {
          toast.add({ severity: 'error', summary: t('achievements.goal-error'), detail: response.message, life: 5000 })
        }
      } catch (err: any) {
        console.error('[Goals] Delete failed:', err)
        toast.add({ severity: 'error', summary: t('achievements.goal-error'), detail: err?.message || 'Failed to delete goal', life: 5000 })
      }
    }
  })
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function getGoalIcon(goalType: GoalType | string): string {
  const option = goalTypeOptions.value.find(o => o.value === goalType)
  return 'pi ' + (option?.icon || 'pi-flag')
}

function getGoalColor(goalType: GoalType | string): string {
  const option = goalTypeOptions.value.find(o => o.value === goalType)
  return option?.color || 'text-gray-500'
}

function getProgressBarColor(percent: number, isCompleted: boolean): string {
  if (isCompleted) return '#22c55e' // green
  if (percent >= 75) return '#3b82f6' // blue
  if (percent >= 50) return '#f59e0b' // amber
  return '#6366f1' // indigo
}

// Compute progress using frontend KPIs instead of backend values
function computeProgress(goal: Goal): { current: number; percent: number; isCompleted: boolean } {
  const current = getCurrentValueForGoalType(goal.goalType)
  const percent = goal.targetValue > 0 ? Math.min(100, (current / goal.targetValue) * 100) : 0
  const isCompleted = current >= goal.targetValue
  return { current, percent, isCompleted }
}
</script>

<template>
  <div class="max-w-6xl mx-auto p-4 space-y-6">
    <Toast />
    <ConfirmDialog />

    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <h2 class="text-2xl font-semibold">{{ t('achievements.goals-title') }}</h2>
      <Button
        v-if="selectedId"
        :label="t('achievements.goal-create')"
        icon="pi pi-plus"
        @click="openCreateDialog"
      />
    </div>

    <!-- Portfolio Selector -->
    <div>
      <FinancePortfolioSelector class="w-full md:w-[28rem]" @change="onPortfolioChange" />
    </div>

    <!-- Loading State -->
    <div v-if="loading || kpis.loading.value" class="flex items-center justify-center py-12">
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

    <!-- Main Content: KPIs + Goals -->
    <template v-else>
      <!-- KPI Cards Grid (matching Dashboard and EarningsReport) -->
      <div class="card">
        <h3 class="text-lg font-medium mb-4">{{ t('achievements.current-metrics') }}</h3>
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
          <!-- Invested -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-invested') }}</span>
                  <span class="font-bold text-lg">
                    <FinanceMoney :value="kpis.invested.value" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #60a5fa; color: #ffffff;">
                  <i class="pi pi-wallet" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Current Value -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-current-value') }}</span>
                  <span class="font-bold text-lg">
                    <FinanceMoney :value="kpis.currentValue.value" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #0ea5e9; color: #ffffff;">
                  <i class="pi pi-chart-line" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Variation -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-variation') }}</span>
                  <span class="font-bold text-lg" :class="kpis.variation.value >= 0 ? 'text-emerald-600' : 'text-red-500'">
                    {{ formatPercent(kpis.variation.value) }}
                  </span>
                </div>
                <span
                  class="w-8 h-8 rounded-full inline-flex justify-center items-center"
                  :style="{ backgroundColor: kpis.variation.value >= 0 ? '#22c55e' : '#ef4444', color: '#ffffff' }"
                >
                  <i :class="kpis.variation.value >= 0 ? 'pi pi-arrow-up-right' : 'pi pi-arrow-down-right'" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Earnings -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-earnings') }}</span>
                  <span class="font-bold text-lg" :class="kpis.earnings.value >= 0 ? 'text-emerald-600' : 'text-red-500'">
                    <FinanceMoney :value="kpis.earnings.value" />
                  </span>
                </div>
                <span
                  class="w-8 h-8 rounded-full inline-flex justify-center items-center"
                  :style="{ backgroundColor: kpis.earnings.value >= 0 ? '#16a34a' : '#ef4444', color: '#ffffff' }"
                >
                  <i :class="kpis.earnings.value >= 0 ? 'pi pi-plus' : 'pi pi-minus'" />
                </span>
              </div>
            </template>
          </Card>

          <!-- FX -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-fx') }}</span>
                  <span class="font-bold text-lg" :class="kpis.fxDeltaPct.value >= 0 ? 'text-emerald-600' : 'text-red-500'">
                    {{ formatPercent(kpis.fxDeltaPct.value) }}
                  </span>
                  <div class="text-xs text-surface-500 dark:text-surface-400">
                    {{ kpis.avgUsdBrl.value.toFixed(4) }} → {{ kpis.currentUsdBrl.value.toFixed(4) }}
                  </div>
                </div>
                <span
                  class="w-8 h-8 rounded-full inline-flex justify-center items-center"
                  :style="{ backgroundColor: kpis.fxDeltaPct.value >= 0 ? '#8b5cf6' : '#a855f7', color: '#ffffff' }"
                >
                  <i class="pi pi-dollar" />
                </span>
              </div>
            </template>
          </Card>
        </div>

        <!-- Dividend Metrics Row -->
        <h3 class="text-lg font-medium mt-6 mb-4">{{ t('achievements.dividend-metrics') }}</h3>
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <!-- Monthly Average -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-monthly-avg') }}</span>
                  <span class="font-bold text-lg text-green-600">
                    <FinanceMoney :value="kpis.monthlyDividendsAvg.value" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #22c55e; color: #ffffff;">
                  <i class="pi pi-calendar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Last 12 Months -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-last-12m') }}</span>
                  <span class="font-bold text-lg text-green-600">
                    <FinanceMoney :value="kpis.last12MonthsDividends.value" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #10b981; color: #ffffff;">
                  <i class="pi pi-chart-bar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Total Dividends -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-total-dividends') }}</span>
                  <span class="font-bold text-lg text-green-600">
                    <FinanceMoney :value="kpis.totalDividends.value" />
                  </span>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #059669; color: #ffffff;">
                  <i class="pi pi-dollar" />
                </span>
              </div>
            </template>
          </Card>

          <!-- Yield Metrics -->
          <Card class="h-full border border-surface shadow-none">
            <template #content>
              <div class="flex justify-between gap-4">
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <span class="text-surface-500 dark:text-surface-400 text-sm">{{ t('achievements.kpi-avg-yield') }}</span>
                  <span class="font-bold text-lg text-amber-600">{{ formatPercent(kpis.avgYield.value) }}</span>
                  <div class="text-xs text-surface-500 dark:text-surface-400 mt-1">
                    <span>{{ t('achievements.kpi-yoc') }}: </span>
                    <span class="font-medium">{{ formatPercent(kpis.avgYieldOnCost.value) }}</span>
                  </div>
                </div>
                <span class="w-8 h-8 rounded-full inline-flex justify-center items-center" style="background-color: #F59E0B; color: #ffffff;">
                  <i class="pi pi-percentage" />
                </span>
              </div>
            </template>
          </Card>
        </div>
      </div>

      <!-- Goals Section -->
      <div class="card">
        <h3 class="text-lg font-medium mb-4">{{ t('achievements.your-goals') }}</h3>

        <!-- No Goals -->
        <div v-if="goals.length === 0" class="flex flex-col items-center justify-center py-12 text-center">
          <i class="pi pi-flag text-5xl mb-4 text-surface-300"></i>
          <p class="text-muted-color mb-4">{{ t('achievements.goals-empty') }}</p>
          <Button :label="t('achievements.goal-create')" icon="pi pi-plus" @click="openCreateDialog" />
        </div>

        <!-- Goals List -->
        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="goal in goals"
            :key="goal.id"
            class="p-4 border rounded-xl bg-surface-0 dark:bg-surface-900 shadow-sm hover:shadow-md transition-shadow relative"
            :class="{ 'ring-2 ring-green-400': computeProgress(goal).isCompleted }"
          >
            <!-- Completed Badge -->
            <div
              v-if="computeProgress(goal).isCompleted"
              class="absolute -top-2 -right-2 bg-green-500 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1"
            >
              <i class="pi pi-check text-xs"></i>
              {{ t('achievements.goal-completed') }}
            </div>

            <!-- Goal Header -->
            <div class="flex items-start gap-3 mb-4">
              <div class="text-3xl" :class="getGoalColor(goal.goalType)">
                <i :class="getGoalIcon(goal.goalType)"></i>
              </div>
              <div class="flex-1">
                <h3 class="font-semibold text-lg">
                  {{ goal.name || goalTypeOptions.find(o => o.value === goal.goalType)?.label || goal.goalTypeName }}
                </h3>
                <span class="text-sm text-muted-color">{{ goalTypeOptions.find(o => o.value === goal.goalType)?.label || goal.goalTypeName }}</span>
              </div>
              <!-- Actions -->
              <div class="flex gap-1">
                <Button icon="pi pi-pencil" text rounded severity="secondary" @click="openEditDialog(goal)" />
                <Button icon="pi pi-trash" text rounded severity="danger" @click="confirmDelete(goal)" />
              </div>
            </div>

            <!-- Progress Section -->
            <div class="mb-4">
              <div class="flex justify-between text-sm mb-2">
                <span class="text-muted-color">{{ t('achievements.goal-current') }}</span>
                <span class="font-semibold">
                  <template v-if="isPercentageGoal(goal.goalType)">
                    {{ formatPercent(computeProgress(goal).current) }}
                  </template>
                  <template v-else>
                    {{ formatCurrency(computeProgress(goal).current) }}
                  </template>
                </span>
              </div>
              <ProgressBar
                :value="computeProgress(goal).percent"
                :showValue="false"
                style="height: 8px"
                :pt="{
                  value: { style: { background: getProgressBarColor(computeProgress(goal).percent, computeProgress(goal).isCompleted) } }
                }"
              />
              <div class="flex justify-between text-sm mt-2">
                <span class="text-muted-color">{{ t('achievements.goal-target') }}</span>
                <span class="font-semibold">
                  <template v-if="isPercentageGoal(goal.goalType)">
                    {{ formatPercent(goal.targetValue) }}
                  </template>
                  <template v-else>
                    {{ formatCurrency(goal.targetValue) }}
                  </template>
                </span>
              </div>
            </div>

            <!-- Progress Percent -->
            <div class="text-center mb-3">
              <span class="text-2xl font-bold" :class="computeProgress(goal).isCompleted ? 'text-green-500' : 'text-primary'">
                {{ computeProgress(goal).percent.toFixed(1) }}%
              </span>
            </div>

            <!-- Notes -->
            <div v-if="goal.notes" class="text-sm text-muted-color mb-2 italic">
              {{ goal.notes }}
            </div>

            <!-- Footer (dates) -->
            <div class="text-xs text-muted-color border-t pt-2 mt-2 flex justify-between">
              <span v-if="goal.targetDate">
                <i class="pi pi-calendar-times mr-1"></i>
                {{ t('achievements.goal-deadline') }}: {{ formatDate(goal.targetDate) }}
              </span>
              <span v-if="computeProgress(goal).isCompleted && goal.completedAt">
                <i class="pi pi-check-circle mr-1 text-green-500"></i>
                {{ formatDate(goal.completedAt) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Create/Edit Dialog -->
    <Dialog
      v-model:visible="dialogVisible"
      :header="dialogMode === 'create' ? t('achievements.goal-create') : t('achievements.goal-edit')"
      modal
      class="w-full max-w-lg"
    >
      <div class="flex flex-col gap-4">
        <!-- Goal Type (only for create) -->
        <div v-if="dialogMode === 'create'" class="flex flex-col gap-2">
          <label class="font-medium">{{ t('achievements.goal-type') }}</label>
          <Dropdown
            v-model="formGoalType"
            :options="goalTypeOptions"
            optionLabel="label"
            optionValue="value"
            class="w-full"
          />
        </div>

        <!-- Target Value -->
        <div class="flex flex-col gap-2">
          <label class="font-medium">
            {{ t('achievements.goal-target') }}
            {{ isPercentageGoal(formGoalType) ? '(%)' : '(R$)' }}
          </label>
          <InputNumber
            v-model="formTargetValue"
            :mode="isPercentageGoal(formGoalType) ? 'decimal' : 'currency'"
            :currency="isPercentageGoal(formGoalType) ? undefined : 'BRL'"
            :locale="isPercentageGoal(formGoalType) ? undefined : 'pt-BR'"
            :min="0"
            :suffix="isPercentageGoal(formGoalType) ? '%' : undefined"
            class="w-full"
          />
        </div>

        <!-- Name (optional) -->
        <div class="flex flex-col gap-2">
          <label class="font-medium">{{ t('achievements.goal-name') }} ({{ t('achievements.optional') }})</label>
          <InputText v-model="formName" class="w-full" :placeholder="t('achievements.goal-name-placeholder')" />
        </div>

        <!-- Target Date (optional) -->
        <div class="flex flex-col gap-2">
          <label class="font-medium">{{ t('achievements.goal-deadline') }} ({{ t('achievements.optional') }})</label>
          <Calendar v-model="formTargetDate" dateFormat="dd/mm/yy" showIcon class="w-full" />
        </div>

        <!-- Notes (optional) -->
        <div class="flex flex-col gap-2">
          <label class="font-medium">{{ t('achievements.goal-notes') }} ({{ t('achievements.optional') }})</label>
          <Textarea v-model="formNotes" rows="3" class="w-full" :placeholder="t('achievements.goal-notes-placeholder')" />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <Button :label="t('common.cancel')" text @click="dialogVisible = false" :disabled="saving" />
          <Button :label="t('common.save')" icon="pi pi-check" @click="saveGoal" :loading="saving" />
        </div>
      </template>
    </Dialog>
  </div>
</template>
