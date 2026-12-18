import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import { userEvent, within } from 'storybook/test'
import type { PortfolioLink } from '@/types'
import { LinksEditor } from './LinksEditor'

const meta: Meta<typeof LinksEditor> = {
  title: 'Portfolio/LinksEditor',
  component: LinksEditor,
  args: { id: 'links' },
}

export default meta

type Story = StoryObj<typeof LinksEditor>

const LinksEditorHarness = ({ initial }: { initial: PortfolioLink[] }) => {
  const [value, setValue] = useState<PortfolioLink[]>(initial)
  return <LinksEditor id="links" value={value} onChange={setValue} />
}

export const Default: Story = {
  render: () => (
    <LinksEditorHarness initial={[{ kind: 'github', url: 'https://github.com/janedoe', label: 'GitHub' }]} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Add link' }))
    await canvas.findByRole('group', { name: 'Link 2' })
    await userEvent.click(canvas.getByRole('button', { name: 'Remove link 2' }))
  },
}

export const Empty: Story = {
  render: () => <LinksEditorHarness initial={[]} />,
}
