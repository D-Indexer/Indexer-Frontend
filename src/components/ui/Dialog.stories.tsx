import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import { userEvent, within } from 'storybook/test'
import { Button } from './Button'
import { Dialog } from './Dialog'

const meta: Meta<typeof Dialog> = {
  title: 'UI/Dialog',
  component: Dialog,
}

export default meta

type Story = StoryObj<typeof Dialog>

const DialogHarness = ({ modal = true }: { modal?: boolean }) => {
  const [open, setOpen] = useState(true)
  return (
    <div>
      <Button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <Dialog
        open={open}
        modal={modal}
        title="Claim folder"
        description="Claiming a folder anchors your name on Stellar."
        onClose={() => setOpen(false)}
        footer={
          <Button type="button" onClick={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <p>Pick a template to continue.</p>
      </Dialog>
    </div>
  )
}

export const Default: Story = {
  render: () => <DialogHarness />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const dialog = canvas.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close dialog' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Open dialog' }))
    await userEvent.keyboard('{Escape}')
  },
}

export const NonModal: Story = {
  render: () => <DialogHarness modal={false} />,
}
