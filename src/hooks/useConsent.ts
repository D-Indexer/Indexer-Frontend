import { useSyncExternalStore } from 'react'
import { getConsentSnapshot, subscribeToConsent, type ConsentSnapshot } from '@/services/consent/consent'

/** Current consent state; re-renders when the user changes a choice. */
export const useConsent = (): ConsentSnapshot => useSyncExternalStore(subscribeToConsent, getConsentSnapshot)
