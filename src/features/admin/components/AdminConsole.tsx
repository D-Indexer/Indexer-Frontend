import { useState, type FormEvent } from 'react'
import { Button, ErrorMessage, LoadingState, SectionHeader, useConfirmDialog } from '@/components/ui'
import { useAsync } from '@/hooks'
import { useContractTx } from '@/features/transactions'
import { stellarService } from '@/services/stellar/stellarService'
import { isAccountAddress, type AccountAddress } from '@/types/brands'
import { getAddAdminBlockReason, getRemoveAdminBlockReason } from '../adminRules'
import { TemplateCapacityGauge } from './TemplateCapacityGauge'

interface AdminConsoleProps {
  /** The connected wallet, already confirmed as an admin on-chain by the page. */
  address: AccountAddress
}

export const AdminConsole = ({ address }: AdminConsoleProps) => {
  const admins = useAsync(() => stellarService.getAdmins(), [])
  const capacity = useAsync(() => stellarService.getTemplateCapacity(), [])
  const { busy, error: txError, run, stage, reset } = useContractTx()
  const { confirm, dialog } = useConfirmDialog()
  const [newAdmin, setNewAdmin] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const roster = admins.data ?? []

  const refresh = () => {
    void admins.refetch()
    void capacity.refetch()
  }

  const addAdmin = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    reset()
    const target = newAdmin.trim()
    if (!isAccountAddress(target)) {
      setFormError('Enter a valid Stellar account address (starts with G).')
      return
    }
    const reason = getAddAdminBlockReason(roster, target)
    if (reason) {
      setFormError(reason)
      return
    }
    const ok = await confirm({
      title: 'Add admin?',
      description: 'The new admin can register templates and manage the admin list.',
      confirmLabel: 'Add admin',
    })
    if (!ok) return
    const result = await run(address, async () => ({ method: 'add_admin', adminAddress: target }))
    if (result) {
      setNewAdmin('')
      refresh()
    }
  }

  const removeAdmin = async (target: AccountAddress) => {
    setFormError(null)
    reset()
    const reason = getRemoveAdminBlockReason(roster, target)
    if (reason) {
      setFormError(reason)
      return
    }
    const ok = await confirm({
      title: 'Remove admin?',
      description:
        'This address will lose admin rights. The contract refuses to remove the last admin, so at least one admin always remains.',
      confirmLabel: 'Remove admin',
      destructive: true,
    })
    if (!ok) return
    const result = await run(address, async () => ({ method: 'remove_admin', adminAddress: target }))
    if (result) refresh()
  }

  return (
    <>
      <SectionHeader
        eyebrow="Admin"
        title="Contract administration"
        description="Admin roster and template registry of the Folder contract. Changes are signed with your wallet."
      />

      <section aria-labelledby="admin-capacity-title" className="flex flex-col gap-3">
        <h2 id="admin-capacity-title" className="text-lg font-semibold text-zinc-100">
          Template capacity
        </h2>
        {capacity.data ? (
          <TemplateCapacityGauge count={capacity.data.count} limit={capacity.data.limit} />
        ) : capacity.error ? (
          <ErrorMessage message={capacity.error.message} />
        ) : (
          <LoadingState label="Loading template capacity…" />
        )}
      </section>

      <section aria-labelledby="admin-roster-title" className="flex flex-col gap-3">
        <h2 id="admin-roster-title" className="text-lg font-semibold text-zinc-100">
          Admins
        </h2>
        {admins.loading && !admins.data ? <LoadingState label="Loading admins…" /> : null}
        {admins.error ? <ErrorMessage message={admins.error.message} /> : null}
        {admins.data ? (
          <ul className="flex flex-col gap-2">
            {roster.map((admin) => (
              <li key={admin} className="flex items-center justify-between gap-4 rounded-lg border border-zinc-700 px-3 py-2">
                <code className="break-all text-sm text-zinc-200">{admin}</code>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  aria-label={`Remove admin ${admin}`}
                  onClick={() => void removeAdmin(admin)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="admin-add-title" className="flex flex-col gap-3">
        <h2 id="admin-add-title" className="text-lg font-semibold text-zinc-100">
          Add admin
        </h2>
        <form onSubmit={addAdmin} className="flex flex-col gap-3">
          <label htmlFor="admin-address" className="block text-xs font-medium text-zinc-300">
            Account address
          </label>
          <input
            id="admin-address"
            type="text"
            required
            value={newAdmin}
            onChange={(event) => setNewAdmin(event.target.value)}
            placeholder="G…"
            className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-blue-500"
          />
          {formError ? <ErrorMessage message={formError} /> : null}
          {txError ? <ErrorMessage message={txError} /> : null}
          {busy ? (
            <LoadingState label={`Transaction status: ${stage}…`} />
          ) : (
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                Add admin
              </Button>
            </div>
          )}
        </form>
      </section>

      {dialog}
    </>
  )
}
