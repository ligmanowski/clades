<template>
  <div class="getting-started">
    <div class="surface-card p-6 shadow-2 border-round mb-4">
      <h1 class="text-3xl font-bold text-primary mb-2">{{ t('getting-started.title') }}</h1>
      <p class="text-xl text-color-secondary mb-4">{{ t('getting-started.subtitle') }}</p>
    </div>

    <!-- Quick Start Steps -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-bolt text-primary"></i>
        {{ t('getting-started.quick-start.title') }}
      </h2>
      <div class="grid">
        <div class="col-12 md:col-4">
          <div class="p-4 border-round surface-ground h-full">
            <div class="flex align-items-center gap-3 mb-3">
              <span class="flex align-items-center justify-content-center bg-primary border-circle w-3rem h-3rem text-white font-bold text-xl">1</span>
              <span class="font-semibold text-lg">{{ t('getting-started.quick-start.step1.title') }}</span>
            </div>
            <p class="text-color-secondary line-height-3 m-0">{{ t('getting-started.quick-start.step1.description') }}</p>
            <router-link to="/portfolio/management" class="p-button p-button-outlined p-button-sm mt-3 inline-flex">
              <i class="pi pi-briefcase mr-2"></i>{{ t('getting-started.quick-start.step1.button') }}
            </router-link>
          </div>
        </div>
        <div class="col-12 md:col-4">
          <div class="p-4 border-round surface-ground h-full">
            <div class="flex align-items-center gap-3 mb-3">
              <span class="flex align-items-center justify-content-center bg-primary border-circle w-3rem h-3rem text-white font-bold text-xl">2</span>
              <span class="font-semibold text-lg">{{ t('getting-started.quick-start.step2.title') }}</span>
            </div>
            <p class="text-color-secondary line-height-3 m-0">{{ t('getting-started.quick-start.step2.description') }}</p>
            <router-link to="/investing/allocation" class="p-button p-button-outlined p-button-sm mt-3 inline-flex">
              <i class="pi pi-directions mr-2"></i>{{ t('getting-started.quick-start.step2.button') }}
            </router-link>
          </div>
        </div>
        <div class="col-12 md:col-4">
          <div class="p-4 border-round surface-ground h-full">
            <div class="flex align-items-center gap-3 mb-3">
              <span class="flex align-items-center justify-content-center bg-primary border-circle w-3rem h-3rem text-white font-bold text-xl">3</span>
              <span class="font-semibold text-lg">{{ t('getting-started.quick-start.step3.title') }}</span>
            </div>
            <p class="text-color-secondary line-height-3 m-0">{{ t('getting-started.quick-start.step3.description') }}</p>
            <router-link to="/investing/import" class="p-button p-button-outlined p-button-sm mt-3 inline-flex">
              <i class="pi pi-file-excel mr-2"></i>{{ t('getting-started.quick-start.step3.button') }}
            </router-link>
          </div>
        </div>
      </div>
    </div>

    <!-- Import from B3 Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-file-excel text-green-500"></i>
        {{ t('getting-started.import-b3.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.import-b3.description') }}</p>

      <div class="grid">
        <div class="col-12 lg:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.import-b3.how-to-export') }}</h3>
          <ol class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.import-b3.step1') }}</li>
            <li class="mb-2">{{ t('getting-started.import-b3.step2') }}</li>
            <li class="mb-2">{{ t('getting-started.import-b3.step3') }}</li>
            <li class="mb-2">{{ t('getting-started.import-b3.step4') }}</li>
            <li class="mb-2">{{ t('getting-started.import-b3.step5') }}</li>
          </ol>
        </div>
        <div class="col-12 lg:col-6">
          <div class="surface-ground border-round p-4">
            <h4 class="font-semibold mb-2 flex align-items-center gap-2">
              <i class="pi pi-info-circle text-blue-500"></i>
              {{ t('getting-started.import-b3.tip-title') }}
            </h4>
            <p class="text-color-secondary m-0 line-height-3">{{ t('getting-started.import-b3.tip-content') }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Asset Types Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-chart-pie text-primary"></i>
        {{ t('getting-started.asset-types.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.asset-types.description') }}</p>

      <div class="grid">
        <div class="col-12 md:col-6 lg:col-4">
          <div class="p-3 border-round border-1 border-200 h-full">
            <div class="flex align-items-center gap-2 mb-2">
              <i class="pi pi-building text-xl text-blue-500"></i>
              <span class="font-semibold">{{ t('getting-started.asset-types.brazilian-stocks.title') }}</span>
            </div>
            <p class="text-color-secondary text-sm m-0">{{ t('getting-started.asset-types.brazilian-stocks.description') }}</p>
          </div>
        </div>
        <div class="col-12 md:col-6 lg:col-4">
          <div class="p-3 border-round border-1 border-200 h-full">
            <div class="flex align-items-center gap-2 mb-2">
              <i class="pi pi-home text-xl text-green-500"></i>
              <span class="font-semibold">{{ t('getting-started.asset-types.fiis.title') }}</span>
            </div>
            <p class="text-color-secondary text-sm m-0">{{ t('getting-started.asset-types.fiis.description') }}</p>
          </div>
        </div>
        <div class="col-12 md:col-6 lg:col-4">
          <div class="p-3 border-round border-1 border-200 h-full">
            <div class="flex align-items-center gap-2 mb-2">
              <i class="pi pi-wallet text-xl text-yellow-500"></i>
              <span class="font-semibold">{{ t('getting-started.asset-types.fixed-income.title') }}</span>
            </div>
            <p class="text-color-secondary text-sm m-0">{{ t('getting-started.asset-types.fixed-income.description') }}</p>
          </div>
        </div>
        <div class="col-12 md:col-6 lg:col-4">
          <div class="p-3 border-round border-1 border-200 h-full">
            <div class="flex align-items-center gap-2 mb-2">
              <i class="pi pi-globe text-xl text-purple-500"></i>
              <span class="font-semibold">{{ t('getting-started.asset-types.american-stocks.title') }}</span>
            </div>
            <p class="text-color-secondary text-sm m-0">{{ t('getting-started.asset-types.american-stocks.description') }}</p>
          </div>
        </div>
        <div class="col-12 md:col-6 lg:col-4">
          <div class="p-3 border-round border-1 border-200 h-full">
            <div class="flex align-items-center gap-2 mb-2">
              <i class="pi pi-building text-xl text-orange-500"></i>
              <span class="font-semibold">{{ t('getting-started.asset-types.reits.title') }}</span>
            </div>
            <p class="text-color-secondary text-sm m-0">{{ t('getting-started.asset-types.reits.description') }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Allocation & Rebalancing Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-sliders-h text-primary"></i>
        {{ t('getting-started.allocation.title') }}
      </h2>

      <Accordion :multiple="true" :activeIndex="[0]">
        <AccordionTab :header="t('getting-started.allocation.macro.title')">
          <p class="line-height-3 mb-3">{{ t('getting-started.allocation.macro.description') }}</p>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.allocation.macro.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.macro.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.macro.item3') }}</li>
          </ul>
          <router-link to="/investing/allocation" class="p-button p-button-sm mt-2 inline-flex">
            {{ t('getting-started.allocation.macro.button') }}
          </router-link>
        </AccordionTab>

        <AccordionTab :header="t('getting-started.allocation.asset.title')">
          <p class="line-height-3 mb-3">{{ t('getting-started.allocation.asset.description') }}</p>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.allocation.asset.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.asset.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.asset.item3') }}</li>
          </ul>
          <router-link to="/investing/asset-ratios" class="p-button p-button-sm mt-2 inline-flex">
            {{ t('getting-started.allocation.asset.button') }}
          </router-link>
        </AccordionTab>

        <AccordionTab :header="t('getting-started.allocation.sector.title')">
          <p class="line-height-3 mb-3">{{ t('getting-started.allocation.sector.description') }}</p>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.allocation.sector.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.sector.item2') }}</li>
          </ul>
          <router-link to="/investing/sector-allocation" class="p-button p-button-sm mt-2 inline-flex">
            {{ t('getting-started.allocation.sector.button') }}
          </router-link>
        </AccordionTab>

        <AccordionTab :header="t('getting-started.allocation.rebalance.title')">
          <p class="line-height-3 mb-3">{{ t('getting-started.allocation.rebalance.description') }}</p>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.allocation.rebalance.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.rebalance.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.allocation.rebalance.item3') }}</li>
          </ul>
          <router-link to="/investing/rebalance" class="p-button p-button-sm mt-2 inline-flex">
            {{ t('getting-started.allocation.rebalance.button') }}
          </router-link>
        </AccordionTab>
      </Accordion>
    </div>

    <!-- Dashboard Features Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-chart-bar text-primary"></i>
        {{ t('getting-started.dashboard.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.dashboard.description') }}</p>

      <div class="grid">
        <div class="col-12 md:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.dashboard.kpis.title') }}</h3>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.dashboard.kpis.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.kpis.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.kpis.item3') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.kpis.item4') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.kpis.item5') }}</li>
          </ul>
        </div>
        <div class="col-12 md:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.dashboard.tables.title') }}</h3>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.dashboard.tables.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.tables.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.tables.item3') }}</li>
            <li class="mb-2">{{ t('getting-started.dashboard.tables.item4') }}</li>
          </ul>
        </div>
      </div>
      <router-link to="/investing/dashboard" class="p-button mt-3 inline-flex">
        <i class="pi pi-arrow-right mr-2"></i>{{ t('getting-started.dashboard.button') }}
      </router-link>
    </div>

    <!-- Fixed Income Details Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-wallet text-yellow-500"></i>
        {{ t('getting-started.fixed-income.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.fixed-income.description') }}</p>

      <div class="grid">
        <div class="col-12 md:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.fixed-income.supported.title') }}</h3>
          <ul class="pl-4 line-height-3">
            <li class="mb-2"><strong>Tesouro Selic:</strong> {{ t('getting-started.fixed-income.supported.selic') }}</li>
            <li class="mb-2"><strong>Tesouro IPCA+:</strong> {{ t('getting-started.fixed-income.supported.ipca') }}</li>
            <li class="mb-2"><strong>Tesouro Prefixado:</strong> {{ t('getting-started.fixed-income.supported.prefixado') }}</li>
            <li class="mb-2"><strong>CDB/LCI/LCA:</strong> {{ t('getting-started.fixed-income.supported.cdb') }}</li>
          </ul>
        </div>
        <div class="col-12 md:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.fixed-income.features.title') }}</h3>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.fixed-income.features.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.fixed-income.features.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.fixed-income.features.item3') }}</li>
            <li class="mb-2">{{ t('getting-started.fixed-income.features.item4') }}</li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Home Budget Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-wallet text-orange-500"></i>
        {{ t('getting-started.budget.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.budget.description') }}</p>

      <div class="grid">
        <div class="col-12">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.budget.features.title') }}</h3>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.budget.features.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.budget.features.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.budget.features.item3') }}</li>
            <li class="mb-2">{{ t('getting-started.budget.features.item4') }}</li>
            <li class="mb-2">{{ t('getting-started.budget.features.item5') }}</li>
          </ul>
        </div>
      </div>
      <router-link to="/budget/dashboard" class="p-button mt-3 inline-flex">
        <i class="pi pi-arrow-right mr-2"></i>{{ t('getting-started.budget.button') }}
      </router-link>
    </div>

    <!-- Goals & Achievements Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-trophy text-yellow-500"></i>
        {{ t('getting-started.goals.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.goals.description') }}</p>

      <div class="grid">
        <div class="col-12 md:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.goals.types.title') }}</h3>
          <ul class="pl-4 line-height-3">
            <li class="mb-2">{{ t('getting-started.goals.types.item1') }}</li>
            <li class="mb-2">{{ t('getting-started.goals.types.item2') }}</li>
            <li class="mb-2">{{ t('getting-started.goals.types.item3') }}</li>
          </ul>
          <router-link to="/achievements/goals" class="p-button p-button-outlined p-button-sm mt-2 inline-flex">
            {{ t('getting-started.goals.button') }}
          </router-link>
        </div>
        <div class="col-12 md:col-6">
          <h3 class="text-lg font-semibold mb-3">{{ t('getting-started.goals.achievements.title') }}</h3>
          <p class="text-color-secondary line-height-3 mb-3">{{ t('getting-started.goals.achievements.description') }}</p>
          <router-link to="/achievements/dashboard" class="p-button p-button-outlined p-button-sm inline-flex">
            {{ t('getting-started.goals.achievements.button') }}
          </router-link>
        </div>
      </div>
    </div>

    <!-- Reports Section -->
    <div class="surface-card p-5 shadow-2 border-round mb-4">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-file-pdf text-red-500"></i>
        {{ t('getting-started.reports.title') }}
      </h2>
      <p class="text-color-secondary mb-4">{{ t('getting-started.reports.description') }}</p>

      <div class="grid">
        <div class="col-12 md:col-6">
          <div class="p-3 border-round border-1 border-200 h-full">
            <h4 class="font-semibold mb-2">{{ t('getting-started.reports.growth.title') }}</h4>
            <p class="text-color-secondary text-sm mb-3">{{ t('getting-started.reports.growth.description') }}</p>
            <router-link to="/reports/portfolio-growth" class="p-button p-button-text p-button-sm">
              {{ t('getting-started.reports.growth.button') }}
            </router-link>
          </div>
        </div>
        <div class="col-12 md:col-6">
          <div class="p-3 border-round border-1 border-200 h-full">
            <h4 class="font-semibold mb-2">{{ t('getting-started.reports.consolidation.title') }}</h4>
            <p class="text-color-secondary text-sm mb-3">{{ t('getting-started.reports.consolidation.description') }}</p>
            <router-link to="/reports/portfolio-consolidation" class="p-button p-button-text p-button-sm">
              {{ t('getting-started.reports.consolidation.button') }}
            </router-link>
          </div>
        </div>
        <div class="col-12 md:col-6">
          <div class="p-3 border-round border-1 border-200 h-full">
            <h4 class="font-semibold mb-2">{{ t('getting-started.reports.earnings.title') }}</h4>
            <p class="text-color-secondary text-sm mb-3">{{ t('getting-started.reports.earnings.description') }}</p>
            <router-link to="/reports/earnings" class="p-button p-button-text p-button-sm">
              {{ t('getting-started.reports.earnings.button') }}
            </router-link>
          </div>
        </div>
        <div class="col-12 md:col-6">
          <div class="p-3 border-round border-1 border-200 h-full">
            <h4 class="font-semibold mb-2">{{ t('getting-started.reports.etf-analysis.title') }}</h4>
            <p class="text-color-secondary text-sm mb-3">{{ t('getting-started.reports.etf-analysis.description') }}</p>
            <router-link to="/reports/etf-analysis" class="p-button p-button-text p-button-sm">
              {{ t('getting-started.reports.etf-analysis.button') }}
            </router-link>
          </div>
        </div>
        <div class="col-12 md:col-6">
          <div class="p-3 border-round border-1 border-200 h-full">
            <h4 class="font-semibold mb-2">{{ t('getting-started.reports.earnings-vs-expenses.title') }}</h4>
            <p class="text-color-secondary text-sm mb-3">{{ t('getting-started.reports.earnings-vs-expenses.description') }}</p>
            <router-link to="/reports/earnings-vs-expenses" class="p-button p-button-text p-button-sm">
              {{ t('getting-started.reports.earnings-vs-expenses.button') }}
            </router-link>
          </div>
        </div>
      </div>
    </div>

    <!-- Need Help Section -->
    <div class="surface-card p-5 shadow-2 border-round">
      <h2 class="text-2xl font-semibold mb-4 flex align-items-center gap-2">
        <i class="pi pi-question-circle text-primary"></i>
        {{ t('getting-started.help.title') }}
      </h2>
      <p class="text-color-secondary line-height-3">{{ t('getting-started.help.description') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Accordion from 'primevue/accordion'
import AccordionTab from 'primevue/accordiontab'

const { t } = useI18n()
</script>

<style scoped>
.getting-started {
  max-width: 1200px;
  margin: 0 auto;
}
</style>
