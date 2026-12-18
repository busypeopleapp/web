import { useState } from 'react';

import {
    STATUS_TONES,
    useStatusLabel,
} from '@busypeople/app/pages/workspace/docs/properties/labels';
import {
    DOCUMENT_STATUSES,
    type DocumentStatus,
    reviewState,
    todayUTC,
} from '@busypeople/lib/documents/properties';
import { Button } from '@busypeople/ui/components/button';
import { Calendar } from '@busypeople/ui/components/calendar';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { User, UserAvatar } from '@busypeople/ui/components/user';
import { WorkspaceUserPicker } from '@busypeople/ui/components/workspace-user-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Check,
    CircleDashed,
    ShieldAlert,
    ShieldCheck,
    UserPlus,
    X,
} from 'lucide-react';
import { DateTime } from 'luxon';

/** The look of a property's button: small, quiet until hovered. */
const PROPERTY_BUTTON = cn(
    'font-normal',
    'gap-1.5',
    'h-7',
    'px-2',
    'rounded-full',
    'text-xs',
);

/** A page's status: a pill, picked from a short list by those who edit. */
export function StatusField({
    canEdit,
    onChange,
    value,
}: {
    canEdit: boolean;
    onChange: (status: DocumentStatus | null) => void;
    value: DocumentStatus | null;
}) {
    const { __, __p } = useI18N();
    const label = useStatusLabel();
    const [open, setOpen] = useState(false);
    const pill = (
        <span
            className={cn(
                'font-medium',
                'gap-1.5',
                'inline-flex',
                'items-center',
                'px-2.5',
                'py-0.5',
                'rounded-full',
                'text-xs',

                value ? STATUS_TONES[value] : 'text-muted-foreground',
            )}
            data-slot="document-status"
            data-status={value ?? undefined}
        >
            {value ? (
                <span
                    aria-hidden
                    className={cn('bg-current', 'rounded-full', 'size-1.5')}
                />
            ) : (
                <CircleDashed className={cn('size-3.5')} />
            )}
            {value ? label(value) : __('Set a status')}
        </span>
    );
    if (!canEdit) return value ? pill : null;
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    aria-label={
                        value
                            ? __('Status: %s', label(value))
                            : __('Set a status')
                    }
                    className={cn(
                        'cursor-pointer',
                        'focus-visible:ring-2',
                        'hover:opacity-80',
                        'outline-none',
                        'ring-ring/50',
                        'rounded-full',
                    )}
                    type="button"
                >
                    {pill}
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('p-1', 'w-48')}>
                <ul aria-label={__p('document-property', 'Status')}>
                    {[...DOCUMENT_STATUSES, null].map((status) => (
                        <li key={status ?? 'none'}>
                            <button
                                aria-pressed={status === value}
                                className={cn(
                                    'cursor-pointer',
                                    'flex',
                                    'gap-2',
                                    'hover:bg-accent',
                                    'items-center',
                                    'px-2',
                                    'py-1.5',
                                    'rounded-sm',
                                    'text-left',
                                    'text-sm',
                                    'w-full',
                                )}
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    if (status !== value) onChange(status);
                                }}
                            >
                                {status ? (
                                    <span
                                        aria-hidden
                                        className={cn(
                                            'rounded-full',
                                            'size-2',
                                            STATUS_TONES[status],
                                            'bg-current',
                                        )}
                                    />
                                ) : (
                                    <span
                                        aria-hidden
                                        className={cn('size-2')}
                                    />
                                )}
                                <span className={cn('flex-1')}>
                                    {status ? label(status) : __('No status')}
                                </span>
                                {status === value && (
                                    <Check className={cn('size-4')} />
                                )}
                            </button>
                        </li>
                    ))}
                </ul>
            </PopoverContent>
        </Popover>
    );
}

/** A date `YYYY-MM-DD` as a local day, for the calendar. */
function toLocalDate(day: string): Date {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/**
 * When the page must be checked again: "Verified until <date>", or, once
 * the date has come (UTC), "Review due since <date>", in a warning tint.
 * Those who edit pick it on a calendar, or in some months from today.
 */
export function ReviewField({
    canEdit,
    onChange,
    value,
}: {
    canEdit: boolean;
    onChange: (date: null | string) => void;
    value: null | string;
}) {
    const { __, __n, locale } = useI18N();
    const [open, setOpen] = useState(false);
    const today = todayUTC();
    const state = reviewState(value, today);
    if (!canEdit && state === 'none') return null;

    const formatted = value
        ? DateTime.fromISO(value)
              .setLocale(locale?.luxonCode ?? 'en-US')
              .toLocaleString(DateTime.DATE_MED)
        : '';
    const text =
        state === 'verified'
            ? __('Verified until %s', formatted)
            : state === 'due'
              ? value === today
                  ? __('Review due today')
                  : __('Review due since %s', formatted)
              : __('Set a review date');
    const Icon = state === 'due' ? ShieldAlert : ShieldCheck;
    const content = (
        <>
            <Icon className={cn('size-3.5')} />
            {text}
        </>
    );
    const tone =
        state === 'due'
            ? cn('bg-destructive/10', 'dark:text-red-300', 'text-red-700')
            : state === 'verified'
              ? cn('text-foreground')
              : cn('text-muted-foreground');

    if (!canEdit) {
        return (
            <span
                className={cn(
                    'gap-1.5',
                    'inline-flex',
                    'items-center',
                    'px-2',
                    'py-0.5',
                    'rounded-full',
                    'text-xs',

                    tone,
                )}
                data-review={state}
                data-slot="document-review"
            >
                {content}
            </span>
        );
    }

    const pick = (date: DateTime) => {
        setOpen(false);
        const day = date.toISODate();
        if (day && day !== value) onChange(day);
    };
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    className={cn(PROPERTY_BUTTON, tone)}
                    data-review={state}
                    data-slot="document-review"
                    size="sm"
                    variant="ghost"
                >
                    {content}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('p-0', 'w-72')}>
                <p
                    className={cn(
                        'border-b',
                        'px-3',
                        'py-2',
                        'text-muted-foreground',
                        'text-xs',
                    )}
                >
                    {__(
                        'Its reviewers are told when the date comes, to check the page is still right.',
                    )}
                </p>
                <div
                    className={cn('flex', 'flex-wrap', 'gap-1', 'pt-3', 'px-3')}
                >
                    {[1, 3, 6, 12].map((months) => (
                        <Button
                            key={months}
                            size="xs"
                            variant="outline"
                            onClick={() =>
                                pick(DateTime.now().plus({ months }))
                            }
                        >
                            {months === 12
                                ? __('In a year')
                                : __n(
                                      'In %d month',
                                      'In %d months',
                                      months,
                                      months,
                                  )}
                        </Button>
                    ))}
                </div>
                <Calendar
                    className={cn('mx-auto', 'w-fit')}
                    defaultMonth={value ? toLocalDate(value) : undefined}
                    disabled={{ before: new Date() }}
                    mode="single"
                    selected={value ? toLocalDate(value) : undefined}
                    onSelect={(date) => date && pick(DateTime.fromJSDate(date))}
                />
                {value && (
                    <div className={cn('border-t', 'p-2')}>
                        <Button
                            className={cn('w-full')}
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                setOpen(false);
                                onChange(null);
                            }}
                        >
                            {__('Remove the review date')}
                        </Button>
                    </div>
                )}
            </PopoverContent>
        </Popover>
    );
}

/**
 * Who reviews the page: their avatars; those who edit add members (active
 * ones, up to 20) and remove them in a popover.
 */
export function ReviewersField({
    canEdit,
    onChange,
    value,
}: {
    canEdit: boolean;
    onChange: (reviewers: string[]) => void;
    value: string[];
}) {
    const { __, __n, __p } = useI18N();
    const { workspaces: workspacesApi } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    if (!canEdit && !value.length) return null;

    const avatars = value.length ? (
        <span className={cn('-space-x-1.5', 'flex')}>
            {value.slice(0, 5).map((id) => (
                <UserAvatar
                    api={workspacesApi}
                    className={cn('ring-2', 'ring-background')}
                    id={id}
                    key={id}
                    size="sm"
                    workspaceId={workspaceId}
                />
            ))}
            {value.length > 5 && (
                <span
                    className={cn(
                        'bg-muted',
                        'flex',
                        'items-center',
                        'justify-center',
                        'ring-2',
                        'ring-background',
                        'rounded-full',
                        'size-6',
                        'text-[10px]',
                    )}
                >
                    {`+${value.length - 5}`}
                </span>
            )}
        </span>
    ) : null;
    const label = value.length
        ? __n('%d reviewer', '%d reviewers', value.length, value.length)
        : __('Add reviewers');

    if (!canEdit) {
        return (
            <span
                aria-label={label}
                className={cn('flex', 'gap-1.5', 'items-center', 'text-xs')}
                data-slot="document-reviewers"
            >
                {avatars}
            </span>
        );
    }
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    aria-label={label}
                    className={cn(PROPERTY_BUTTON, 'text-muted-foreground')}
                    data-slot="document-reviewers"
                    size="sm"
                    variant="ghost"
                >
                    {avatars ?? (
                        <>
                            <UserPlus className={cn('size-3.5')} />
                            {label}
                        </>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className={cn('space-y-2', 'w-72')}>
                <p className={cn('font-medium', 'text-sm')}>
                    {__p('document-property', 'Reviewers')}
                </p>
                {value.length ? (
                    <ul className={cn('space-y-1')}>
                        {value.map((id) => (
                            <li
                                className={cn('flex', 'gap-2', 'items-center')}
                                key={id}
                            >
                                <UserAvatar
                                    api={workspacesApi}
                                    id={id}
                                    size="sm"
                                    workspaceId={workspaceId}
                                />
                                <User
                                    api={workspacesApi}
                                    className={cn(
                                        'flex-1',
                                        'min-w-0',
                                        'text-sm',
                                        'truncate',
                                    )}
                                    id={id}
                                    workspaceId={workspaceId}
                                />
                                <Button
                                    aria-label={__('Remove the reviewer')}
                                    size="icon-xs"
                                    variant="ghost"
                                    onClick={() =>
                                        onChange(value.filter((r) => r !== id))
                                    }
                                >
                                    <X />
                                </Button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className={cn('text-muted-foreground', 'text-xs')}>
                        {__(
                            'Reviewers are told when the page is due for review. Without any, its owners are.',
                        )}
                    </p>
                )}
                {value.length < 20 && (
                    <WorkspaceUserPicker
                        exclude={value}
                        kind="person"
                        placeholder={__('Add a reviewer…')}
                        onPicked={(member) =>
                            onChange([...value, member.user_id])
                        }
                    />
                )}
            </PopoverContent>
        </Popover>
    );
}
