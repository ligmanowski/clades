// src/services/GoalService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('portfolio')
const ROOT = urls.serviceRoot // .../api/v1/portfolio

/* ------------------------- Types ------------------------- */

export type GoalType =
  | 'AverageDividendsPerMonth'
  | 'TotalCurrentValue'
  | 'TotalInvestedMoney'
  | 'Last12MonthsDividends'
  | 'TotalDividends'
  | 'AvgYield'
  | 'AvgYieldOnCost'

export interface Goal {
  id: string
  portfolioId: string
  goalType: GoalType
  goalTypeName: string
  targetValue: number
  name?: string | null
  notes?: string | null
  targetDate?: string | null
  isCompleted: boolean
  completedAt?: string | null
  createdAt: string
  currentProgress: number
  progressPercent: number
}

export interface CreateGoalRequest {
  portfolioId: string
  goalType: GoalType
  targetValue: number
  name?: string | null
  notes?: string | null
  targetDate?: string | null
}

export interface UpdateGoalRequest {
  id: string
  targetValue?: number
  name?: string | null
  notes?: string | null
  targetDate?: string | null
  isCompleted?: boolean
}

export interface GoalResponse {
  success: boolean
  message: string
  goalId?: string
}

export interface ListGoalsResponse {
  goals: Goal[]
}

/* ------------------------- Utils ------------------------- */

// Normalize backend response (handles PascalCase/camelCase)
const pick = <T = any>(obj: any, camel: string, pascal: string, fallback?: T): T =>
  obj && (obj[camel] !== undefined ? obj[camel] : obj[pascal] !== undefined ? obj[pascal] : fallback) as T

const normalizeGoal = (x: any): Goal => ({
  id: String(pick(x, 'id', 'Id', '')),
  portfolioId: String(pick(x, 'portfolioId', 'PortfolioId', '')),
  goalType: pick(x, 'goalTypeName', 'GoalTypeName', 'TotalCurrentValue') as GoalType,
  goalTypeName: String(pick(x, 'goalTypeName', 'GoalTypeName', '')),
  targetValue: Number(pick(x, 'targetValue', 'TargetValue', 0)),
  name: pick(x, 'name', 'Name', null),
  notes: pick(x, 'notes', 'Notes', null),
  targetDate: pick(x, 'targetDate', 'TargetDate', null),
  isCompleted: Boolean(pick(x, 'isCompleted', 'IsCompleted', false)),
  completedAt: pick(x, 'completedAt', 'CompletedAt', null),
  createdAt: String(pick(x, 'createdAt', 'CreatedAt', '')),
  currentProgress: Number(pick(x, 'currentProgress', 'CurrentProgress', 0)),
  progressPercent: Number(pick(x, 'progressPercent', 'ProgressPercent', 0))
})

/* ------------------------- Service ------------------------- */

export const GoalService = {
  /**
   * List all goals for a portfolio with current progress
   */
  async listGoals(portfolioId: string): Promise<Goal[]> {
    const response = await AxiosInstance.get<ListGoalsResponse>(`${ROOT}/goal/${portfolioId}`)
    const goals = response.data?.goals ?? response.data ?? []
    return Array.isArray(goals) ? goals.map(normalizeGoal) : []
  },

  /**
   * Create a new goal
   */
  async createGoal(request: CreateGoalRequest): Promise<GoalResponse> {
    const response = await AxiosInstance.post<GoalResponse>(`${ROOT}/goal`, request)
    return response.data
  },

  /**
   * Update an existing goal
   */
  async updateGoal(request: UpdateGoalRequest): Promise<GoalResponse> {
    const response = await AxiosInstance.put<GoalResponse>(`${ROOT}/goal`, request)
    return response.data
  },

  /**
   * Delete a goal
   */
  async deleteGoal(id: string): Promise<GoalResponse> {
    const response = await AxiosInstance.delete<GoalResponse>(`${ROOT}/goal/${id}`)
    return response.data
  },

  /**
   * Get human-readable label for goal type
   */
  getGoalTypeLabel(goalType: GoalType): string {
    switch (goalType) {
      case 'AverageDividendsPerMonth':
        return 'Average Dividends/Month'
      case 'TotalCurrentValue':
        return 'Total Portfolio Value'
      case 'TotalInvestedMoney':
        return 'Total Invested'
      case 'Last12MonthsDividends':
        return 'Last 12 Months Dividends'
      case 'TotalDividends':
        return 'Total Dividends'
      case 'AvgYield':
        return 'Average Yield'
      case 'AvgYieldOnCost':
        return 'Yield on Cost'
      default:
        return goalType
    }
  },

  /**
   * Get icon class for goal type (PrimeIcons)
   */
  getGoalTypeIcon(goalType: GoalType): string {
    switch (goalType) {
      case 'AverageDividendsPerMonth':
        return 'pi-calendar'
      case 'TotalCurrentValue':
        return 'pi-chart-line'
      case 'TotalInvestedMoney':
        return 'pi-wallet'
      case 'Last12MonthsDividends':
        return 'pi-chart-bar'
      case 'TotalDividends':
        return 'pi-dollar'
      case 'AvgYield':
        return 'pi-percentage'
      case 'AvgYieldOnCost':
        return 'pi-percentage'
      default:
        return 'pi-flag'
    }
  },

  /**
   * Get color class for goal type
   */
  getGoalTypeColor(goalType: GoalType): string {
    switch (goalType) {
      case 'AverageDividendsPerMonth':
        return 'text-green-500'
      case 'TotalCurrentValue':
        return 'text-sky-500'
      case 'TotalInvestedMoney':
        return 'text-blue-500'
      case 'Last12MonthsDividends':
        return 'text-emerald-500'
      case 'TotalDividends':
        return 'text-green-600'
      case 'AvgYield':
        return 'text-amber-500'
      case 'AvgYieldOnCost':
        return 'text-orange-500'
      default:
        return 'text-gray-500'
    }
  }
}

export default GoalService
