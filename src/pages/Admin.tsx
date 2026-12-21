import { ErrorMessage, LoadingState, SectionHeader } from '@/components/ui'
import { AccessDenied, AdminConsole, useAdminAccess } from '@/features/admin'
import { PageContainer } from '@/layouts'

/** Admin console. Access is decided on-chain by `is_admin`; direct navigation gets the same gate. */
export const AdminPage = () => {
  const access = useAdminAccess()

  if (access.status === 'disconnected') {
    return (
      <PageContainer>
        <SectionHeader
          eyebrow="Admin"
          title="Contract administration"
          description="Connect the admin wallet in Freighter to continue."
        />
      </PageContainer>
    )
  }

  if (access.status === 'checking') {
    return (
      <PageContainer>
        <LoadingState label="Checking the admin role on-chain…" />
      </PageContainer>
    )
  }

  if (access.status === 'forbidden') {
    return (
      <PageContainer>
        <AccessDenied />
      </PageContainer>
    )
  }

  if (access.status === 'error') {
    return (
      <PageContainer>
        <ErrorMessage message={`Could not verify admin access: ${access.message}`} />
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <AdminConsole address={access.address} />
    </PageContainer>
  )
}
