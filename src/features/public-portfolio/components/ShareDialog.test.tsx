import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ShareDialog } from './ShareDialog'

const page = 'https://folder.example/p/jane.folder'
const props = { badgeBaseUrl: 'https://api.folder.example', folderName: 'jane.folder', title: 'jane.folder', url: page }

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

  it('generates badge snippets linking to the canonical page and switches to the dark variant', async () => {
    render(<ShareDialog {...props} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Badge' }))
    const markdown = screen.getByRole('textbox', { name: /Markdown/ }) as HTMLTextAreaElement
    const html = screen.getByRole('textbox', { name: /HTML/ }) as HTMLTextAreaElement
    const light = 'https://api.folder.example/badge/jane.folder.svg'
    expect(markdown.value).toBe(`[![Verified on Stellar](${light})](${page})`)
    expect(html.value).toBe(`<a href="${page}"><img src="${light}" alt="Verified on Stellar" /></a>`)
    expect(screen.getByRole('img', { name: 'Verified on Stellar badge for jane.folder' })).toHaveAttribute('src', light)

    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    const dark = `${light}?theme=dark`
    expect(markdown.value).toBe(`[![Verified on Stellar](${dark})](${page})`)
    expect(screen.getByRole('img', { name: 'Verified on Stellar badge for jane.folder' })).toHaveAttribute('src', dark)
  })
})
