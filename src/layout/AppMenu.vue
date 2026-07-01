<template>
    <ul class="layout-menu">
        <app-menu-item v-for="(item, i) in model" :key="i" :item="item" :index="i" :root="true" />
    </ul>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppMenuItem from './AppMenuItem.vue';
import { UsePortfolioSetupStatus } from '@/composables/UsePortfolioSetupStatus';

const { t } = useI18n();
const setupStatus = UsePortfolioSetupStatus();

const model = computed(() => [
    {
        items: [
            { label: t('menu.home'), icon: 'pi pi-fw pi-home', to: '/' },
            { label: t('menu.getting-started'), icon: 'pi pi-fw pi-book', to: '/getting-started' }
        ]
    },
    {
        label: t('menu.portfolio'),
        items: [
            {
                label: t('portfolio-options.management'),
                icon: 'pi pi-fw pi-briefcase',
                to: '/portfolio/management',
                badge: setupStatus.currentStep.value === 'portfolio',
                badgeTooltip: t('setup-tips.create-portfolio')
            }
        ]
    },
    {
        label: t('menu.investing'),
        items: [
            { label: t('investing-options.dashboard'), icon: 'pi pi-fw pi-home', to: '/investing/dashboard' },
            {
                label: t('investing-options.allocation'),
                icon: 'pi pi-fw pi-directions',
                to: '/investing/allocation',
                badge: setupStatus.currentStep.value === 'macro-allocation',
                badgeTooltip: t('setup-tips.set-macro-allocation')
            },
            {
                label: t('investing-options.asset-allocation'),
                icon: 'pi pi-fw pi-percentage',
                to: '/investing/asset-ratios',
                badge: setupStatus.currentStep.value === 'asset-allocation',
                badgeTooltip: t('setup-tips.set-asset-allocation')
            },
            {
                label: t('investing-options.sector-allocation'),
                icon: 'pi pi-fw pi-chart-pie',
                to: '/investing/sector-allocation'
            },
            { label: t('investing-options.rebalance'), icon: 'pi pi-fw pi-compass', to: '/investing/rebalance' },
            { label: t('investing-options.import'), icon: 'pi pi-fw pi-file-excel', to: '/investing/import' },
            { label: t('investing-options.notifications'), icon: 'pi pi-fw pi-megaphone', to: '/investing/notifications' }
        ]
    },
    {
        label: t('menu.home-budget'),
        items: [
            { label: t('home-budget-options.dashboard'), icon: 'pi pi-fw pi-id-card', to: '/budget/dashboard' },
            { label: t('home-budget-options.create'), icon: 'pi pi-fw pi-id-card', to: '/budget/create' },
            { label: t('home-budget-options.manage'), icon: 'pi pi-fw pi-id-card', to: '/budget/manage' },
            { label: t('home-budget-options.import'), icon: 'pi pi-fw pi-file-import', to: '/budget/import' }
        ]
    },
    {
        label: t('menu.achievements'),
        items: [
            { label: t('achievements-options.dashboard'), icon: 'pi pi-fw pi-trophy', to: '/achievements/dashboard' },
            { label: t('achievements-options.goals'), icon: 'pi pi-fw pi-flag', to: '/achievements/goals' }
        ]
    },
    {
        label: t('menu.reports'),
        items: [
            { label: t('reports-options.portfolio-growth'), icon: 'pi pi-fw pi-chart-bar', to: '/reports/portfolio-growth' },
            { label: t('reports-options.portfolio-consolidation'), icon: 'pi pi-fw pi-chart-pie', to: '/reports/portfolio-consolidation' },
            { label: t('reports-options.earnings'), icon: 'pi pi-fw pi-dollar', to: '/reports/earnings' },
            { label: t('reports-options.money-added'), icon: 'pi pi-fw pi-arrow-circle-down', to: '/reports/money-added' },
            { label: t('reports-options.earnings-vs-expenses'), icon: 'pi pi-fw pi-wallet', to: '/reports/earnings-vs-expenses' },
            { label: t('reports-options.etf-analysis'), icon: 'pi pi-fw pi-database', to: '/reports/etf-analysis' },
            { label: t('reports-options.rebalance-suggestion'), icon: 'pi pi-fw pi-sort-alt', to: '/reports/rebalance-suggestion' },
            { label: t('reports-options.cash-flow'), icon: 'pi pi-fw pi-arrow-right-arrow-left', to: '/reports/cash-flow' }
        ]
    }
]);
</script>

<style scoped>
.layout-menu {
    list-style: none;
    margin: 0;
    padding: 0;
}
</style>
