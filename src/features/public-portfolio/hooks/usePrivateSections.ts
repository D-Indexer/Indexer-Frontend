import { useEffect, useState } from 'react'
import {
  decryptPrivateSections,
  PrivateSectionsError,
  readPrivateSectionsKey,
  stripPrivateSectionsFragment,
  type PrivateSectionsEnvelope,
} from '@/services/crypto/privateSections'
import type { PortfolioContent } from '@/types'

export type PrivateSectionsState =
  /** The document has no private sections. */
  | { status: 'none' }
  /** Private sections exist but this page was opened without the owner's share-link key. */
  | { status: 'locked' }
  | { status: 'pending' }
  | { status: 'unlocked'; sections: Record<string, string> }
  | { status: 'failed'; message: string }

/** Returns the content with decrypted private sections added to `sections`; otherwise unchanged. */
export const mergePrivateSections = (content: PortfolioContent, state: PrivateSectionsState): PortfolioContent =>
  state.status === 'unlocked' ? { ...content, sections: { ...content.sections, ...state.sections } } : content

/**
 * Decrypts `content.private_sections` with the key from the URL fragment (`#k=…`), entirely in the
 * browser. The fragment is read once on mount and then removed from the address bar, so it is not
 * left in history or copied into later navigations.
 */
export const usePrivateSections = (content: PortfolioContent | null | undefined): PrivateSectionsState => {
  const envelope = content?.private_sections
  const [key] = useState(() => readPrivateSectionsKey(window.location.hash))
  const [attempt, setAttempt] = useState<{ envelope: PrivateSectionsEnvelope; state: PrivateSectionsState } | null>(null)

  useEffect(() => {
    stripPrivateSectionsFragment()
  }, [])

  useEffect(() => {
    if (!envelope || !key) return undefined
    let active = true
    decryptPrivateSections(envelope, key).then(
      (sections) => {
        if (active) setAttempt({ envelope, state: { status: 'unlocked', sections } })
      },
      (error: unknown) => {
        if (!active) return
        const message = error instanceof PrivateSectionsError ? error.message : 'Private sections could not be decrypted.'
        setAttempt({ envelope, state: { status: 'failed', message } })
      },
    )
    return () => {
      active = false
    }
  }, [envelope, key])

  if (!envelope) return { status: 'none' }
  if (!key) return { status: 'locked' }
  return attempt?.envelope === envelope ? attempt.state : { status: 'pending' }
}
