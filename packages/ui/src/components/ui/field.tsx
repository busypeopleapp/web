import { useMemo } from 'react';

import { Label } from '@busypeople/ui/components/label';
import { Separator } from '@busypeople/ui/components/separator';
import { cn } from '@busypeople/ui/lib/utils';

import { cva, type VariantProps } from 'class-variance-authority';

/**
 * A semantic `<fieldset>` wrapper that groups related {@link Field}
 * components with consistent vertical spacing.
 */
function FieldSet({ className, ...props }: React.ComponentProps<'fieldset'>) {
    return (
        <fieldset
            className={cn(
                'flex',
                'flex-col',
                'gap-6',
                'has-[>[data-slot=checkbox-group]]:gap-3',
                'has-[>[data-slot=radio-group]]:gap-3',

                className,
            )}
            data-slot="field-set"
            {...props}
        />
    );
}

/**
 * A styled `<legend>` for a {@link FieldSet}.
 *
 * The `variant` prop controls the text size: `'legend'` renders at base
 * size, `'label'` renders smaller to match form labels.
 *
 * @defaultValue variant — `'legend'`
 */
function FieldLegend({
    className,
    variant = 'legend',
    ...props
}: React.ComponentProps<'legend'> & { variant?: 'legend' | 'label' }) {
    return (
        <legend
            className={cn(
                'data-[variant=label]:text-sm',
                'data-[variant=legend]:text-base',
                'font-medium',
                'mb-3',

                className,
            )}
            data-slot="field-legend"
            data-variant={variant}
            {...props}
        />
    );
}

/**
 * A container that stacks {@link Field} components vertically with
 * consistent spacing, acting as a responsive container query scope.
 */
function FieldGroup({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                '*:data-[slot=field-group]:gap-4',
                '@container/field-group',
                'data-[slot=checkbox-group]:gap-3',
                'flex',
                'flex-col',
                'gap-7',
                'group/field-group',
                'w-full',

                className,
            )}
            data-slot="field-group"
            {...props}
        />
    );
}

const fieldVariants = cva(
    'group/field flex w-full gap-3 data-[invalid=true]:text-destructive',
    {
        defaultVariants: {
            orientation: 'vertical',
        },
        variants: {
            orientation: {
                horizontal: [
                    'flex-row items-center',
                    '*:data-[slot=field-label]:flex-auto',
                    'has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px',
                ],
                responsive: [
                    'flex-col *:w-full [&>.sr-only]:w-auto @md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto',
                    '@md/field-group:*:data-[slot=field-label]:flex-auto',
                    '@md/field-group:has-[>[data-slot=field-content]]:items-start @md/field-group:has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px',
                ],
                vertical: ['flex-col *:w-full [&>.sr-only]:w-auto'],
            },
        },
    },
);

/**
 * A single form field container with orientation variants.
 *
 * Supports `'vertical'`, `'horizontal'`, and `'responsive'` layouts
 * via the `orientation` prop. The responsive variant switches from
 * vertical to horizontal at the `@md` container breakpoint.
 *
 * @defaultValue orientation — `'vertical'`
 */
function Field({
    className,
    orientation = 'vertical',
    ...props
}: React.ComponentProps<'div'> & VariantProps<typeof fieldVariants>) {
    return (
        <div
            className={cn(fieldVariants({ orientation }), className)}
            data-orientation={orientation}
            data-slot="field"
            role="group"
            {...props}
        />
    );
}

/**
 * A wrapper for the control and supporting text inside a {@link Field},
 * providing vertical spacing between the input and its description or
 * error message.
 */
function FieldContent({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'flex-1',
                'flex-col',
                'gap-1.5',
                'group/field-content',
                'leading-snug',

                className,
            )}
            data-slot="field-content"
            {...props}
        />
    );
}

/**
 * A styled {@link Label} for a {@link Field}.
 *
 * Automatically adjusts its layout when wrapping a nested field
 * (e.g. a bordered radio/checkbox card) and visually responds to
 * the field's disabled or checked state.
 */
function FieldLabel({
    className,
    ...props
}: React.ComponentProps<typeof Label>) {
    return (
        <Label
            className={cn(
                '*:data-[slot=field]:p-4',
                'dark:has-data-[state=checked]:bg-primary/10',
                'flex',
                'gap-2',
                'group-data-[disabled=true]/field:opacity-50',
                'group/field-label',
                'has-[>[data-slot=field]]:border',
                'has-[>[data-slot=field]]:flex-col',
                'has-[>[data-slot=field]]:rounded-md',
                'has-[>[data-slot=field]]:w-full',
                'has-data-[state=checked]:bg-primary/5',
                'has-data-[state=checked]:border-primary',
                'leading-snug',
                'peer/field-label',
                'w-fit',

                className,
            )}
            data-slot="field-label"
            {...props}
        />
    );
}

/**
 * A non-interactive title element for a {@link Field}, styled like a
 * label but rendered as a `<div>` (for use when no `htmlFor` is needed).
 */
function FieldTitle({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            className={cn(
                'flex',
                'font-medium',
                'gap-2',
                'group-data-[disabled=true]/field:opacity-50',
                'items-center',
                'leading-snug',
                'text-sm',
                'w-fit',

                className,
            )}
            data-slot="field-label"
            {...props}
        />
    );
}

/**
 * Helper text rendered below a field's control, typically providing
 * usage guidance. Links inside the description are automatically
 * underlined.
 */
function FieldDescription({ className, ...props }: React.ComponentProps<'p'>) {
    return (
        <p
            className={cn(
                '[&>a:hover]:text-primary',
                '[&>a]:underline',
                '[&>a]:underline-offset-4',
                '[[data-variant=legend]+&]:-mt-1.5',
                'font-normal',
                'group-has-data-[orientation=horizontal]/field:text-balance',
                'last:mt-0',
                'leading-normal',
                'nth-last-2:-mt-1',
                'text-muted-foreground',
                'text-sm',

                className,
            )}
            data-slot="field-description"
            {...props}
        />
    );
}

/**
 * A horizontal divider between fields, optionally displaying centered
 * text content (e.g. "or") over the line.
 */
function FieldSeparator({
    children,
    className,
    ...props
}: React.ComponentProps<'div'> & {
    children?: React.ReactNode;
}) {
    return (
        <div
            className={cn(
                '-my-2',
                'group-data-[variant=outline]/field-group:-mb-2',
                'h-5',
                'relative',
                'text-sm',

                className,
            )}
            data-content={!!children}
            data-slot="field-separator"
            {...props}
        >
            <Separator className={cn('absolute', 'inset-0', 'top-1/2')} />
            {children && (
                <span
                    className={cn(
                        'bg-background',
                        'block',
                        'mx-auto',
                        'px-2',
                        'relative',
                        'text-muted-foreground',
                        'w-fit',
                    )}
                    data-slot="field-separator-content"
                >
                    {children}
                </span>
            )}
        </div>
    );
}

/**
 * Displays validation error messages for a {@link Field}.
 *
 * Accepts either `children` for custom content or an `errors` array
 * of objects with optional `message` strings. When multiple unique
 * errors are present they render as a bulleted list; a single error
 * renders as plain text. Renders nothing when there are no errors.
 */
function FieldError({
    children,
    className,
    errors,
    ...props
}: React.ComponentProps<'div'> & {
    errors?: Array<{ message?: string } | undefined>;
}) {
    const content = useMemo(() => {
        if (children) {
            return children;
        }

        if (!errors?.length) {
            return null;
        }

        const uniqueErrors = [
            ...new Map(errors.map((error) => [error?.message, error])).values(),
        ];

        if (uniqueErrors?.length == 1) {
            return uniqueErrors[0]?.message;
        }

        return (
            <ul
                className={cn('flex', 'flex-col', 'gap-1', 'list-disc', 'ml-4')}
            >
                {uniqueErrors.map(
                    (error, index) =>
                        error?.message && <li key={index}>{error.message}</li>,
                )}
            </ul>
        );
    }, [children, errors]);

    if (!content) {
        return null;
    }

    return (
        <div
            className={cn(
                'text-destructive',
                'text-sm',
                'font-normal',
                className,
            )}
            data-slot="field-error"
            role="alert"
            {...props}
        >
            {content}
        </div>
    );
}

export {
    Field,
    FieldLabel,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLegend,
    FieldSeparator,
    FieldSet,
    FieldContent,
    FieldTitle,
};
