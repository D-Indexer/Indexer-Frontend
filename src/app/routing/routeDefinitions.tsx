import { lazy, Suspense, type ReactNode } from 'react'
import type { LoaderFunctionArgs, RouteObject } from 'react-router-dom'
import { LoadingState } from '@/components/ui'
import { appRoutes } from '@/config/routes'
import {
  AdminPage,
  DashboardPage,
  ExplorePage,
  HomePage,
  PublicByAddressPage,
  PublicPortfolioPage,
  TemplatesPage,
} from '@/pages'

export interface RouteDefinition {
  element: ReactNode
  path: string
}

const ContractPlaygroundPage = lazy(() =>
  import('@/features/dev-tools/ContractPlayground').then((module) => ({ default: module.ContractPlayground })),
)

/** Developer tools exist in non-production builds, or in any build with `VITE_DEV_TOOLS=true`. */
export const devToolsEnabled = import.meta.env.DEV || import.meta.env.VITE_DEV_TOOLS === 'true'

export const publicPortfolioLoader = async ({ params }: LoaderFunctionArgs) => {
  const folderName = params.folderName ?? ''
  if (!folderName) return null
  return loadPublicPortfolio(folderName)
}

export const routes: RouteObject[] = [
  { path: appRoutes.home, element: <HomePage />, errorElement: <RouteErrorBoundary /> },
  { path: appRoutes.dashboard, element: <DashboardPage />, errorElement: <RouteErrorBoundary /> },
  { path: appRoutes.templates, element: <TemplatesPage />, errorElement: <RouteErrorBoundary /> },
  {
    path: appRoutes.publicPortfolio,
    element: <PublicPortfolioPage />,
    loader: publicPortfolioLoader,
    errorElement: <RouteErrorBoundary />,
  },
]

export const routeDefinitions: RouteDefinition[] = [
  { path: appRoutes.home, element: <HomePage /> },
  { path: appRoutes.dashboard, element: <DashboardPage /> },
  { path: appRoutes.templates, element: <TemplatesPage /> },
  { path: appRoutes.explore, element: <ExplorePage /> },
  { path: appRoutes.admin, element: <AdminPage /> },
  { path: appRoutes.publicPortfolio, element: <PublicPortfolioPage /> },
  { path: appRoutes.publicByAddress, element: <PublicByAddressPage /> },
  ...(devToolsEnabled
    ? [
        {
          path: appRoutes.devContract,
          element: (
            <Suspense fallback={<LoadingState label="Loading developer tools…" />}>
              <ContractPlaygroundPage />
            </Suspense>
          ),
        },
      ]
    : []),
]
