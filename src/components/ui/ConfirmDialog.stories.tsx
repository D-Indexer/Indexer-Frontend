import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import { userEvent, within } from 'storybook/test'
import { Button } from './Button'
import { useConfirmDialog } from './ConfirmDialog'

const meta: Meta<typeof ConfirmHarness> = {
  title: 'UI/ConfirmDialog',
  component: ConfirmHarness,
}

export default meta

type Story = StoryObj

const ConfirmHarness = ({ destructive = false }: { destructive?: boolean }) => {
  const { confirm, dialog } = useConfirmDialog()
  const [result, setResult] = useState('No answer yet')
  return (
    <div>
      <Button
        type="button"
        onClick={async () => {
          const ok = await confirm({
            title: 'Delete portfolio?',
            description: 'This cannot be undone.',
            confirmLabel: 'Delete',
            destructive,
          })
          setResult(ok ? 'Confirmed' : 'Cancelled')
        }}
      >
        Delete portfolio
      </Button>
      <p role="status">{result}</p>
      {dialog}
    </div>
  )
}

export const Default: Story = {
  render: () => <ConfirmHarness />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Delete portfolio' }))
    const dialog = canvas.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }))
    await canvas.findByText('Confirmed')
  },
}

export const Destructive: Story = {
  render: () => <ConfirmHarness destructive />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Delete portfolio' }))
    const dialog = canvas.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await canvas.findByText('Cancelled')
  },
}
