import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import { userEvent, within } from 'storybook/test'
import { TagInput } from './TagInput'

const meta: Meta<typeof TagInput> = {
  title: 'Forms/TagInput',
  component: TagInput,
  args: {
    id: 'skills',
    label: 'Skills',
    helpText: 'Press Enter to add a skill.',
  },
}

export default meta

type Story = StoryObj<typeof TagInput>

const TagInputHarness = ({ initial = [] }: { initial?: string[] }) => {
  const [value, setValue] = useState<string[]>(initial)
  return <TagInput id="skills" label="Skills" helpText="Press Enter to add a skill." value={value} onChange={setValue} />
}

export const Default: Story = {
  render: () => <TagInputHarness />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByLabelText('Skills')
    await userEvent.type(input, 'TypeScript{Enter}')
    await canvas.findByText('TypeScript')
    await userEvent.click(canvas.getByRole('button', { name: 'Remove TypeScript' }))
  },
}

export const WithValues: Story = {
  render: () => <TagInputHarness initial={['TypeScript', 'Rust']} />,
}

export const WithError: Story = {
  render: () => (
    <TagInput id="skills" label="Skills" value={['TypeScript']} onChange={() => undefined} error="Add at least one skill." />
  ),
}
