import * as React from 'react';

import {
    chipsLabelFilter,
    type ILabelTerm,
    labelFilterChipsOf,
    LabelFilterError,
    type LabelFilterErrorCode,
    parseLabelFilter,
    printLabelFilter,
    stringIndex,
} from '@busypeople/lib/labels/filter';
import type { ILabelFilterServerError } from '@busypeople/lib/labels/server-error';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import { Button } from '@busypeople/ui/components/button';
import { LabelFilterBuilder } from '@busypeople/ui/components/label-filter-builder';
import { LabelFilterInput } from '@busypeople/ui/components/label-filter-input';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** What's wrong with an expression, or null when it reads. */
function problemOf(text: string): LabelFilterError | null {
    try {
        parseLabelFilter(text);
        return null;
    } catch (err) {
        return err instanceof LabelFilterError ? err : null;
    }
}

interface ILabelFilterProps {
    /** The scope's categories with their values, by priority. */
    categories: ILabelCategoryValues[];
    className?: string;
    /** A new expression to filter on ('' for none). */
    onChange: (expression: string) => void;
    /** The server refused `value`: said under it, and marked in text. */
    serverError?: ILabelFilterServerError | null;
    /** The expression filtered on (from the URL…); '' for none. */
    value: string;
}

/**
 * Filtering on labels: the builder (chips, all to be met) by default, or
 * the expression as text for `or`, `not` and parentheses. The builder's
 * chips apply as they change; text applies on Enter or "Apply". Text goes
 * back to the builder only when chips can say it (terms joined by `and`).
 */
function LabelFilter({
    categories,
    className,
    onChange,
    serverError,
    value,
}: ILabelFilterProps) {
    const { __ } = useI18N();
    const errorId = React.useId();
    const [mode, setMode] = React.useState<'builder' | 'text'>(() =>
        labelFilterChipsOf(value) ? 'builder' : 'text',
    );
    // Chips kept here: one being filled isn't in the expression yet.
    const [chips, setChips] = React.useState<ILabelTerm[]>(
        () => labelFilterChipsOf(value) ?? [],
    );
    const [text, setText] = React.useState(value);
    // A new expression from outside (back, forward…): shown as it is.
    const [seen, setSeen] = React.useState(value);
    if (seen !== value) {
        setSeen(value);
        setText(value);
        const next = labelFilterChipsOf(value);
        if (next) setChips(next);
        else setMode('text');
    }

    const messages: Record<LabelFilterErrorCode, string> = {
        end: __('The filter stops too soon.'),
        list: __('A list holds 1 to 50 values.'),
        name: __(
            'A name is 1 to 16 letters, digits, - _ or ., starting with a letter or digit.',
        ),
        'too-complex': __('A filter holds at most 50 terms.'),
        'too-deep': __('Parentheses go at most 10 levels deep.'),
        'too-long': __('A filter is at most 1,000 characters.'),
        unexpected: __('Something here doesn’t belong.'),
    };
    const problem = mode === 'text' ? problemOf(text) : null;
    // The server's error, while the text shown is the one it refused.
    const refused =
        serverError && !problem && text.trim().normalize('NFC') === value
            ? serverError
            : null;
    const errorAt =
        refused?.offset === undefined
            ? undefined
            : stringIndex(value, refused.offset);
    const textChips =
        mode === 'text' && !problem ? labelFilterChipsOf(text) : null;

    const changeChips = (next: ILabelTerm[]) => {
        setChips(next);
        const expression = printLabelFilter(chipsLabelFilter(next));
        setText(expression);
        setSeen(expression);
        if (expression !== value) onChange(expression);
    };
    const apply = () => {
        if (problem) return;
        const expression = text.trim().normalize('NFC');
        setSeen(expression);
        if (expression !== value) onChange(expression);
    };

    return (
        <div
            className={cn('flex', 'flex-col', 'gap-2', className)}
            data-slot="label-filter"
        >
            <div className={cn('flex', 'flex-wrap', 'gap-2', 'items-start')}>
                {mode === 'builder' ? (
                    <LabelFilterBuilder
                        categories={categories}
                        chips={chips}
                        className={cn('flex-1')}
                        onChange={changeChips}
                    />
                ) : (
                    <>
                        <LabelFilterInput
                            aria-label={__('Label filter')}
                            categories={categories}
                            className={cn('flex-1', 'min-w-60')}
                            describedBy={
                                problem || refused ? errorId : undefined
                            }
                            errorAt={errorAt}
                            placeholder="priority::high and area::[api, web]"
                            value={text}
                            onApply={apply}
                            onChange={(next) => setText(next.normalize('NFC'))}
                        />
                        <Button
                            disabled={!!problem || text.trim() === value}
                            size="sm"
                            type="button"
                            variant="secondary"
                            onClick={apply}
                        >
                            {__('Apply')}
                        </Button>
                    </>
                )}
                {mode === 'builder' ? (
                    <Button
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            setText(printLabelFilter(chipsLabelFilter(chips)));
                            setMode('text');
                        }}
                    >
                        {__('Edit as text')}
                    </Button>
                ) : (
                    <Button
                        disabled={!textChips}
                        size="sm"
                        title={
                            textChips
                                ? undefined
                                : __(
                                      'Only conditions joined by “and” fit the builder.',
                                  )
                        }
                        type="button"
                        variant="ghost"
                        onClick={() => {
                            if (!textChips) return;
                            setChips(textChips);
                            apply();
                            setMode('builder');
                        }}
                    >
                        {__('Use the builder')}
                    </Button>
                )}
            </div>
            {(problem || refused) && (
                <p
                    className={cn('text-destructive', 'text-sm')}
                    id={errorId}
                    role="alert"
                >
                    {problem ? messages[problem.code] : refused?.message}
                </p>
            )}
        </div>
    );
}

export { LabelFilter };
