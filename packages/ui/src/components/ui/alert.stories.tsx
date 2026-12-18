import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

const meta: Meta<typeof Alert> = {
    argTypes: {
        variant: {
            control: 'select',
            options: ['default', 'destructive'],
        },
    },
    component: Alert,
    tags: ['autodocs'],
    title: 'UI/Alert',
};

export default meta;
type Story = StoryObj<typeof Alert>;

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        const alert = canvasElement.querySelector('[data-slot="alert"]');
        await expect(alert).toBeInTheDocument();
        await expect(alert).toHaveAttribute('role', 'alert');
        // Flat by default, with the information icon.
        await expect(alert).toHaveClass('bg-muted');
        await expect(
            alert?.querySelector('[data-slot="alert-icon"]'),
        ).toBeInTheDocument();

        await expect(canvas.getByText('Heads up!')).toBeInTheDocument();
        await expect(
            canvas.getByText(
                'You can add components to your app using the CLI.',
            ),
        ).toBeInTheDocument();
    },
    render: () => (
        <Alert>
            <AlertTitle>Heads up!</AlertTitle>
            <AlertDescription>
                You can add components to your app using the CLI.
            </AlertDescription>
        </Alert>
    ),
};

export const Destructive: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        const alert = canvasElement.querySelector('[data-slot="alert"]');
        await expect(alert).toBeInTheDocument();
        await expect(alert).toHaveClass('text-destructive');

        await expect(canvas.getByText('Error')).toBeInTheDocument();
        await expect(
            canvas.getByText('Something went wrong. Please try again.'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>
                Something went wrong. Please try again.
            </AlertDescription>
        </Alert>
    ),
};

/** Something went right. */
export const Success: Story = {
    args: { variant: 'success' },
    play: async function ({ canvasElement }) {
        const alert = canvasElement.querySelector('[data-slot="alert"]')!;
        await expect(alert).toHaveClass('text-success');
    },
    render: (args) => (
        <Alert {...args}>
            <AlertDescription>The codes match.</AlertDescription>
        </Alert>
    ),
};

/** Its own icon: shown instead of the kind's, not beside it. */
export const OwnIcon: Story = {
    play: async function ({ canvasElement }) {
        const alert = canvasElement.querySelector('[data-slot="alert"]')!;
        await expect(alert.querySelectorAll('svg')).toHaveLength(1);
        await expect(
            alert.querySelector('[data-slot="alert-icon"]'),
        ).toBeNull();
    },
    render: () => (
        <Alert variant="warning">
            <svg aria-hidden data-testid="own" />
            <AlertDescription>Locked by your plan.</AlertDescription>
        </Alert>
    ),
};

export const TitleOnly: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(
            canvas.getByText('A simple alert with only a title'),
        ).toBeInTheDocument();

        const title = canvasElement.querySelector('[data-slot="alert-title"]');
        await expect(title).toBeInTheDocument();
    },
    render: () => (
        <Alert>
            <AlertTitle>A simple alert with only a title</AlertTitle>
        </Alert>
    ),
};

export const DescriptionOnly: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(
            canvas.getByText('An alert with only a description, no title.'),
        ).toBeInTheDocument();

        const description = canvasElement.querySelector(
            '[data-slot="alert-description"]',
        );
        await expect(description).toBeInTheDocument();
        await expect(description).toHaveClass('text-muted-foreground');
    },
    render: () => (
        <Alert>
            <AlertDescription>
                An alert with only a description, no title.
            </AlertDescription>
        </Alert>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvasElement }) {
        const alert = canvasElement.querySelector('[data-slot="alert"]');

        await expect(alert).toHaveClass('custom-class');
    },
    render: () => (
        <Alert className="custom-class">
            <AlertTitle>Styled alert</AlertTitle>
        </Alert>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvasElement }) {
        await expect(
            canvasElement.querySelector('[data-slot="alert"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="alert-title"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="alert-description"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Alert>
            <AlertTitle>Title</AlertTitle>
            <AlertDescription>Description</AlertDescription>
        </Alert>
    ),
};
