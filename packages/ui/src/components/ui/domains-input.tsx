import * as React from 'react';

import {
    addDomains,
    joinDomains,
    MAX_DOMAINS,
    parseDomains,
    splitDomains,
} from '@busypeople/lib/domains/list';
import { Badge } from '@busypeople/ui/components/badge';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';

interface IDomainsInputProps {
    'aria-label'?: string;
    className?: string;
    disabled?: boolean;
    /** The id of the text field, for its label. */
    id?: string;
    invalid?: boolean;
    /**
     * The most domains the list takes.
     *
     * @defaultValue 100
     */
    max?: number;
    /** The new value: the domains joined with commas, `""` for none. */
    onChange: (value: string) => void;
    /** The domains, joined with commas (a `format: "domains"` setting). */
    value: string;
}

/**
 * A list of domain names, edited as chips: one per domain, added with
 * Enter, a comma or a paste (several at once), or when the field loses
 * focus; removed with its button, or Backspace in the empty field for the
 * last one. Its value is the domains joined with commas.
 */
function DomainsInput({
    'aria-label': ariaLabel,
    className,
    disabled = false,
    id,
    invalid = false,
    max = MAX_DOMAINS,
    onChange,
    value,
}: IDomainsInputProps) {
    const { __ } = useI18N();
    const [draft, setDraft] = React.useState('');
    const domains = React.useMemo(() => parseDomains(value), [value]);
    const full = domains.length >= max;

    const set = (next: string[]) => onChange(joinDomains(next));
    const add = (text: string) => {
        const added = splitDomains(text);
        if (added.length) set(addDomains(domains, added, max));
        setDraft('');
    };

    return (
        <div
            aria-disabled={disabled || undefined}
            aria-invalid={invalid || undefined}
            className={cn(
                'aria-disabled:cursor-not-allowed',
                'aria-disabled:opacity-50',
                'aria-invalid:border-destructive',
                'aria-invalid:ring-destructive/20',
                'bg-transparent',
                'border',
                'border-input',
                'dark:aria-invalid:ring-destructive/40',
                'dark:bg-input/30',
                'flex',
                'flex-wrap',
                'focus-within:border-ring',
                'focus-within:ring-[3px]',
                'focus-within:ring-ring/50',
                'gap-1.5',
                'items-center',
                'min-h-9',
                'px-2',
                'py-1.5',
                'rounded-md',
                'shadow-xs',
                'transition-[color,box-shadow]',
                'w-full',

                className,
            )}
            data-slot="domains-input"
        >
            {domains.length > 0 && (
                <ul aria-label={__('Domains')} className={cn('contents')}>
                    {domains.map((domain) => (
                        <li className={cn('contents')} key={domain}>
                            <Badge
                                className={cn('font-mono', 'gap-0.5', 'pe-0.5')}
                                variant="secondary"
                            >
                                {domain}
                                {!disabled && (
                                    <button
                                        aria-label={__('Remove %s', domain)}
                                        className={cn(
                                            'cursor-pointer',
                                            'focus-visible:outline-2',
                                            'focus-visible:outline-ring',
                                            'hover:bg-foreground/10',
                                            'p-0.5',
                                            'rounded-full',
                                        )}
                                        type="button"
                                        onClick={() =>
                                            set(
                                                domains.filter(
                                                    (d) => d !== domain,
                                                ),
                                            )
                                        }
                                    >
                                        <X className={cn('size-3')} />
                                    </button>
                                )}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
            {!disabled && !full && (
                <input
                    aria-label={ariaLabel}
                    autoCapitalize="none"
                    autoComplete="off"
                    className={cn(
                        'bg-transparent',
                        'flex-1',
                        'md:text-sm',
                        'min-w-32',
                        'outline-none',
                        'placeholder:text-muted-foreground',
                        'px-1',
                        'text-base',
                    )}
                    enterKeyHint="enter"
                    id={id}
                    inputMode="url"
                    placeholder={
                        domains.length ? __('Add a domain') : 'example.com'
                    }
                    spellCheck={false}
                    value={draft}
                    onBlur={() => add(draft)}
                    onChange={(e) => {
                        const text = e.target.value;
                        // A comma ends a domain: added at once.
                        if (/[,;]/.test(text)) add(text);
                        else setDraft(text);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            // Adds the domain, without submitting the form.
                            if (draft.trim()) {
                                e.preventDefault();
                                add(draft);
                            }
                        } else if (
                            e.key === 'Backspace' &&
                            draft === '' &&
                            domains.length
                        ) {
                            e.preventDefault();
                            set(domains.slice(0, -1));
                        }
                    }}
                    onPaste={(e) => {
                        e.preventDefault();
                        add(draft + e.clipboardData.getData('text'));
                    }}
                />
            )}
            {!disabled && full && (
                <span
                    className={cn('px-1', 'text-muted-foreground', 'text-xs')}
                >
                    {__('At most %d domains.', max)}
                </span>
            )}
            {disabled && !domains.length && (
                <span
                    className={cn(
                        'italic',
                        'px-1',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {__('Every domain')}
                </span>
            )}
        </div>
    );
}

export { DomainsInput, type IDomainsInputProps };
