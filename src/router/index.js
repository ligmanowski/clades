import AppLayout from '@/layout/AppLayout.vue';
import { createRouter, createWebHistory } from 'vue-router';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: AppLayout,
      children: [
        {
          path: '/',
          name: 'home',
          component: () => import('@/views/Home.vue')
        },
        {
          path: '/getting-started',
          name: 'getting-started',
          component: () => import('@/views/GettingStarted.vue')
        },
        {
          path: '/portfolio/management',
          name: 'portfolio home',
          component: () => import('@/views/portfolio/Management.vue')
        },
        {
          path: '/investing/dashboard',
          name: 'investing home',
          component: () => import('@/views/investing/Dashboard.vue')
        },
        {
          path: '/investing/import',
          name: 'portfolio import screen',
          component: () => import('@/views/investing/Import.vue')
        },
        {
          path: '/investing/rebalance',
          name: 'investing rebalance',
          component: () => import('@/views/investing/Rebalance.vue')
        },
        {
          path: '/investing/allocation',
          name: 'portfolio macro allocation',
          component: () => import('@/views/investing/Allocation.vue')
        },
        {
          path: '/investing/asset-ratios',
          name: 'asset target ratios',
          component: () => import('@/views/investing/AssetTargetRatios.vue')
        },
        {
          path: '/investing/sector-allocation',
          name: 'sector allocation',
          component: () => import('@/views/investing/SectorAllocation.vue')
        },
        {
          path: '/investing/notifications',
          name: 'portfolio notifications',
          component: () => import('@/views/investing/Notifications.vue')
        },
        {
          path: '/budget/dashboard',
          name: 'budget home',
          component: () => import('@/views/budget/Dashboard.vue')
        },
        {
          path: '/budget/create',
          name: 'create budget',
          component: () => import('@/views/budget/Create.vue')
        },
        {
          path: '/budget/manage',
          name: 'manage budget',
          component: () => import('@/views/budget/Manage.vue')
        },
        {
          path: '/budget/import',
          name: 'budget import',
          component: () => import('@/views/budget/BudgetImport.vue')
        },
        {
          path: '/reports/portfolio-growth',
          name: 'portfolio growth report',
          component: () => import('@/views/reports/PortfolioGrowth.vue')
        },
        {
          path: '/reports/portfolio-consolidation',
          name: 'portfolio consolidation report',
          component: () => import('@/views/reports/PortfolioConsolidation.vue')
        },
        {
          path: '/reports/earnings',
          name: 'earnings report',
          component: () => import('@/views/reports/EarningsReport.vue')
        },
        {
          path: '/reports/money-added',
          name: 'money added report',
          component: () => import('@/views/reports/MoneyAddedReport.vue')
        },
        {
          path: '/achievements/dashboard',
          name: 'achievements dashboard',
          component: () => import('@/views/achievements/Dashboard.vue')
        },
        {
          path: '/achievements/goals',
          name: 'achievements goals',
          component: () => import('@/views/achievements/Goals.vue')
        },
        {
          path: '/reports/etf-analysis',
          name: 'etf analysis',
          component: () => import('@/views/reports/EtfAnalysis.vue')
        },
        {
          path: '/reports/earnings-vs-expenses',
          name: 'earnings vs expenses report',
          component: () => import('@/views/reports/EarningsVsExpenses.vue')
        },
        {
          path: '/reports/rebalance-suggestion',
          name: 'rebalance suggestion report',
          component: () => import('@/views/reports/RebalanceSuggestionReport.vue')
        },
        {
          path: '/reports/cash-flow',
          name: 'cash flow sankey report',
          component: () => import('@/views/reports/CashFlowSankey.vue')
        }
      ]
    },

    // 404 page
    {
      path: '/404',
      name: 'not-found',
      component: () => import('@/views/NotFound.vue')
    },

    // Catch-all: redirect any unmatched route to /404
    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'not-found' }
    }
  ]
});

export default router;
