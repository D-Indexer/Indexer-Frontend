import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CID_V1 } from '@/testing/fixtures'
import { ModerationInterstitial } from './ModerationInterstitial'

describe('ModerationInterstitial', () => {
  it('states the reason and reveals the CID with a gateway link', () => {
    render(<ModerationInterstitial entry={{ kind: 'cid', value: CID_V1, reason: 'copyright' }} cid={CID_V1} onReveal={vi.fn()} />)
    const region = screen.getByRole('region', { name: 'This content is hidden on this site' })
    expect(region).toHaveTextContent('Reason: Copyright')
    expect(screen.getByRole('link', { name: CID_V1 })).toHaveAttribute('href', expect.stringContaining(CID_V1))
  })

  it('lets the visitor show the content anyway', async () => {
    const onReveal = vi.fn()
    render(<ModerationInterstitial entry={{ kind: 'folder', value: 'jane', reason: 'spam' }} cid={null} onReveal={onReveal} />)
    expect(screen.queryByText(/CID:/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show content anyway' }))
    expect(onReveal).toHaveBeenCalledTimes(1)
  })
})
