import * as React from 'react';

import {
    LABEL_NAME_MAX,
    LABEL_SHORT_MAX,
    labelNameLength,
    labelNameProblem,
    sameLabelName,
} from '@busypeople/lib/labels/names';
import { type IInputProps, Input } from '@busypeople/ui/components/input';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface ILabelNameInputProps extends Omit<IInputProps, 'onChange' | 'value'> {
    /**
     * The form already says what's wrong with it (on submit…): its own
     * check, as typed, is hidden.
     */
    formError?: boolean;
    onValueChange: (value: string) => void;
    /** A short name: 5 characters, empty allowed. */
    short?: boolean;
    /** Names taken in its scope (the other categories, or values): refused. */
    taken?: string[];
    value: string;
}

/**
 * A category's or value's name (or short name), checked as it's typed:
 * a counter (characters as the server counts them), what's wrong with it,
 * and a space typed becomes `-`.
 */
function LabelNameInput({
    className,
    formError = false,
    onValueChange,
    short = false,
    taken = [],
    value,
    ...props
}: ILabelNameInputProps) {
    const { __ } = useI18N();
    const hintId = React.useId();
    const countId = React.useId();
    const [spaced, setSpaced] = React.useState(false);
    const max = short ? LABEL_SHORT_MAX : LABEL_NAME_MAX;
    const length = labelNameLength(value);
    const problem =
        value.trim() === ''
            ? null
            : (labelNameProblem(value, { short }) ??
              (taken.some((t) => sameLabelName(t, value)) ? 'taken' : null));
    const messages = {
        char: __('Only letters, digits, - _ and . are allowed.'),
        empty: null,
        start: __('It starts with a letter or a digit.'),
        taken: short
            ? __('This short name is already used.')
            : __('This name is already used.'),
        'too-long': short
            ? __('At most 5 characters.')
            : __('At most 16 characters.'),
    } as const;
    const shown = !formError && problem ? messages[problem] : null;

    return (
        <div className={cn('flex', 'flex-col', 'gap-1', className)}>
            <div className={cn('items-center', 'relative')}>
                <Input
                    {...props}
                    aria-describedby={cn(
                        props['aria-describedby'],
                        hintId,
                        countId,
                    )}
                    aria-invalid={!!problem || props['aria-invalid']}
                    autoCapitalize="off"
                    autoComplete="off"
                    className={cn('font-mono', 'pr-14')}
                    spellCheck={false}
                    value={value}
                    onChange={(e) => {
                        const typed = e.target.value;
                        // No spaces in names: a dash instead.
                        const next = typed.replace(/\s/g, '-');
                        // Said once a space is turned, until emptied.
                        setSpaced(
                            (was) => next !== typed || (was && next !== ''),
                        );
                        onValueChange(next);
                    }}
                />
                <span
                    aria-hidden
                    className={cn(
                        '-translate-y-1/2',
                        'absolute',
                        'pointer-events-none',
                        'right-3',
                        'tabular-nums',
                        'text-muted-foreground',
                        'text-xs',
                        'top-1/2',

                        length > max && 'text-destructive',
                    )}
                >
                    {length}/{max}
                </span>
            </div>
            <p
                aria-live="polite"
                className={cn(
                    'min-h-4',
                    'text-xs',
                    shown ? 'text-destructive' : 'text-muted-foreground',
                )}
                id={hintId}
            >
                {shown ?? (spaced ? __('Spaces become -.') : null)}
            </p>
            {/* Read with the field, not announced on each key. */}
            <span className={cn('sr-only')} id={countId}>
                {__('%d of %d characters', length, max)}
            </span>
        </div>
    );
}

export { LabelNameInput };
