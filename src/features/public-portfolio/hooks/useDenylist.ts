import { useEffect, useState } from 'react'
import { env } from '@/config/env'
import { loadDenylist, type DenylistVerdict } from '@/services/moderation'

let pending: Promise<DenylistVerdict> | undefined

/**
 * Loads and verifies the operator denylist once per page session. A list that is ignored logs its
 * diagnostic to the console so operators can see why nothing was hidden.
 */
const loadOnce = () => {
  pending ??= loadDenylist(env.moderationDenylistUrl, env.moderationPublicKey).then((verdict) => {
    if (verdict.status === 'invalid') console.warn(`[moderation] ${verdict.reason}`)
    return verdict
  })
  return pending
}

/** Test hook: forgets the cached verdict so each test starts from a clean load. */
export const resetDenylistCache = () => {
  pending = undefined
}

export const useDenylist = (): DenylistVerdict => {
  const [verdict, setVerdict] = useState<DenylistVerdict>({ status: 'disabled' })
  useEffect(() => {
    let active = true
    void loadOnce().then((result) => {
      if (active) setVerdict(result)
    })
    return () => {
      active = false
    }
  }, [])
  return verdict
}
