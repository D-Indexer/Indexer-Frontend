import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GithubEditableFields } from '../importers/github'
import { GithubImport } from './GithubImport'

const respond = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

const current: GithubEditableFields = { name: 'Jane', bio: 'Old bio', sections: {} }

describe('GithubImport', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows a per-field diff and applies only the ticked fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/repos?')
          ? respond([{ name: 'big', description: 'Popular', stargazers_count: 9, fork: false, html_url: 'https://github.com/octocat/big' }])
          : respond({ name: 'Mona', bio: 'New bio' }),
      ),
    )
    const onApply = vi.fn()
    const user = userEvent.setup()
    render(<GithubImport current={current} sectionFields={['projects']} onApply={onApply} />)

    await user.type(screen.getByLabelText('GitHub username'), 'octocat')
    await user.click(screen.getByRole('button', { name: 'Fetch GitHub profile' }))

    const list = await screen.findByRole('list', { name: 'GitHub import changes' })
    expect(within(list).getAllByRole('checkbox')).toHaveLength(3)
    await user.click(within(list).getByRole('checkbox', { name: /name/i }))
    await user.click(screen.getByRole('button', { name: 'Apply selected fields' }))

    expect(onApply).toHaveBeenCalledWith({
      name: 'Jane',
      bio: 'New bio',
      sections: { projects: 'big — Popular — https://github.com/octocat/big' },
    })
  })

  it('shows the ownership notice and a readable error when the rate limit is used up', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } })),
    )
    const user = userEvent.setup()
    render(<GithubImport current={current} sectionFields={[]} onApply={vi.fn()} />)

    expect(screen.getByText(/does not prove that you own/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('GitHub username'), 'octocat')
    await user.click(screen.getByRole('button', { name: 'Fetch GitHub profile' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('used up')
  })
})
