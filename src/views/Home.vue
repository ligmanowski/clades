<script setup>
import { inject, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { UserServiceKey } from '@/services/UserService';
import Card from 'primevue/card';
import Button from 'primevue/button';

const { t } = useI18n();
const user = inject(UserServiceKey);

const userName = computed(() => user?.firstName || user?.fullName || t('home.guest'));
</script>

<template>
  <div class="p-4 space-y-6">
    <!-- Welcome Section -->
    <div class="text-center py-6">
      <h1 class="text-3xl font-bold mb-2">
        {{ t('home.greeting', { name: userName }) }}
      </h1>
      <p class="text-xl text-color-secondary">
        {{ t('home.tagline') }}
      </p>
    </div>

    <!-- App Description -->
    <div class="text-center max-w-3xl mx-auto mb-6">
      <p class="text-lg">
        {{ t('home.description') }}
      </p>
    </div>

    <!-- Feature Cards -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <!-- Portfolio Feature -->
      <Card class="h-full">
        <template #header>
          <div class="flex justify-center pt-6">
            <i class="pi pi-briefcase text-6xl text-primary"></i>
          </div>
        </template>
        <template #title>
          <div class="text-center">{{ t('home.features.portfolio.title') }}</div>
        </template>
        <template #content>
          <div class="space-y-2">
            <p>{{ t('home.features.portfolio.description') }}</p>
            <ul class="list-disc list-inside text-color-secondary space-y-1">
              <li>{{ t('home.features.portfolio.item1') }}</li>
              <li>{{ t('home.features.portfolio.item2') }}</li>
              <li>{{ t('home.features.portfolio.item3') }}</li>
            </ul>
          </div>
        </template>
        <template #footer>
          <div class="text-center">
            <router-link to="/portfolio/management">
              <Button icon="pi pi-arrow-right" :label="t('home.features.portfolio.title')" text size="small" />
            </router-link>
          </div>
        </template>
      </Card>

      <!-- Investing Feature -->
      <Card class="h-full">
        <template #header>
          <div class="flex justify-center pt-6">
            <i class="pi pi-chart-line text-6xl text-green-500"></i>
          </div>
        </template>
        <template #title>
          <div class="text-center">{{ t('home.features.investing.title') }}</div>
        </template>
        <template #content>
          <div class="space-y-2">
            <p>{{ t('home.features.investing.description') }}</p>
            <ul class="list-disc list-inside text-color-secondary space-y-1">
              <li>{{ t('home.features.investing.item1') }}</li>
              <li>{{ t('home.features.investing.item2') }}</li>
              <li>{{ t('home.features.investing.item3') }}</li>
              <li>{{ t('home.features.investing.item4') }}</li>
            </ul>
          </div>
        </template>
        <template #footer>
          <div class="text-center">
            <router-link to="/investing/dashboard">
              <Button icon="pi pi-arrow-right" :label="t('home.features.investing.title')" text size="small" />
            </router-link>
          </div>
        </template>
      </Card>

      <!-- Home Budget Feature -->
      <Card class="h-full">
        <template #header>
          <div class="flex justify-center pt-6">
            <i class="pi pi-wallet text-6xl text-orange-500"></i>
          </div>
        </template>
        <template #title>
          <div class="text-center">{{ t('home.features.budget.title') }}</div>
        </template>
        <template #content>
          <div class="space-y-2">
            <p>{{ t('home.features.budget.description') }}</p>
            <ul class="list-disc list-inside text-color-secondary space-y-1">
              <li>{{ t('home.features.budget.item1') }}</li>
              <li>{{ t('home.features.budget.item2') }}</li>
              <li>{{ t('home.features.budget.item3') }}</li>
            </ul>
          </div>
        </template>
        <template #footer>
          <div class="text-center">
            <router-link to="/budget/dashboard">
              <Button icon="pi pi-arrow-right" :label="t('home.features.budget.title')" text size="small" />
            </router-link>
          </div>
        </template>
      </Card>
    </div>

    <!-- Second Row: Reports & Achievements -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <!-- Reports & Analytics -->
      <Card class="h-full">
        <template #header>
          <div class="flex justify-center pt-6">
            <i class="pi pi-chart-bar text-6xl text-red-500"></i>
          </div>
        </template>
        <template #title>
          <div class="text-center">{{ t('home.features.reports.title') }}</div>
        </template>
        <template #content>
          <div class="space-y-2">
            <p>{{ t('home.features.reports.description') }}</p>
            <ul class="list-disc list-inside text-color-secondary space-y-1">
              <li>{{ t('home.features.reports.item1') }}</li>
              <li>{{ t('home.features.reports.item2') }}</li>
              <li>{{ t('home.features.reports.item3') }}</li>
              <li>{{ t('home.features.reports.item4') }}</li>
            </ul>
          </div>
        </template>
        <template #footer>
          <div class="text-center">
            <router-link to="/reports/portfolio-growth">
              <Button icon="pi pi-arrow-right" :label="t('home.features.reports.title')" text size="small" />
            </router-link>
          </div>
        </template>
      </Card>

      <!-- Achievements & Goals -->
      <Card class="h-full">
        <template #header>
          <div class="flex justify-center pt-6">
            <i class="pi pi-trophy text-6xl text-yellow-500"></i>
          </div>
        </template>
        <template #title>
          <div class="text-center">{{ t('home.features.achievements.title') }}</div>
        </template>
        <template #content>
          <div class="space-y-2">
            <p>{{ t('home.features.achievements.description') }}</p>
            <ul class="list-disc list-inside text-color-secondary space-y-1">
              <li>{{ t('home.features.achievements.item1') }}</li>
              <li>{{ t('home.features.achievements.item2') }}</li>
              <li>{{ t('home.features.achievements.item3') }}</li>
            </ul>
          </div>
        </template>
        <template #footer>
          <div class="text-center">
            <router-link to="/achievements/dashboard">
              <Button icon="pi pi-arrow-right" :label="t('home.features.achievements.title')" text size="small" />
            </router-link>
          </div>
        </template>
      </Card>
    </div>

    <!-- Getting Started Section -->
    <div class="text-center py-6 max-w-2xl mx-auto">
      <h2 class="text-2xl font-semibold mb-3">{{ t('home.getting-started.title') }}</h2>
      <div class="flex flex-col md:flex-row justify-center gap-4 items-center">
        <div class="flex items-center gap-2">
          <span class="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-contrast font-bold">1</span>
          <span>{{ t('home.getting-started.step1') }}</span>
        </div>
        <i class="pi pi-arrow-right hidden md:block text-color-secondary"></i>
        <div class="flex items-center gap-2">
          <span class="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-contrast font-bold">2</span>
          <span>{{ t('home.getting-started.step2') }}</span>
        </div>
        <i class="pi pi-arrow-right hidden md:block text-color-secondary"></i>
        <div class="flex items-center gap-2">
          <span class="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-contrast font-bold">3</span>
          <span>{{ t('home.getting-started.step3') }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
