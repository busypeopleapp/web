import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import WorkspaceSettingsContext from '@busypeople/ui/hooks/workspace-settings/context';
import defaultValue from '@busypeople/ui/hooks/workspace-settings/default';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const CONTACT = [
    'IT desk, building B',
    'it-help@example.com or +33 1 23 45 67 89',
    'https://help.example.com/busypeople',
    '<b>not bold</b>',
].join('\n');

const meta: Meta<typeof InstanceContact> = {
    component: InstanceContact,
    tags: ['autodocs'],
    title: 'UI/InstanceContact',
};
export default meta;
type Story = StoryObj<typeof InstanceContact>;

/** The text as written: its lines kept, its addresses and numbers linked. */
export const WithLinks: Story = {
    args: { contact: CONTACT },
    play: async ({ canvas, canvasElement }) => {
        await expect(
            canvas.getByText('Contact your instance administrators'),
        ).toBeInTheDocument();
        const text = canvasElement.querySelector(
            '[data-slot="instance-contact-text"]',
        );
        await expect(text).toHaveStyle({ whiteSpace: 'pre-line' });
        const links = [...canvasElement.querySelectorAll('a')].map((a) => [
            a.textContent,
            a.getAttribute('href'),
        ]);
        await expect(links).toEqual([
            ['it-help@example.com', 'mailto:it-help@example.com'],
            ['+33 1 23 45 67 89', 'tel:+33123456789'],
            [
                'https://help.example.com/busypeople',
                'https://help.example.com/busypeople',
            ],
        ]);
        // Shown as text, never as HTML.
        await expect(canvasElement.querySelector('b')).toBeNull();
        await expect(text).toHaveTextContent('<b>not bold</b>');
    },
};

/** Read from the workspace settings when not given. */
export const FromSettings: Story = {
    decorators: [
        (Story) => (
            <WorkspaceSettingsContext.Provider
                value={{
                    ...defaultValue,
                    instanceContact: 'admin@example.com',
                }}
            >
                <Story />
            </WorkspaceSettingsContext.Provider>
        ),
    ],
    play: async ({ canvas }) => {
        await expect(
            canvas.getByRole('link', { name: 'admin@example.com' }),
        ).toHaveAttribute('href', 'mailto:admin@example.com');
    },
};

/** No contact given: nothing at all. */
export const Nothing: Story = {
    args: { contact: '  ' },
    play: async ({ canvasElement }) => {
        await expect(
            canvasElement.querySelector('[data-slot="instance-contact"]'),
        ).toBeNull();
    },
};
