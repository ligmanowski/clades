<template>
  <div
    class="p-3 sm:p-4 md:p-6 rounded-xl mt-4 sm:mt-6 md:mt-8"
    :style="{ backgroundColor: 'var(--surface-card)', color: 'var(--text-color)' }"
  >
    <h3 class="text-xl sm:text-2xl font-semibold mb-1">{{ t('report-cash-flow.title') }}</h3>
    <p class="text-muted-color text-sm mb-4">{{ t('report-cash-flow.description') }}</p>

    <SelectYourBudget v-if="!selectedBudget" @budgetSelected="budgetSelected" />

    <div v-if="selectedBudget">
      <div class="flex items-center gap-3 mb-4">
        <i :class="selectedBudget.icon" class="text-primary text-xl"></i>
        <span class="font-semibold">{{ selectedBudget.name }}</span>
        <button class="text-sm text-primary underline" @click="selectedBudget = null">
          {{ t('report-cash-flow.switch') }}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-3 mb-4">
        <DatePicker v-model="selectedYear" view="year" dateFormat="yy" showIcon iconDisplay="input" class="w-28" />
        <div class="flex flex-wrap gap-1">
          <button
            v-for="(mLabel, idx) in MONTH_LABELS" :key="idx"
            class="px-2 py-1 text-xs rounded border transition-colors"
            :class="isMonthSelected(idx) ? 'bg-primary text-white border-primary' : 'border-surface-border hover:bg-surface-hover'"
            @click="toggleMonth(idx)"
          >{{ mLabel }}</button>
        </div>
        <button
          class="px-3 py-1.5 text-sm bg-primary text-white rounded disabled:opacity-50"
          :disabled="loading || !selectedMonthIndices.length"
          @click="loadEntries"
        >
          <i v-if="loading" class="pi pi-spin pi-spinner mr-1 text-xs"></i>
          {{ t('report-cash-flow.refresh') }}
        </button>
      </div>

      <div v-if="loading" class="text-muted-color py-6 text-center">
        <i class="pi pi-spin pi-spinner text-2xl block mb-2"></i>
        {{ t('report-cash-flow.loading') }}
      </div>

      <div v-else-if="!sankey.nodes.length" class="text-muted-color py-6 text-center">
        <i class="pi pi-chart-bar text-3xl mb-2 block"></i>
        {{ t('report-cash-flow.no-data') }}
      </div>

      <div v-else class="overflow-x-auto">
        <svg
          :viewBox="`0 0 ${SVG_W} ${svgHeight}`"
          :style="{ width: '100%', minWidth: '900px', height: `${svgHeight}px` }"
          xmlns="http://www.w3.org/2000/svg"
        >
          <!-- ① Flows — drawn first, behind everything -->
          <path
            v-for="(link, i) in sankey.links" :key="`lk-${i}`"
            :d="link.path"
            :fill="link.color"
            fill-opacity="0.32"
            stroke="none"
          />

          <!-- ② Nodes + labels -->
          <g v-for="node in sankey.nodes" :key="node.id">

            <!-- Node bar -->
            <rect :x="node.x" :y="node.y" :width="NODE_W" :height="node.h"
                  :fill="node.color" rx="3" />

            <!-- ── Col 0: income sources — label + amount LEFT ── -->
            <text v-if="node.column === 0"
                  :x="node.x - GAP" :y="node.y + node.h / 2 - 8"
                  text-anchor="end" dominant-baseline="middle"
                  class="sk-label" :fill="textColor">{{ node.label }}</text>
            <text v-if="node.column === 0"
                  :x="node.x - GAP" :y="node.y + node.h / 2 + 10"
                  text-anchor="end" dominant-baseline="middle"
                  class="sk-value" :fill="textColor" opacity="0.7">
              {{ fmtShort(node.value) }} · {{ fmtPct(node.value, incomeTotal) }}
            </text>

            <!-- ── Col 1: income total — rotated inside + amount below ── -->
            <text v-if="node.column === 1"
                  :x="node.x + NODE_W / 2" :y="node.y + node.h / 2"
                  text-anchor="middle" dominant-baseline="middle"
                  class="sk-label-bold" fill="white"
                  :transform="`rotate(-90,${node.x + NODE_W / 2},${node.y + node.h / 2})`">
              {{ node.label }}
            </text>
            <text v-if="node.column === 1"
                  :x="node.x + NODE_W / 2" :y="node.y + node.h + 20"
                  text-anchor="middle" dominant-baseline="middle"
                  class="sk-amount" :fill="textColor">
              {{ fmtShort(node.value) }}
            </text>

            <!-- ── Col 2: groups — 3-line label LEFT ── -->
            <text v-if="node.column === 2"
                  :x="node.x - GAP" :y="node.y + node.h / 2 - 14"
                  text-anchor="end" dominant-baseline="middle"
                  class="sk-grp-label" :fill="node.color">{{ node.label }}</text>
            <text v-if="node.column === 2"
                  :x="node.x - GAP" :y="node.y + node.h / 2 + 5"
                  text-anchor="end" dominant-baseline="middle"
                  class="sk-amount" :fill="textColor">{{ fmtShort(node.value) }}</text>
            <text v-if="node.column === 2"
                  :x="node.x - GAP" :y="node.y + node.h / 2 + 22"
                  text-anchor="end" dominant-baseline="middle"
                  class="sk-pct" :fill="node.color">{{ fmtPct(node.value, incomeTotal) }}</text>

            <!-- ── Col 3: categories — label + amount RIGHT ── -->
            <text v-if="node.column === 3"
                  :x="node.x + NODE_W + GAP" :y="node.y + node.h / 2 - 8"
                  text-anchor="start" dominant-baseline="middle"
                  class="sk-label" :fill="textColor">{{ node.label }}</text>
            <text v-if="node.column === 3"
                  :x="node.x + NODE_W + GAP" :y="node.y + node.h / 2 + 10"
                  text-anchor="start" dominant-baseline="middle"
                  class="sk-value" :fill="textColor" opacity="0.72">
              {{ fmtShort(node.value) }} · {{ fmtPct(node.value, incomeTotal) }}
            </text>
          </g>
        </svg>

        <!-- Legend -->
        <div class="flex flex-wrap gap-4 mt-2 text-xs">
          <div v-for="item in legend" :key="item.label" class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm" :style="{ backgroundColor: item.color }"></span>
            <span>{{ item.label }} — {{ fmtBRL(item.value) }} ({{ fmtPct(item.value, incomeTotal) }})</span>
          </div>
        </div>

        <!-- 65/20/15 Rule panel -->
        <div
          v-if="ruleCards.length"
          class="mt-6 rounded-xl border p-4"
          :style="{ borderColor: 'var(--surface-border)' }"
        >
          <div class="flex items-center gap-2 mb-0.5">
            <span class="font-semibold text-sm">{{ t('report-cash-flow.rule.title') }}</span>
            <i class="pi pi-info-circle text-xs text-muted-color"
               v-tooltip.top="t('report-cash-flow.rule.tooltip')"></i>
          </div>
          <p class="text-xs text-muted-color mb-5">{{ t('report-cash-flow.rule.subtitle') }}</p>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div v-for="card in ruleCards" :key="card.key">
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-bold" :style="{ color: card.color }">{{ card.label }}</span>
                <span class="text-xs px-2 py-0.5 rounded-full font-medium" :class="card.statusClass">
                  {{ card.statusLabel }}
                </span>
              </div>
              <div class="relative h-4 rounded-full" :style="{ backgroundColor: 'var(--surface-hover)' }">
                <div class="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                     :style="{ width: `${Math.min(card.actualPct * 100, 100)}%`, backgroundColor: card.color, opacity: '0.7' }"></div>
                <div class="absolute inset-y-0 w-0.5"
                     :style="{ left: `${card.targetPct * 100}%`, backgroundColor: card.color }"></div>
              </div>
              <div class="flex justify-between items-center mt-1.5 text-xs">
                <span class="text-muted-color">{{ fmtBRL(card.amount) }}</span>
                <span class="font-semibold">
                  <span :style="{ color: card.color }">{{ (card.actualPct * 100).toFixed(1) }}%</span>
                  <span class="text-muted-color"> / {{ Math.round(card.targetPct * 100) }}%</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DatePicker from 'primevue/datepicker'
import SelectYourBudget from '@/views/budget/SelectYourBudget.vue'
import { BudgetService, type Budget, type Entry } from '@/services/BudgetService'
import { EntryHelper } from '@/utils/EntriesHelper'

const { t } = useI18n()

/* ── Layout constants ──────────────────────────────────── */
const SVG_W       = 1500   // total SVG width
const NODE_W      = 22     // node bar width
const NODE_GAP    = 22     // gap between items in col 0 and col 3
const FLOW_GAP    = 2      // gap between adjacent bands on same edge
const CHART_H     = 580    // usable height for col 1 & col 2 (income = 100%)
const MIN_GRP_H   = 80     // minimum node height in col 2 (groups) so 3-line label fits
const MIN_CAT_H   = 50     // minimum node height in col 3 (categories) so labels fit
const MIN_INC_H   = 40     // minimum node height in col 0
const GAP         = 16     // label-to-node gap

// Column X positions (left edge of each node bar)
const COL_X = [178, 450, 870, 1260] as const

const GROUP_COLORS: Record<string, string> = {
  income: '#22C55E',
  need:   '#EF4444',
  want:   '#F59E0B',
  saving: '#10B981',
  other:  '#9CA3AF',
}
const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const RULE_TARGETS = { need: 0.65, want: 0.15, saving: 0.20 } as const

/* ── State ──────────────────────────────────────────────── */
const selectedBudget       = ref<Budget | null>(null)
const selectedYear         = ref<Date>(new Date())
const selectedMonthIndices = ref<number[]>([new Date().getMonth()])
const selectedMonthEntries = ref<Entry[]>([])
const loading              = ref(false)

/* Resolved CSS values for SVG (CSS custom properties aren't supported in SVG fill attributes universally) */
const textColor = computed(() => {
  if (typeof window === 'undefined') return '#374151'
  return getComputedStyle(document.documentElement).getPropertyValue('--text-color').trim() || '#374151'
})

/* ── Sankey types ───────────────────────────────────────── */
interface SankeyNode {
  id: string; label: string; value: number
  column: number; x: number; y: number; h: number; color: string
}
interface SankeyLink { path: string; color: string }

const sankey    = ref<{ nodes: SankeyNode[]; links: SankeyLink[] }>({ nodes: [], links: [] })
const svgHeight = ref(640)

/* These are plain refs (not nested in reactive objects) so template unwraps them */
const incomeTotal = ref(0)
const groupTotals = ref({ need: 0, want: 0, saving: 0 })
const legend      = ref<{ label: string; color: string; value: number }[]>([])

/* ── 65/20/15 rule cards ────────────────────────────────── */
function statusOf(key: 'need' | 'want' | 'saving', actual: number) {
  const target = RULE_TARGETS[key]
  if (key === 'saving') {
    if (actual >= target)       return { statusLabel: t('report-cash-flow.rule.on-track'), statusClass: 'bg-green-100 text-green-700' }
    if (actual >= target * 0.7) return { statusLabel: t('report-cash-flow.rule.close'),    statusClass: 'bg-yellow-100 text-yellow-700' }
    return                             { statusLabel: t('report-cash-flow.rule.low'),       statusClass: 'bg-orange-100 text-orange-700' }
  }
  if (actual <= target)         return { statusLabel: t('report-cash-flow.rule.on-track'), statusClass: 'bg-green-100 text-green-700' }
  if (actual <= target * 1.12)  return { statusLabel: t('report-cash-flow.rule.close'),    statusClass: 'bg-yellow-100 text-yellow-700' }
  return                               { statusLabel: t('report-cash-flow.rule.over'),      statusClass: 'bg-red-100 text-red-700' }
}

const ruleCards = computed(() => {
  const inc = incomeTotal.value
  if (!inc) return []
  const { need, want, saving } = groupTotals.value
  return [
    { key: 'need',   label: t('report-cash-flow.rule.need'),   color: GROUP_COLORS.need,   amount: need,   actualPct: need / inc,   targetPct: RULE_TARGETS.need,   ...statusOf('need',   need / inc) },
    { key: 'saving', label: t('report-cash-flow.rule.saving'), color: GROUP_COLORS.saving, amount: saving, actualPct: saving / inc, targetPct: RULE_TARGETS.saving, ...statusOf('saving', saving / inc) },
    { key: 'want',   label: t('report-cash-flow.rule.want'),   color: GROUP_COLORS.want,   amount: want,   actualPct: want / inc,   targetPct: RULE_TARGETS.want,   ...statusOf('want',   want / inc) },
  ]
})

/* ── Budget selection ───────────────────────────────────── */
function budgetSelected(budget: Budget) {
  selectedBudget.value = budget
  autoLoadCurrentMonth()
}
function isMonthSelected(idx: number) { return selectedMonthIndices.value.includes(idx) }
function toggleMonth(idx: number) {
  const arr = selectedMonthIndices.value
  const pos = arr.indexOf(idx)
  if (pos === -1) arr.push(idx); else arr.splice(pos, 1)
}
async function autoLoadCurrentMonth() {
  const now = new Date()
  selectedYear.value = new Date(now.getFullYear(), 0, 1)
  selectedMonthIndices.value = [now.getMonth()]
  await loadEntries()
}

async function loadEntries() {
  if (!selectedBudget.value || !selectedMonthIndices.value.length) return
  loading.value = true
  selectedMonthEntries.value = []
  const year = selectedYear.value.getFullYear()
  try {
    const chunks = await Promise.all(
      selectedMonthIndices.value.map(mi =>
        BudgetService.getEntries(selectedBudget.value!.id, mi, year).catch(() => [] as Entry[])
      )
    )
    const all: Entry[] = chunks.flat()
    EntryHelper.applyParentChildAmountAdjustments(all)
    selectedMonthEntries.value = all
    buildSankey()
  } finally {
    loading.value = false
  }
}

/* ── Sankey builder ─────────────────────────────────────── */

/** Distribute `available` px among items, guaranteeing minH per item.
 *  Extra space is split proportionally to each item's value. */
function allocWithMin(values: number[], available: number, minH: number): number[] {
  const n = values.length
  if (n === 0) return []
  const total = values.reduce((s, v) => s + v, 0)
  const totalMin = n * minH
  if (total === 0 || totalMin >= available) return values.map(() => minH)
  const extra = available - totalMin
  return values.map(v => minH + (v / total) * extra)
}

function buildSankey() {
  const entries = selectedMonthEntries.value
  if (!entries.length) { sankey.value = { nodes: [], links: [] }; return }

  const incomeByCategory: Record<string, number> = {}
  const expenseByCategory: Record<string, { total: number; group: string }> = {}
  let totalNeed = 0, totalWant = 0, totalInc = 0

  for (const e of entries) {
    if (e.parentEntryId) continue
    const group = (e.categoryGroupName || e.category?.groupName || '').toLowerCase()
    if (group === 'saving') continue
    const cat = e.categoryName || e.category?.name || 'Unknown'
    const amt = Math.abs(Number(e.amount) || 0)
    if (amt === 0) continue

    if (group === 'income') {
      incomeByCategory[cat] = (incomeByCategory[cat] || 0) + amt
      totalInc += amt
    } else if (group === 'need' || group === 'want') {
      if (group === 'need') totalNeed += amt; else totalWant += amt
      if (!expenseByCategory[cat]) expenseByCategory[cat] = { total: 0, group }
      expenseByCategory[cat].total += amt
    }
  }

  incomeTotal.value = totalInc
  if (totalInc === 0) { sankey.value = { nodes: [], links: [] }; return }

  const impliedSaving = Math.max(0, totalInc - totalNeed - totalWant)
  groupTotals.value = { need: totalNeed, want: totalWant, saving: impliedSaving }

  /* toH: proportional to income, used for col 1 & col 2 */
  const toH = (v: number) => Math.max(4, (v / totalInc) * CHART_H)

  const finalNodes: SankeyNode[] = []
  const nodeById = new Map<string, SankeyNode>()
  const addNode = (n: SankeyNode) => { finalNodes.push(n); nodeById.set(n.id, n) }

  /* ── Col 0: income sources ── */
  const incSorted = Object.entries(incomeByCategory).sort((a, b) => b[1] - a[1])
  const incHs = allocWithMin(incSorted.map(([, v]) => v), CHART_H, MIN_INC_H)
  const col0TotalH = incHs.reduce((s, h) => s + h, 0) + Math.max(0, incSorted.length - 1) * NODE_GAP
  let y = Math.max(0, (CHART_H - col0TotalH) / 2)
  incSorted.forEach(([cat, val], i) => {
    addNode({ id: `inc-${cat}`, label: cat, value: val, column: 0, x: COL_X[0], y, h: incHs[i], color: GROUP_COLORS.income })
    y += incHs[i] + NODE_GAP
  })

  /* ── Col 1: income total (full CHART_H) ── */
  addNode({ id: 'total-income', label: t('report-cash-flow.total-income'), value: totalInc, column: 1, x: COL_X[1], y: 0, h: CHART_H, color: GROUP_COLORS.income })

  /* ── Col 2: groups — flush, minimum-height so 3-line labels always fit ── */
  const grpDefs = [
    ...(totalNeed     > 0 ? [{ id: 'grp-need',   value: totalNeed,     ck: 'need'   }] : []),
    ...(totalWant     > 0 ? [{ id: 'grp-want',   value: totalWant,     ck: 'want'   }] : []),
    ...(impliedSaving > 0 ? [{ id: 'grp-saving', value: impliedSaving, ck: 'saving' }] : []),
  ]
  const grpHs = allocWithMin(grpDefs.map(g => g.value), CHART_H, MIN_GRP_H)
  y = 0
  grpDefs.forEach((g, i) => {
    addNode({ id: g.id, label: groupLabel(g.ck), value: g.value, column: 2, x: COL_X[2], y, h: grpHs[i], color: GROUP_COLORS[g.ck] })
    y += grpHs[i]
  })

  /* ── Col 3: categories — minimum-sized, fanned out ── */
  const needCats = Object.entries(expenseByCategory).filter(([, v]) => v.group === 'need').sort((a, b) => b[1].total - a[1].total)
  const wantCats = Object.entries(expenseByCategory).filter(([, v]) => v.group === 'want').sort((a, b) => b[1].total - a[1].total)

  const grpNeedNode = nodeById.get('grp-need')
  const grpWantNode = nodeById.get('grp-want')

  if (grpNeedNode && needCats.length) {
    const needHs = allocWithMin(needCats.map(([, v]) => v.total), grpNeedNode.h, MIN_CAT_H)
    let cy = grpNeedNode.y
    needCats.forEach(([cat, info], i) => {
      addNode({ id: `cat-${cat}`, label: cat, value: info.total, column: 3, x: COL_X[3], y: cy, h: needHs[i], color: GROUP_COLORS.need })
      cy += needHs[i] + NODE_GAP
    })
  }
  if (grpWantNode && wantCats.length) {
    const lastCol3 = finalNodes.filter(n => n.column === 3).slice(-1)[0]
    let cy = Math.max(grpWantNode.y, lastCol3 ? lastCol3.y + lastCol3.h + NODE_GAP * 2 : grpWantNode.y)
    const wantHs = allocWithMin(wantCats.map(([, v]) => v.total), grpWantNode.h, MIN_CAT_H)
    wantCats.forEach(([cat, info], i) => {
      addNode({ id: `cat-${cat}`, label: cat, value: info.total, column: 3, x: COL_X[3], y: cy, h: wantHs[i], color: GROUP_COLORS.want })
      cy += wantHs[i] + NODE_GAP
    })
  }

  svgHeight.value = Math.max(...finalNodes.map(n => n.y + n.h)) + 80

  /* ── Links ──────────────────────────────────────────────── */
  const srcOff = new Map<string, number>()
  const tgtOff = new Map<string, number>()
  const links: SankeyLink[] = []

  function addLink(srcId: string, tgtId: string, value: number, ck: string) {
    const src = nodeById.get(srcId), tgt = nodeById.get(tgtId)
    if (!src || !tgt || value <= 0) return
    const sh = Math.max(2, src.h * (value / src.value) - FLOW_GAP)
    const th = Math.max(2, tgt.h * (value / tgt.value) - FLOW_GAP)
    const so = srcOff.get(srcId) || 0
    const to = tgtOff.get(tgtId) || 0
    srcOff.set(srcId, so + sh + FLOW_GAP)
    tgtOff.set(tgtId, to + th + FLOW_GAP)
    links.push({
      path: sankeyPath(src.x + NODE_W, src.y + so, sh, tgt.x, tgt.y + to, th),
      color: GROUP_COLORS[ck] || GROUP_COLORS.other,
    })
  }

  for (const n of finalNodes.filter(n => n.column === 0)) addLink(n.id, 'total-income', n.value, 'income')
  for (const g of grpDefs) addLink('total-income', g.id, g.value, g.ck)
  for (const [cat] of needCats) addLink('grp-need', `cat-${cat}`, expenseByCategory[cat].total, 'need')
  for (const [cat] of wantCats) addLink('grp-want', `cat-${cat}`, expenseByCategory[cat].total, 'want')

  legend.value = [
    ...(totalNeed     > 0 ? [{ label: groupLabel('need'),   color: GROUP_COLORS.need,   value: totalNeed }]     : []),
    ...(totalWant     > 0 ? [{ label: groupLabel('want'),   color: GROUP_COLORS.want,   value: totalWant }]     : []),
    ...(impliedSaving > 0 ? [{ label: groupLabel('saving'), color: GROUP_COLORS.saving, value: impliedSaving }] : []),
  ]
  sankey.value = { nodes: finalNodes, links }
}

/* ── Helpers ────────────────────────────────────────────── */
function sankeyPath(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number): string {
  const cx = (x1 - x0) * 0.55
  return [
    `M ${x0} ${y0}`,
    `C ${x0 + cx} ${y0}, ${x1 - cx} ${y1}, ${x1} ${y1}`,
    `L ${x1} ${y1 + h1}`,
    `C ${x1 - cx} ${y1 + h1}, ${x0 + cx} ${y0 + h0}, ${x0} ${y0 + h0}`,
    'Z',
  ].join(' ')
}

function groupLabel(g: string): string {
  const map: Record<string, string> = {
    need:   t('report-cash-flow.groups.need'),
    want:   t('report-cash-flow.groups.want'),
    saving: t('report-cash-flow.groups.saving'),
    income: t('report-cash-flow.groups.income'),
    other:  t('report-cash-flow.groups.other'),
  }
  return map[g.toLowerCase()] || g
}

function fmtBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}
function fmtShort(v: number) {
  if (v >= 1_000_000) return `R$${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000)     return `R$${(v / 1_000).toFixed(1)}k`
  return `R$${v.toFixed(0)}`
}
function fmtPct(value: number, total: number) {
  return total ? `${((value / total) * 100).toFixed(1)}%` : '–'
}

watch(() => selectedYear.value, () => {
  if (selectedBudget.value && selectedMonthIndices.value.length) loadEntries()
})
</script>

<style scoped>
.sk-label      { font-size: 13px; font-family: inherit; font-weight: 700; }
.sk-grp-label  { font-size: 15px; font-family: inherit; font-weight: 800; }
.sk-label-bold { font-size: 14px; font-family: inherit; font-weight: 700; }
.sk-amount     { font-size: 12px; font-family: inherit; font-weight: 600; }
.sk-value      { font-size: 11px; font-family: inherit; }
.sk-pct        { font-size: 12px; font-family: inherit; font-weight: 700; }
</style>
