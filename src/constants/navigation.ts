import { appRoutes } from '@/config/routes'

export const navigationItems = [
  { label: 'Home', href: appRoutes.home },
  { label: 'My Folder', href: appRoutes.dashboard },
  { label: 'Templates', href: appRoutes.templates },
  { label: 'Explore', href: appRoutes.explore },
  { label: 'Help', href: appRoutes.help },
] as const
