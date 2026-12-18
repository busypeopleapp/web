import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

const meta: Meta<typeof Collapsible> = {
    args: {
        onOpenChange: fn(),
    },
    component: Collapsible,
    tags: ['autodocs'],
    title: 'UI/Collapsible',
};

export default meta;
type Story = StoryObj<typeof Collapsible>;

const Template = (args: React.ComponentProps<typeof Collapsible>) => (
    <Collapsible {...args}>
        <CollapsibleTrigger
            className={cn(
                'cursor-pointer',
                'font-medium',
                'hover:bg-muted',
                'px-4',
                'py-2',
                'rounded-md',
                'text-sm',
            )}
        >
            Toggle content
        </CollapsibleTrigger>
        <CollapsibleContent>
            <div className={cn('px-4', 'py-2', 'text-sm')}>
                Collapsible content goes here.
            </div>
        </CollapsibleContent>
    </Collapsible>
);

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const trigger = body.getByText('Toggle content');

        await expect(trigger).toBeInTheDocument();
        await expect(trigger).toHaveAttribute(
            'data-slot',
            'collapsible-trigger',
        );
        await expect(trigger).toHaveAttribute('data-state', 'closed');
    },
    render: Template,
};

export const DefaultOpen: Story = {
    args: { defaultOpen: true },
    play: async function ({ canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const trigger = body.getByText('Toggle content');
        const content = body.getByText('Collapsible content goes here.');

        await expect(trigger).toHaveAttribute('data-state', 'open');
        await expect(content).toBeVisible();
    },
    render: Template,
};

export const Toggle: Story = {
    play: async function ({ args, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const trigger = body.getByText('Toggle content');

        await expect(trigger).toHaveAttribute('data-state', 'closed');

        await userEvent.click(trigger);
        await expect(trigger).toHaveAttribute('data-state', 'open');
        await expect(args.onOpenChange).toHaveBeenCalledWith(true);

        const content = body.getByText('Collapsible content goes here.');
        await expect(content).toBeVisible();

        await userEvent.click(trigger);
        await expect(trigger).toHaveAttribute('data-state', 'closed');
        await expect(args.onOpenChange).toHaveBeenCalledWith(false);
    },
    render: Template,
};

export const Disabled: Story = {
    args: { disabled: true },
    play: async function ({ args, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const trigger = body.getByText('Toggle content');

        await expect(trigger).toHaveAttribute('data-state', 'closed');
        await expect(trigger).toBeDisabled();

        await userEvent.click(trigger);
        await expect(trigger).toHaveAttribute('data-state', 'closed');
        await expect(args.onOpenChange).not.toHaveBeenCalled();
    },
    render: Template,
};

export const Controlled: Story = {
    play: async function ({ args, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        const trigger = body.getByText('Toggle content');
        const content = body.getByText('Collapsible content goes here.');

        await expect(trigger).toHaveAttribute('data-state', 'open');
        await expect(content).toBeVisible();

        await userEvent.click(trigger);
        await expect(args.onOpenChange).toHaveBeenCalledWith(false);
    },
    render: function (args) {
        return <Template {...args} open />;
    },
};
