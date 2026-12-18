import * as React from 'react';

import { cn } from '@busypeople/ui/lib/utils';

interface ITextareaProps extends React.ComponentProps<'textarea'> {
    /**
     * Optional character limit. When set, the textarea's `maxLength` is
     * enforced and a small `current/max` counter is shown beneath it.
     */
    maxCharacters?: number;
    /**
     * Must be filled: said to assistive technologies (`aria-required`).
     * Not the browser's own check, which forms leave to their schema.
     */
    required?: boolean;
}

/**
 * A styled multi-line text input with auto-sizing via `field-sizing-content`.
 *
 * Supports focus, disabled, and invalid states. For labels, helper text,
 * and error messages, compose with {@link Field} components. Pass
 * `maxCharacters` to render a `current/max` character counter.
 */
function Textarea({
    className,
    defaultValue,
    maxCharacters,
    onChange,
    required,
    value,
    ...props
}: ITextareaProps) {
    const [internalValue, setInternalValue] = React.useState(() =>
        String(defaultValue ?? ''),
    );
    const isControlled = value !== undefined;
    const current = isControlled ? String(value ?? '') : internalValue;

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        if (!isControlled) {
            setInternalValue(e.target.value);
        }
        onChange?.(e);
    };

    const textarea = (
        <textarea
            aria-required={required || undefined}
            className={cn(
                'aria-invalid:border-destructive',
                'aria-invalid:ring-destructive/20',
                'bg-transparent',
                'border',
                'border-input',
                'dark:aria-invalid:ring-destructive/40',
                'dark:bg-input/30',
                'disabled:cursor-not-allowed',
                'disabled:opacity-50',
                'field-sizing-content',
                'flex',
                'focus-visible:border-ring',
                'focus-visible:ring-[3px]',
                'focus-visible:ring-ring/50',
                'md:text-sm',
                'min-h-16',
                'outline-none',
                'placeholder:text-muted-foreground',
                'px-3',
                'py-2',
                'rounded-md',
                'shadow-xs',
                'text-base',
                'transition-[color,box-shadow]',
                'w-full',

                className,
            )}
            data-slot="textarea"
            defaultValue={defaultValue}
            maxLength={maxCharacters}
            value={value}
            onChange={handleChange}
            {...props}
        />
    );

    if (maxCharacters === undefined) {
        return textarea;
    }

    return (
        <div className={cn('mb-5', 'relative')} data-slot="textarea-wrapper">
            {textarea}
            <div
                aria-live="polite"
                className={cn(
                    'absolute',
                    'left-0',
                    'mt-1',
                    'tabular-nums',
                    'text-muted-foreground',
                    'text-xs',
                    'top-full',
                )}
                data-slot="textarea-counter"
            >
                {current.length}/{maxCharacters}
            </div>
        </div>
    );
}

export { Textarea, type ITextareaProps };
