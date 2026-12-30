import { useForm } from 'react-hook-form';

import type { IZodErrorMapGettext } from '@busypeople/lib/form/zod-error-map';
import { createZodErrorMap } from '@busypeople/lib/form/zod-error-map';
import { DateTime } from '@busypeople/lib/time/types';
import {
    Form,
    FormCheckbox,
    FormDatePicker,
    FormInput,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormSwitch,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import * as z from 'zod';

// Untranslated gettext: replaces %d and %s in order.
const format = (msgID: string, vars: unknown[]): string => {
    let i = 0;
    return msgID.replace(/%[ds]/g, () => String(vars[i++]));
};

const schema = z.object({
    age: z.int().gte(18).nullable(),
    bio: z.string().max(10),
    email: z.email(),
    name: z.string().min(1),
    notify: z.boolean(),
    role: z.enum(['admin', 'member']),
    terms: z.boolean(),
});

type Values = z.infer<typeof schema>;

interface IDemoProps {
    onSubmit: (values: Values) => Promise<void> | void;
    rootError?: string;
}

function Demo({ onSubmit, rootError }: IDemoProps) {
    const form = useForm<Values>({
        defaultValues: {
            age: null,
            bio: '',
            email: '',
            name: '',
            notify: false,
            role: 'member',
            terms: false,
        },
        resolver: zodResolver(schema),
    });

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4', 'max-w-sm')}
            form={form}
            onSubmit={async (values) => {
                await onSubmit(values);
                if (rootError) {
                    form.setError('root', { message: rootError });
                }
            }}
        >
            <FormRootError />
            <FormInput
                control={form.control}
                countTo={10}
                label="Name"
                name="name"
                required
            />
            <FormInput
                control={form.control}
                label="Email"
                name="email"
                required
                type="email"
            />
            <FormInput
                control={form.control}
                description="Leave empty if you'd rather not say."
                label="Age"
                name="age"
                type="number"
            />
            <FormTextarea control={form.control} label="Bio" name="bio" />
            <FormSelect
                control={form.control}
                label="Role"
                name="role"
                options={[
                    { label: 'Admin', value: 'admin' },
                    { label: 'Member', value: 'member' },
                ]}
            />
            <FormSwitch
                control={form.control}
                label="Notify me"
                name="notify"
            />
            <FormCheckbox
                control={form.control}
                label="I accept the terms"
                name="terms"
            />
            <FormSubmit>Save</FormSubmit>
        </Form>
    );
}

const meta: Meta<typeof Demo> = {
    args: { onSubmit: fn() },
    // The I18NProvider installs this error map in the app; untranslated here.
    beforeEach: () => {
        z.config({
            localeError: createZodErrorMap({
                _: (msgID: string, ...vars: unknown[]) => format(msgID, vars),
                GetN: (
                    msgID: string,
                    msgIDPlural: string,
                    n: number,
                    ...vars: unknown[]
                ) => format(n === 1 ? msgID : msgIDPlural, vars),
            } as IZodErrorMapGettext),
        });
    },
    component: Demo,
    tags: ['autodocs'],
    title: 'UI/Form',
};

export default meta;
type Story = StoryObj<typeof Demo>;

/** Required fields: an asterisk after their label, and `aria-required`. */
export const MarksRequiredFields: Story = {
    play: async function ({ canvas }) {
        const name = canvas.getByLabelText('Name');
        await expect(name).toHaveAttribute('aria-required', 'true');
        const nameLabel = canvas.getByText('Name');
        await expect(nameLabel).toHaveAttribute('data-required', 'true');
        await expect(getComputedStyle(nameLabel, '::after').content).toBe(
            '"*"',
        );
        const bio = canvas.getByLabelText('Bio');
        await expect(bio).not.toHaveAttribute('aria-required', 'true');
        await expect(canvas.getByText('Bio')).not.toHaveAttribute(
            'data-required',
        );
    },
};

export const ShowsValidationErrors: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.type(canvas.getByLabelText('Email'), 'not-an-email');
        await userEvent.type(canvas.getByLabelText('Age'), '12');
        await userEvent.type(canvas.getByLabelText('Bio'), 'far too long');
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));

        await expect(
            await canvas.findByText('This field is required.'),
        ).toBeVisible();
        await expect(
            canvas.getByText('Enter a valid email address.'),
        ).toBeVisible();
        await expect(
            canvas.getByText('Must be greater than or equal to 18.'),
        ).toBeVisible();
        await expect(
            canvas.getByText('Must be at most 10 characters.'),
        ).toBeVisible();
        await expect(canvas.getByLabelText('Name')).toHaveAttribute(
            'aria-invalid',
            'true',
        );
        await expect(args.onSubmit).not.toHaveBeenCalled();
    },
};

export const SubmitsValues: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        await userEvent.type(canvas.getByLabelText('Name'), 'Ada');
        await userEvent.type(canvas.getByLabelText('Email'), 'ada@example.com');
        await userEvent.type(canvas.getByLabelText('Age'), '36');
        await userEvent.type(canvas.getByLabelText('Bio'), 'Engineer');
        await userEvent.click(canvas.getByLabelText('Role'));
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            await body.findByRole('option', { name: 'Admin' }),
        );
        // Radix blocks pointer events on the page while the list is open.
        await waitFor(() =>
            expect(canvasElement.ownerDocument.body).not.toHaveStyle({
                pointerEvents: 'none',
            }),
        );
        await userEvent.click(canvas.getByLabelText('Notify me'));
        await userEvent.click(canvas.getByLabelText('I accept the terms'));
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));

        await waitFor(() =>
            expect(args.onSubmit).toHaveBeenCalledWith({
                age: 36,
                bio: 'Engineer',
                email: 'ada@example.com',
                name: 'Ada',
                notify: true,
                role: 'admin',
                terms: true,
            }),
        );
    },
};

export const EmptyNumberIsNull: Story = {
    play: async ({ args, canvas }) => {
        await userEvent.type(canvas.getByLabelText('Name'), 'Ada');
        await userEvent.type(canvas.getByLabelText('Email'), 'ada@example.com');
        await userEvent.type(canvas.getByLabelText('Age'), '36');
        await userEvent.clear(canvas.getByLabelText('Age'));
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));

        await waitFor(() =>
            expect(args.onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ age: null }),
            ),
        );
    },
};

export const ShowsRootError: Story = {
    args: { rootError: 'The server rejected the request.' },
    play: async ({ canvas }) => {
        await userEvent.type(canvas.getByLabelText('Name'), 'Ada');
        await userEvent.type(canvas.getByLabelText('Email'), 'ada@example.com');
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));

        await expect(await canvas.findByRole('alert')).toHaveTextContent(
            'The server rejected the request.',
        );
    },
};

export const DisablesSubmitWhileSubmitting: Story = {
    args: {
        onSubmit: fn(
            () => new Promise<void>((resolve) => setTimeout(resolve, 300)),
        ),
    },
    play: async ({ canvas }) => {
        await userEvent.type(canvas.getByLabelText('Name'), 'Ada');
        await userEvent.type(canvas.getByLabelText('Email'), 'ada@example.com');
        const submit = canvas.getByRole('button', { name: 'Save' });
        await userEvent.click(submit);

        await waitFor(() => expect(submit).toBeDisabled());
        await waitFor(() => expect(submit).toBeEnabled());
    },
};

const extrasSchema = z.object({
    dueDate: z.custom<DateTime>((v) => DateTime.isDateTime(v)).nullable(),
    slug: z.string(),
});

type ExtrasValues = z.infer<typeof extrasSchema>;

/** A read-only slug (`controlDisabled`) and a clearable date. */
function Extras({
    onSubmit,
}: {
    onSubmit: (values: unknown) => Promise<void> | void;
}) {
    const form = useForm<ExtrasValues>({
        defaultValues: {
            dueDate: DateTime.fromISO('2026-03-14'),
            slug: 'ada',
        },
        resolver: zodResolver(extrasSchema),
    });
    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4', 'max-w-sm')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormInput
                control={form.control}
                controlDisabled
                label="Slug"
                name="slug"
            />
            <FormDatePicker
                clearLabel="Clear date"
                control={form.control}
                label="Due date"
                name="dueDate"
            />
            <FormSubmit>Save</FormSubmit>
        </Form>
    );
}

export const ControlDisabledKeepsValue: Story = {
    play: async ({ args, canvas }) => {
        await expect(canvas.getByLabelText('Slug')).toBeDisabled();
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));

        await waitFor(() =>
            expect(args.onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ slug: 'ada' }),
                expect.anything(),
            ),
        );
    },
    render: (args) => (
        <Extras onSubmit={args.onSubmit as (values: unknown) => void} />
    ),
};

export const ClearsDate: Story = {
    play: async ({ args, canvas }) => {
        await expect(canvas.getByLabelText('Due date')).toHaveTextContent(
            '2026',
        );
        await userEvent.click(
            canvas.getByRole('button', { name: 'Clear date' }),
        );
        await expect(
            canvas.queryByRole('button', { name: 'Clear date' }),
        ).not.toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button', { name: 'Save' }));

        await waitFor(() =>
            expect(args.onSubmit).toHaveBeenCalledWith(
                { dueDate: null, slug: 'ada' },
                expect.anything(),
            ),
        );
    },
    render: (args) => (
        <Extras onSubmit={args.onSubmit as (values: unknown) => void} />
    ),
};

/** A text's characters are counted, past the limit too: an emoji is one. */
export const CountsCharacters: Story = {
    play: async ({ canvas }) => {
        const name = canvas.getByRole('textbox', { name: 'Name' });
        await expect(name).toHaveAccessibleDescription('0 / 10 characters');
        await userEvent.type(name, 'Ann 🎉');
        await expect(name).toHaveAccessibleDescription('5 / 10 characters');
        await userEvent.type(name, ' and Bob');
        await expect(canvas.getByText('13 / 10 characters')).toHaveClass(
            'text-destructive',
        );
    },
};
