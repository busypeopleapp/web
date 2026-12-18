import { Button } from '@busypeople/ui/components/button';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@busypeople/ui/components/tooltip';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof Tooltip> = {
    component: Tooltip,
    decorators: [
        (Story) => (
            <TooltipProvider>
                <Story />
            </TooltipProvider>
        ),
    ],
    tags: ['autodocs'],
    title: 'UI/Tooltip',
};

export default meta;
type Story = StoryObj<typeof Tooltip>;

/**
 * The tooltip's content, once shown: it opens on the hover's pointer
 * events, a moment later in some engines (WebKit).
 */
const shownContent = (canvasElement: HTMLElement) =>
    waitFor(() => {
        const content = canvasElement.ownerDocument.body.querySelector(
            '[data-slot="tooltip-content"]',
        );
        expect(content).toBeInTheDocument();
        return content!;
    });

/** Default tooltip shown on hover. */
export const Default: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const trigger = canvas.getByRole('button', { name: 'Hover me' });

        await userEvent.hover(trigger);

        const content = await shownContent(canvasElement);
        await expect(content).toHaveTextContent('Tooltip text');
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Hover me</Button>
            </TooltipTrigger>
            <TooltipContent>Tooltip text</TooltipContent>
        </Tooltip>
    ),
};

/** Tooltip positioned on the right side. */
export const SideRight: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.hover(
            canvas.getByRole('button', { name: 'Right tooltip' }),
        );

        const content = await shownContent(canvasElement);
        await expect(content).toHaveAttribute('data-side', 'right');
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Right tooltip</Button>
            </TooltipTrigger>
            <TooltipContent side="right">On the right</TooltipContent>
        </Tooltip>
    ),
};

/** Tooltip positioned on the left side. */
export const SideLeft: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.hover(
            canvas.getByRole('button', { name: 'Left tooltip' }),
        );

        const content = await shownContent(canvasElement);
        await expect(content).toHaveTextContent('On the left');
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Left tooltip</Button>
            </TooltipTrigger>
            <TooltipContent side="left">On the left</TooltipContent>
        </Tooltip>
    ),
};

/** Tooltip positioned on the bottom. */
export const SideBottom: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.hover(
            canvas.getByRole('button', { name: 'Bottom tooltip' }),
        );

        const content = await shownContent(canvasElement);
        await expect(content).toHaveAttribute('data-side', 'bottom');
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Bottom tooltip</Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">On the bottom</TooltipContent>
        </Tooltip>
    ),
};

/** Tooltip with custom sideOffset. */
export const WithOffset: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.hover(
            canvas.getByRole('button', { name: 'Offset tooltip' }),
        );

        const content = await shownContent(canvasElement);
        await expect(content).toHaveTextContent('With offset');
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Offset tooltip</Button>
            </TooltipTrigger>
            <TooltipContent sideOffset={8}>With offset</TooltipContent>
        </Tooltip>
    ),
};

/** Tooltip disappears when the user unhovers. */
export const HideOnUnhover: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const trigger = canvas.getByRole('button', { name: 'Unhover test' });
        const doc = canvasElement.ownerDocument.body;

        // Hover to show
        await userEvent.hover(trigger);
        await shownContent(canvasElement);

        // Unhover to hide: closed while its exit animation runs, then
        // removed. With reduced motion (the tests) that is at once, so
        // either will do.
        await userEvent.unhover(trigger);
        await waitFor(() =>
            expect(
                doc.querySelector(
                    '[data-slot="tooltip-content"]:not([data-state="closed"])',
                ),
            ).not.toBeInTheDocument(),
        );
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Unhover test</Button>
            </TooltipTrigger>
            <TooltipContent>Now you see me</TooltipContent>
        </Tooltip>
    ),
};

/** All data-slot attributes are present on tooltip sub-components. */
export const AllSlots: Story = {
    play: async ({ canvasElement }) => {
        // Trigger slot is in the canvas
        const triggerSlot = canvasElement.querySelector(
            '[data-slot="tooltip-trigger"]',
        );
        await expect(triggerSlot).toBeInTheDocument();

        // Hover to show portaled content
        const canvas = within(canvasElement);
        await userEvent.hover(canvas.getByRole('button', { name: 'Slots' }));

        await shownContent(canvasElement);
    },
    render: () => (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline">Slots</Button>
            </TooltipTrigger>
            <TooltipContent>Slot test</TooltipContent>
        </Tooltip>
    ),
};
