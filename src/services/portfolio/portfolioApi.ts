import { apiClient } from '@/services/http/client'
import { nullIfNotFound } from '@/services/http/errors'
import type { ExploreFilters, Portfolio, PortfolioPage } from '@/types'

export const portfolioApi = {
  list: async (cursor: string | null, limit: number, filters: ExploreFilters = {}) =>
    (
      await apiClient.get<PortfolioPage>('/portfolios', {
        params: {
          limit,
          ...(cursor ? { cursor } : {}),
          ...(filters.q ? { q: filters.q } : {}),
          ...(filters.template !== undefined ? { template: filters.template } : {}),
          ...(filters.skill ? { skill: filters.skill } : {}),
        },
      })
    ).data,
  getByOwner: (address: string) =>
    nullIfNotFound(apiClient.get<Portfolio>(`/portfolios/${encodeURIComponent(address)}`)),
}
