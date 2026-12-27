import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PortfolioContent } from '@/types'
import { CID_V1 } from '@/testing/fixtures'
import { PublicActions } from './PublicActions'

const content: PortfolioContent = {
  schema_version: 1,
  folder: 'jane.folder',
  template_id: 1,
  name: 'Jane Doe',
  headline: 'Engineer',
  bio: 'Builds tools.',
  skills: ['Rust'],
  links: ['https://github.com/jane'],
  sections: {},
  updated_at: '2026-11-09T22:23:52.000Z',
}

describe('PublicActions export menu', () => {
  let downloads: { filename: string; type: string }[]

  beforeEach(() => {
    downloads = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob | MediaSource) => {
      downloads.push({ filename: '', type: (blob as Blob).type })
      return 'blob:export'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads[downloads.length - 1].filename = this.download
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('is hidden when no portfolio content is available', () => {
    render(<PublicActions folderName="jane.folder" />)
    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument()
  })

  it('lists the formats without a wallet and downloads each with its MIME type and filename', async () => {
    const user = userEvent.setup()
    render(<PublicActions folderName="jane.folder" content={content} proof={{ cid: CID_V1, owner: 'G-OWNER', verification: { status: 'not_minted' } }} />)

    const trigger = screen.getByRole('button', { name: 'Export' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu', { name: 'Export formats' })

    await user.click(within(menu).getByRole('menuitem', { name: 'vCard contact (.vcf)' }))
    expect(downloads[0].filename).toBe('jane.folder.vcf')
    expect(downloads[0].type).toBe('text/vcard')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Export' }))
    await user.click(screen.getByRole('menuitem', { name: 'JSON Resume (.json)' }))
    expect(downloads[1].filename).toBe('jane.folder.resume.json')
    expect(downloads[1].type).toBe('application/json')

    await user.click(screen.getByRole('button', { name: 'Export' }))
    await user.click(screen.getByRole('menuitem', { name: 'Markdown (.md)' }))
    expect(downloads[2].filename).toBe('jane.folder.md')
    expect(downloads[2].type).toBe('text/markdown')
  })

  it('closes the menu on Escape while focus is inside it', async () => {
    const user = userEvent.setup()
    render(<PublicActions folderName="jane.folder" content={content} />)
    await user.click(screen.getByRole('button', { name: 'Export' }))
    screen.getByRole('menuitem', { name: 'Markdown (.md)' }).focus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
