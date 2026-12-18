import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

const meta: Meta<typeof Card> = {
    component: Card,
    tags: ['autodocs'],
    title: 'UI/Card',
};

export default meta;
type Story = StoryObj<typeof Card>;

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        const card = canvas
            .getByText('Card title')
            .closest('[data-slot="card"]');
        await expect(card).toBeInTheDocument();
        await expect(card).toHaveAttribute('data-slot', 'card');

        await expect(canvas.getByText('Card title')).toBeInTheDocument();
        await expect(canvas.getByText('Card description')).toBeInTheDocument();
        await expect(
            canvas.getByText('Card content goes here.'),
        ).toBeInTheDocument();
        await expect(canvas.getByText('Card footer')).toBeInTheDocument();
    },
    render: () => (
        <Card>
            <CardHeader>
                <CardTitle>Card title</CardTitle>
                <CardDescription>Card description</CardDescription>
            </CardHeader>
            <CardContent>
                <p>Card content goes here.</p>
            </CardContent>
            <CardFooter>
                <p>Card footer</p>
            </CardFooter>
        </Card>
    ),
};

export const HeaderOnly: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(canvas.getByText('Simple card')).toBeInTheDocument();
        await expect(
            canvas
                .getByText('Simple card')
                .closest('[data-slot="card-header"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Card>
            <CardHeader>
                <CardTitle>Simple card</CardTitle>
            </CardHeader>
        </Card>
    ),
};

export const WithAction: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(canvas.getByText('Notifications')).toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'Settings' }),
        ).toBeInTheDocument();

        const action = canvas
            .getByRole('button', { name: 'Settings' })
            .closest('[data-slot="card-action"]');
        await expect(action).toBeInTheDocument();
    },
    render: () => (
        <Card>
            <CardHeader>
                <CardTitle>Notifications</CardTitle>
                <CardDescription>Manage your notifications.</CardDescription>
                <CardAction>
                    <Button size="sm" variant="outline">
                        Settings
                    </Button>
                </CardAction>
            </CardHeader>
            <CardContent>
                <p>You have 3 unread messages.</p>
            </CardContent>
        </Card>
    ),
};

export const WithFooterActions: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(canvas.getByText('Create project')).toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'Cancel' }),
        ).toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'Deploy' }),
        ).toBeInTheDocument();

        const footer = canvas
            .getByRole('button', { name: 'Deploy' })
            .closest('[data-slot="card-footer"]');
        await expect(footer).toBeInTheDocument();
    },
    render: () => (
        <Card>
            <CardHeader>
                <CardTitle>Create project</CardTitle>
                <CardDescription>
                    Deploy your new project in one click.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p>Project configuration form goes here.</p>
            </CardContent>
            <CardFooter className="justify-between">
                <Button variant="outline">Cancel</Button>
                <Button>Deploy</Button>
            </CardFooter>
        </Card>
    ),
};

export const ContentOnly: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);

        await expect(
            canvas.getByText('A card with only content, no header or footer.'),
        ).toBeInTheDocument();

        const content = canvas
            .getByText('A card with only content, no header or footer.')
            .closest('[data-slot="card-content"]');
        await expect(content).toBeInTheDocument();
    },
    render: () => (
        <Card>
            <CardContent>
                <p>A card with only content, no header or footer.</p>
            </CardContent>
        </Card>
    ),
};

export const WithClassName: Story = {
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);
        const card = canvas
            .getByText('Styled card')
            .closest('[data-slot="card"]');

        await expect(card).toHaveClass('custom-class');
    },
    render: () => (
        <Card className="custom-class">
            <CardHeader>
                <CardTitle>Styled card</CardTitle>
            </CardHeader>
        </Card>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvasElement }) {
        await expect(
            canvasElement.querySelector('[data-slot="card"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="card-header"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="card-title"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="card-description"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="card-action"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="card-content"]'),
        ).toBeInTheDocument();
        await expect(
            canvasElement.querySelector('[data-slot="card-footer"]'),
        ).toBeInTheDocument();
    },
    render: () => (
        <Card>
            <CardHeader>
                <CardTitle>Title</CardTitle>
                <CardDescription>Description</CardDescription>
                <CardAction>
                    <Button size="sm">Action</Button>
                </CardAction>
            </CardHeader>
            <CardContent>
                <p>Content</p>
            </CardContent>
            <CardFooter>
                <p>Footer</p>
            </CardFooter>
        </Card>
    ),
};
