import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { OWNER } from '@/testing/fixtures'
import { useWalletStore } from '@/store'
import { OwnerToolbar } from './OwnerToolbar'

const OTHER = 'GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H'

const renderToolbar = () =>
  render(
    <MemoryRouter>
      <OwnerToolbar owner={OWNER} />
    </MemoryRouter>,
  )

describe('OwnerToolbar', () => {
  afterEach(() => useWalletStore.setState({ address: null }))

  it('shows edit, share and explorer controls to the owner', () => {
    useWalletStore.setState({ address: OWNER })
    renderToolbar()
    expect(screen.getByRole('link', { name: 'Edit portfolio' })).toHaveAttribute('href', '/dashboard')
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View on explorer/ })).toBeInTheDocument()
  })

  it('shows the rendered template version and prompts an upgrade when a newer major exists', () => {
    useWalletStore.setState({ address: OWNER })
    render(
      <MemoryRouter>
        <OwnerToolbar owner={OWNER} rendering={{ name: 'Developer', version: '1.0.0', upgradeTo: '2.0.0' }} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Rendered with Developer v1.0.0')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('A newer Developer layout (v2.0.0) is available')
  })

  it('omits the upgrade prompt when the document is on the newest major', () => {
    useWalletStore.setState({ address: OWNER })
    render(
      <MemoryRouter>
        <OwnerToolbar owner={OWNER} rendering={{ name: 'Developer', version: '1.0.0', upgradeTo: null }} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Rendered with Developer v1.0.0')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows the renderer version and an upgrade prompt when a newer major exists', () => {
    useWalletStore.setState({ address: OWNER })
    render(
      <MemoryRouter>
        <OwnerToolbar owner={OWNER} rendering={{ name: 'Developer', version: '1.2.0', upgradeTo: '2.0.0' }} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Rendered with Developer v1.2.0')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('A newer Developer layout (v2.0.0) is available. Publish your portfolio again to upgrade.')
  })

  it('omits the upgrade prompt when the portfolio is on the newest major', () => {
    useWalletStore.setState({ address: OWNER })
    render(
      <MemoryRouter>
        <OwnerToolbar owner={OWNER} rendering={{ name: 'Developer', version: '1.2.0', upgradeTo: null }} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('renders nothing for a different wallet', () => {
    useWalletStore.setState({ address: OTHER })
    renderToolbar()
    expect(screen.queryByRole('navigation', { name: 'Owner controls' })).not.toBeInTheDocument()
  })

  it('renders nothing when no wallet is connected', () => {
    renderToolbar()
    expect(screen.queryByRole('navigation', { name: 'Owner controls' })).not.toBeInTheDocument()
  })
})
