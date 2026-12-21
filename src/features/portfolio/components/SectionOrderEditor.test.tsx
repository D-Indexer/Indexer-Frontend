import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { findA11yViolations } from '@/testing/axe'
import { SectionOrderEditor } from './SectionOrderEditor'

const Harness = ({ initial }: { initial: string[] }) => {
  const [order, setOrder] = useState(initial)
  return <SectionOrderEditor id="section-order" order={order} onChange={setOrder} />
}

/** Visible section labels, top to bottom. */
const renderedLabels = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('span')?.textContent)

describe('SectionOrderEditor', () => {
  it('moves sections with keyboard-operable buttons, keeps focus, and announces each move', async () => {
    const user = userEvent.setup()
    render(<Harness initial={['projects', 'experience', 'certifications']} />)

    screen.getByRole('button', { name: 'Move Experience up' }).focus()
    await user.keyboard('{Enter}')
    expect(renderedLabels()).toEqual(['Experience', 'Projects', 'Certifications'])
    expect(screen.getByRole('status')).toHaveTextContent('Experience moved to position 1 of 3.')
    // Focus follows the moved section, so the same key can keep moving it.
    expect(screen.getByRole('button', { name: 'Move Experience up' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Move Experience up' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Move Certifications up' }))
    expect(renderedLabels()).toEqual(['Experience', 'Certifications', 'Projects'])
    expect(screen.getByRole('status')).toHaveTextContent('Certifications moved to position 2 of 3.')
  })

  it('disables the controls at the ends of the list', () => {
    render(<Harness initial={['projects', 'experience']} />)
    expect(screen.getByRole('button', { name: 'Move Projects up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move Experience down' })).toBeDisabled()
  })

  it('has no accessibility violations', async () => {
    const { container } = render(<Harness initial={['projects', 'experience']} />)
    expect(await findA11yViolations(container)).toEqual([])
  })
})
