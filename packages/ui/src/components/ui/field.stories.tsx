import {
    Field,
    FieldContent,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSeparator,
    FieldSet,
    FieldTitle,
} from '@busypeople/ui/components/field';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta: Meta<typeof Field> = {
    component: Field,
    tags: ['autodocs'],
    title: 'UI/Field',
};

export default meta;
type Story = StoryObj<typeof Field>;

export const Default: Story = {
    play: async function ({ canvas }) {
        const field = canvas.getByRole('group');

        await expect(field).toBeInTheDocument();
        await expect(field).toHaveAttribute('data-slot', 'field');
        await expect(field).toHaveAttribute('data-orientation', 'vertical');
        await expect(canvas.getByText('Name')).toBeInTheDocument();
    },
    render: () => (
        <FieldGroup>
            <Field>
                <FieldLabel htmlFor="name">Name</FieldLabel>
                <input id="name" placeholder="Enter your name" />
            </Field>
        </FieldGroup>
    ),
};

export const Horizontal: Story = {
    play: async function ({ canvas }) {
        const field = canvas.getByRole('group');

        await expect(field).toHaveAttribute('data-orientation', 'horizontal');
    },
    render: () => (
        <FieldGroup>
            <Field orientation="horizontal">
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <input id="email" placeholder="you@example.com" type="email" />
            </Field>
        </FieldGroup>
    ),
};

export const WithDescription: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.getByText('Username')).toBeInTheDocument();
        await expect(
            canvas.getByText('This will be your public display name.'),
        ).toBeInTheDocument();

        const description = canvas
            .getByText('This will be your public display name.')
            .closest('[data-slot="field-description"]');
        await expect(description).toBeInTheDocument();
    },
    render: () => (
        <FieldGroup>
            <Field>
                <FieldLabel htmlFor="username">Username</FieldLabel>
                <FieldContent>
                    <input id="username" placeholder="johndoe" />
                    <FieldDescription>
                        This will be your public display name.
                    </FieldDescription>
                </FieldContent>
            </Field>
        </FieldGroup>
    ),
};

export const WithError: Story = {
    play: async function ({ canvas }) {
        const error = canvas.getByRole('alert');

        await expect(error).toBeInTheDocument();
        await expect(error).toHaveTextContent('Password is required.');
        await expect(error).toHaveAttribute('data-slot', 'field-error');
    },
    render: () => (
        <FieldGroup>
            <Field data-invalid="true">
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <FieldContent>
                    <input id="password" type="password" />
                    <FieldError>Password is required.</FieldError>
                </FieldContent>
            </Field>
        </FieldGroup>
    ),
};

export const WithErrorArray: Story = {
    play: async function ({ canvas }) {
        const error = canvas.getByRole('alert');

        await expect(error).toBeInTheDocument();
        await expect(
            canvas.getByText('Must be at least 8 characters.'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('Must contain a number.'),
        ).toBeInTheDocument();
    },
    render: () => (
        <FieldGroup>
            <Field data-invalid="true">
                <FieldLabel htmlFor="pw">Password</FieldLabel>
                <FieldContent>
                    <input id="pw" type="password" />
                    <FieldError
                        errors={[
                            { message: 'Must be at least 8 characters.' },
                            { message: 'Must contain a number.' },
                        ]}
                    />
                </FieldContent>
            </Field>
        </FieldGroup>
    ),
};

export const SingleErrorFromArray: Story = {
    play: async function ({ canvas }) {
        const error = canvas.getByRole('alert');

        await expect(error).toHaveTextContent('Required.');
        await expect(error.querySelector('ul')).toBeNull();
    },
    render: () => (
        <FieldGroup>
            <Field data-invalid="true">
                <FieldLabel htmlFor="field">Field</FieldLabel>
                <FieldContent>
                    <input id="field" />
                    <FieldError errors={[{ message: 'Required.' }]} />
                </FieldContent>
            </Field>
        </FieldGroup>
    ),
};

export const NoErrors: Story = {
    play: async function ({ canvas }) {
        await expect(canvas.queryByRole('alert')).toBeNull();
    },
    render: () => (
        <FieldGroup>
            <Field>
                <FieldLabel htmlFor="ok">Field</FieldLabel>
                <FieldContent>
                    <input id="ok" />
                    <FieldError errors={[]} />
                </FieldContent>
            </Field>
        </FieldGroup>
    ),
};

export const WithFieldSet: Story = {
    play: async function ({ canvasElement }) {
        const fieldset = canvasElement.querySelector('[data-slot="field-set"]');

        await expect(fieldset).toBeInTheDocument();
        await expect(fieldset?.tagName).toBe('FIELDSET');

        const legend = canvasElement.querySelector(
            '[data-slot="field-legend"]',
        );
        await expect(legend).toBeInTheDocument();
        await expect(legend).toHaveTextContent('Account details');
        await expect(legend).toHaveAttribute('data-variant', 'legend');
    },
    render: () => (
        <FieldSet>
            <FieldLegend>Account details</FieldLegend>
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="first">First name</FieldLabel>
                    <input id="first" />
                </Field>
                <Field>
                    <FieldLabel htmlFor="last">Last name</FieldLabel>
                    <input id="last" />
                </Field>
            </FieldGroup>
        </FieldSet>
    ),
};

export const LegendLabelVariant: Story = {
    play: async function ({ canvasElement }) {
        const legend = canvasElement.querySelector(
            '[data-slot="field-legend"]',
        );

        await expect(legend).toHaveAttribute('data-variant', 'label');
    },
    render: () => (
        <FieldSet>
            <FieldLegend variant="label">Preferences</FieldLegend>
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="lang">Language</FieldLabel>
                    <input id="lang" />
                </Field>
            </FieldGroup>
        </FieldSet>
    ),
};

export const WithSeparator: Story = {
    play: async function ({ canvasElement }) {
        const separator = canvasElement.querySelector(
            '[data-slot="field-separator"]',
        );

        await expect(separator).toBeInTheDocument();
        await expect(separator).toHaveAttribute('data-content', 'false');
    },
    render: () => (
        <FieldGroup>
            <Field>
                <FieldLabel htmlFor="a">Field A</FieldLabel>
                <input id="a" />
            </Field>
            <FieldSeparator />
            <Field>
                <FieldLabel htmlFor="b">Field B</FieldLabel>
                <input id="b" />
            </Field>
        </FieldGroup>
    ),
};

export const SeparatorWithText: Story = {
    play: async function ({ canvasElement }) {
        const separator = canvasElement.querySelector(
            '[data-slot="field-separator"]',
        );

        await expect(separator).toHaveAttribute('data-content', 'true');

        const content = canvasElement.querySelector(
            '[data-slot="field-separator-content"]',
        );
        await expect(content).toBeInTheDocument();
        await expect(content).toHaveTextContent('or');
    },
    render: () => (
        <FieldGroup>
            <Field>
                <FieldLabel htmlFor="x">Email</FieldLabel>
                <input id="x" />
            </Field>
            <FieldSeparator>or</FieldSeparator>
            <Field>
                <FieldLabel htmlFor="y">Phone</FieldLabel>
                <input id="y" />
            </Field>
        </FieldGroup>
    ),
};

export const WithTitle: Story = {
    play: async function ({ canvas }) {
        await expect(
            canvas.getByText('Notification settings'),
        ).toBeInTheDocument();
        await expect(
            canvas.getByText('Choose how you want to be notified.'),
        ).toBeInTheDocument();
    },
    render: () => (
        <FieldGroup>
            <Field>
                <FieldTitle>Notification settings</FieldTitle>
                <FieldDescription>
                    Choose how you want to be notified.
                </FieldDescription>
            </Field>
        </FieldGroup>
    ),
};

export const DataSlots: Story = {
    play: async function ({ canvasElement }) {
        const slots = [
            'field-set',
            'field-legend',
            'field-group',
            'field',
            'field-label',
            'field-content',
            'field-description',
            'field-error',
            'field-separator',
            'field-separator-content',
        ];

        for (const slot of slots) {
            await expect(
                canvasElement.querySelector(`[data-slot="${slot}"]`),
            ).toBeInTheDocument();
        }
    },
    render: () => (
        <FieldSet>
            <FieldLegend>Legend</FieldLegend>
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="s">Label</FieldLabel>
                    <FieldContent>
                        <input id="s" />
                        <FieldDescription>Description</FieldDescription>
                        <FieldError>Error</FieldError>
                    </FieldContent>
                </Field>
                <FieldSeparator>text</FieldSeparator>
            </FieldGroup>
        </FieldSet>
    ),
};
