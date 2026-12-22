import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { badgeImageUrl } from '../badge'
import { ShareDialog } from './ShareDialog'

const props = {
  folderName: 'jane.folder',
  title: 'jane.folder',
  url: 'https://folder.example/p/jane.folder',
}

describe('ShareDialog', () => {
  it('shows a labelled dialog with a QR code and closes on Escape without network calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const onClose = vi.fn()
    render(<ShareDialog {...props} onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: 'Share jane.folder' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /QR code for https:\/\/folder\.example\/p\/jane\.folder/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download SVG' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('generates Markdown and HTML badge snippets linked to the canonical page', async () => {
    render(<ShareDialog {...props} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Badge' }))
    const markdown = screen.getByRole('textbox', { name: 'Markdown' }) as HTMLTextAreaElement
    const html = screen.getByRole('textbox', { name: 'HTML' }) as HTMLTextAreaElement
    const imageUrl = badgeImageUrl(props.folderName, 'light')
    expect(markdown.value).toBe(`[![Verified on Stellar](${imageUrl})](${props.url})`)
    expect(html.value).toBe(
      `<a href="${props.url}"><img src="${imageUrl}" alt="Verified on Stellar" /></a>`,
    )
    expect(screen.getByRole('img', { name: 'Verified on Stellar preview' })).toHaveAttribute('src', imageUrl)
  })

  it('switches the badge theme and updates the snippets and preview', async () => {
    render(<ShareDialog {...props} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Badge' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(screen.getByRole('img', { name: 'Verified on Stellar preview' })).toHaveAttribute(
      'src',
      expect.stringContaining('theme=dark'),
    )
    expect((screen.getByRole('textbox', { name: 'Markdown' }) as HTMLTextAreaElement).value).toContain('theme=dark')
  })
})
