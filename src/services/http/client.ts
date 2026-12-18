import axios from 'axios'
import { env } from '@/config/env'
import { injectFault } from '@/services/faults/faults'
import { sep10Client } from '@/services/stellar/sep10Client'

export const apiClient = axios.create({
  timeout: 15_000,
})
apiClient.interceptors.request.use((config) => {
  const token = sep10Client.token()
  if (token && config.headers) config.headers.Authorization = `Bearer ${token}`
  return config
})
apiClient.interceptors.request.use(async (config) => {
  if (import.meta.env.DEV) await injectFault('http')
  return config
})
