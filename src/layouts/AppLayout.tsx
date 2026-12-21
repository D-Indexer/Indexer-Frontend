import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { DemoBanner, ToastContainer } from '@/components/ui'
import { env } from '@/config/env'
import { toRouteTemplate } from '@/config/routes'
import { ConsentNotice } from '@/features/settings'
import { useConsent } from '@/hooks/useConsent'
import { ServicesProvider } from '@/services'
import { startConsentedRum } from '@/services/consent/telemetry'
import { setRumRoute } from '@/services/rum/rum'
import { Footer } from './Footer'
import { Header } from './Header'

export const AppLayout = () => {
  const { pathname } = useLocation()
  const consent = useConsent()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)

  // RUM starts only after performance consent; it re-runs on every navigation and consent change.
  useEffect(() => {
    const route = toRouteTemplate(pathname)
    setRumRoute(route)
    startConsentedRum({ endpoint: env.rumEndpoint, route, sampleRate: env.rumSampleRate })
  }, [pathname, consent])

  // Move focus to the new page on client-side navigation so keyboard and screen reader users
  // start at the content instead of staying on the clicked link.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus()
  }, [pathname])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {isDemoMode() ? <DemoBanner /> : null}
      <Header />
      <main className="app-main" id="main-content" tabIndex={-1} ref={mainRef}>
        <Outlet />
      </main>
      <ConsentNotice />
      <Footer />
      <ToastContainer />
    </div>
  )
}
