// src/services/AchievementService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('homebudget')
const ROOT = urls.serviceRoot // .../api/v1/homebudget

/* ------------------------- Types ------------------------- */

export type AchievementType = 'PerformanceBadge' | 'MilestoneBadge' | 'ConsistencyBadge' | 'DividendBadge'

export interface Achievement {
  id: string
  portfolioId: string
  type: AchievementType
  code: string
  name: string
  description: string
  icon: string
  unlockedAt: string // ISO date
  metadata?: string | null // JSON string with additional data
}

export interface AchievementMetadata {
  ticker?: string
  variationPercent?: number
  portfolioValue?: number
  totalDividendsBRL?: number
  streakMonths?: number
  thresholdBRL?: number
  thresholdMonths?: number
}

export interface ListAchievementsResponse {
  achievements: Achievement[]
  newlyUnlocked: Achievement[]
}

/* ------------------------- Service ------------------------- */

export const AchievementService = {
  /**
   * Lists achievements for a portfolio.
   * @param portfolioId - Optional portfolio ID. If not provided, lists all user achievements.
   * @param refreshFromPortfolio - If true, refreshes achievements by checking current portfolio data.
   */
  async listAchievements(
    portfolioId?: string,
    refreshFromPortfolio = true
  ): Promise<ListAchievementsResponse> {
    const params = new URLSearchParams()
    if (portfolioId) params.set('PortfolioId', portfolioId)
    if (refreshFromPortfolio) params.set('RefreshFromPortfolio', 'true')

    const url = `${ROOT}/achievement/get?${params.toString()}`
    const response = await AxiosInstance.get<ListAchievementsResponse>(url)
    return response.data
  },

  /**
   * Parses the metadata JSON string from an achievement.
   */
  parseMetadata(metadata: string | null | undefined): AchievementMetadata | null {
    if (!metadata) return null
    try {
      return JSON.parse(metadata) as AchievementMetadata
    } catch {
      return null
    }
  },

  /**
   * Gets a human-readable label for an achievement type.
   */
  getTypeLabel(type: AchievementType): string {
    switch (type) {
      case 'PerformanceBadge':
        return 'Performance'
      case 'MilestoneBadge':
        return 'Milestone'
      case 'ConsistencyBadge':
        return 'Consistency'
      case 'DividendBadge':
        return 'Dividend'
      default:
        return type
    }
  },

  /**
   * Gets the CSS class for badge styling based on type.
   */
  getTypeBadgeClass(type: AchievementType): string {
    switch (type) {
      case 'PerformanceBadge':
        return 'bg-purple-100 text-purple-800'
      case 'MilestoneBadge':
        return 'bg-green-100 text-green-800'
      case 'ConsistencyBadge':
        return 'bg-blue-100 text-blue-800'
      case 'DividendBadge':
        return 'bg-yellow-100 text-yellow-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }
}

export default AchievementService
