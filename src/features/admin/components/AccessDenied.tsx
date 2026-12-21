import { LinkButton } from '@/components/ui'
import { appRoutes } from '@/config/routes'

/** Shown to any wallet that does not hold the admin role on-chain (HTTP 403 semantics). */
export const AccessDenied = () => (
  <section aria-labelledby="admin-403-title" className="flex flex-col items-start gap-4 py-12">
    <p className="text-sm font-medium text-zinc-400">403 · Forbidden</p>
    <h1 id="admin-403-title" className="text-2xl font-bold text-zinc-100">
      Admins only
    </h1>
    <p className="text-sm text-zinc-300">
      The connected wallet does not hold the admin role on the Folder contract, so this console is not available.
    </p>
    <LinkButton to={appRoutes.home} variant="secondary">
      Back to home
    </LinkButton>
  </section>
)
