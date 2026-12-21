import { useAsync } from '@/hooks'
import { resultToState } from '@/services/errors/result'
import { loadPublicPortfolio } from './usePublicPortfolio'

export const usePublicPortfolio = (folderName: string) => {
  const { data: result, error, loading, refetch } = useAsync(() => loadPublicPortfolio(folderName), [folderName])
  const state = result ? resultToState(result) : { data: null, error: null }
  return { data: state.data, error: state.error ?? error, loading, refetch }
}
