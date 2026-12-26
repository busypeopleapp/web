import { useMemo, useState } from 'react';

import {
    countLicences,
    filterLicences,
    type IListedLicence,
    type LicenceOrigin,
    mergeLicences,
} from '@busypeople/lib/licences/list';
import type { ILicence } from '@busypeople/lib/licences/types';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@busypeople/ui/components/collapsible';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ChevronDown, ChevronRight } from 'lucide-react';

/** A link to the source, for web addresses only. */
function sourceURL(source: string): string | undefined {
    return /^https?:\/\//.test(source) ? source : undefined;
}

/** What ships a package, as told to the user. */
function useOriginLabels(): Record<LicenceOrigin, string> {
    const { __p } = useI18N();
    return {
        desktop: __p('licenses', 'Desktop application'),
        server: __p('licenses', 'Server'),
        web: __p('licenses', 'Web application'),
    };
}

interface ILicenceItemProps {
    labels: Record<LicenceOrigin, string>;
    licence: IListedLicence;
}

function LicenceItem({ labels, licence }: ILicenceItemProps) {
    const { __ } = useI18N();
    const { modification, name, source, text, version } = licence;
    const url = sourceURL(source);
    return (
        <Collapsible asChild>
            <li className={cn('border-b', 'last:border-b-0')}>
                <CollapsibleTrigger
                    className={cn(
                        'flex',
                        'focus-visible:ring-2',
                        'focus-visible:ring-ring',
                        'gap-3',
                        'group',
                        'hover:bg-accent',
                        'items-center',
                        'outline-none',
                        'px-4',
                        'py-2.5',
                        'text-left',
                        'text-sm',
                        'w-full',
                    )}
                >
                    <ChevronRight
                        aria-hidden
                        className={cn(
                            'group-data-[state=open]:rotate-90',
                            'shrink-0',
                            'size-4',
                            'text-muted-foreground',
                            'transition-transform',
                        )}
                    />
                    <span
                        className={cn(
                            'flex',
                            'flex-1',
                            'flex-col',
                            'gap-x-3',
                            'gap-y-1.5',
                            'min-w-0',
                            'sm:flex-row',
                            'sm:items-center',
                        )}
                    >
                        <span
                            className={cn(
                                'flex-1',
                                'min-w-0',
                                'wrap-break-word',
                            )}
                        >
                            <span className={cn('font-medium')}>{name}</span>{' '}
                            <span className={cn('text-muted-foreground')}>
                                {version}
                            </span>
                        </span>
                        <span
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-1.5',
                                'sm:justify-end',
                            )}
                        >
                            {licence.origins.map((origin) => (
                                <Badge key={origin} variant="outline">
                                    {labels[origin]}
                                </Badge>
                            ))}
                            <Badge variant="secondary">{licence.licence}</Badge>
                        </span>
                    </span>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-3',
                            'pb-4',
                            'px-4',
                            'text-sm',
                        )}
                    >
                        {modification && <p>{modification}</p>}
                        {url && (
                            <a
                                className={cn(
                                    'break-all',
                                    'underline',
                                    'underline-offset-4',
                                )}
                                href={url}
                                rel="noreferrer"
                                target="_blank"
                            >
                                {url}
                            </a>
                        )}
                        <pre
                            aria-label={__('License of %s', name)}
                            className={cn(
                                'bg-muted',
                                'max-h-96',
                                'overflow-auto',
                                'p-3',
                                'rounded-md',
                                'text-xs',
                                'whitespace-pre-wrap',
                            )}
                            role="region"
                            tabIndex={0}
                        >
                            {text}
                        </pre>
                    </div>
                </CollapsibleContent>
            </li>
        </Collapsible>
    );
}

interface ILicenceSelectProps {
    /** The licences of the list, and how many packages have each. */
    choices: { count: number; id: string }[];
    onChange: (ids: string[]) => void;
    /** None: any licence. */
    value: string[];
}

/** Picks licences, several if wanted: the list stays open meanwhile. */
function LicenceSelect({ choices, onChange, value }: ILicenceSelectProps) {
    const { __, __n } = useI18N();
    let label = __('All licenses');
    if (value.length > 2) {
        label = __n('%d license', '%d licenses', value.length, value.length);
    } else if (value.length > 0) {
        label = value.join(', ');
    }
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    aria-label={__('Filter by license: %s', label)}
                    className={cn('font-normal', 'justify-between', 'sm:w-56')}
                    variant="outline"
                >
                    <span className={cn('truncate')}>{label}</span>
                    <ChevronDown
                        aria-hidden
                        className={cn('size-4', 'text-muted-foreground')}
                    />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                aria-label={__('Filter by license')}
                className={cn('flex', 'flex-col', 'gap-1', 'p-2', 'w-64')}
            >
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'max-h-72',
                        'overflow-y-auto',
                    )}
                >
                    {choices.map(({ count, id }) => (
                        <Label
                            className={cn(
                                'font-normal',
                                'hover:bg-accent',
                                'px-2',
                                'py-1.5',
                                'rounded-md',
                            )}
                            key={id}
                        >
                            <Checkbox
                                aria-label={id}
                                checked={value.includes(id)}
                                onCheckedChange={(checked) =>
                                    onChange(
                                        checked === true
                                            ? [...value, id]
                                            : value.filter((v) => v !== id),
                                    )
                                }
                            />
                            <span className={cn('flex-1')}>{id}</span>
                            <span className={cn('text-muted-foreground')}>
                                {count}
                            </span>
                        </Label>
                    ))}
                </div>
                <Button
                    disabled={value.length === 0}
                    size="sm"
                    variant="ghost"
                    onClick={() => onChange([])}
                >
                    {__('All licenses')}
                </Button>
            </PopoverContent>
        </Popover>
    );
}

/** The packages of one origin. */
export interface ILicenceSource {
    /** They could not be read. */
    failed?: boolean;
    /** Null while they load. */
    licences: ILicence[] | null;
    origin: LicenceOrigin;
}

export interface ILicenceListProps {
    /** One per origin, in the order of their checkboxes. */
    sources: ILicenceSource[];
}

/**
 * The third-party packages of the app and the server, in one list: a search
 * field, the licences to show, a checkbox per origin, then one row a package, labelled with what
 * ships it. A row opens on the licence's text (only then in the page: a list
 * holds megabytes of them). An origin that can't be read is told, the others
 * are listed.
 */
export function LicenceList({ sources }: ILicenceListProps) {
    const { __, __n, __p } = useI18N();
    const labels = useOriginLabels();
    const [query, setQuery] = useState('');
    const [ids, setIds] = useState<string[]>([]);
    const [hidden, setHidden] = useState<LicenceOrigin[]>([]);
    const merged = useMemo(
        () =>
            mergeLicences(
                sources.map(({ licences, origin }) => ({
                    licences: licences ?? [],
                    origin,
                })),
            ),
        [sources],
    );
    const choices = useMemo(() => countLicences(merged), [merged]);
    const found = useMemo(
        () =>
            filterLicences(merged, {
                ids,
                origins: sources
                    .map(({ origin }) => origin)
                    .filter((origin) => !hidden.includes(origin)),
                query,
            }),
        [hidden, ids, merged, query, sources],
    );

    if (sources.some(({ failed, licences }) => !failed && !licences)) {
        return (
            <div aria-busy className={cn('flex', 'flex-col', 'gap-2')}>
                <Skeleton className={cn('h-9')} />
                <Skeleton className={cn('h-40')} />
            </div>
        );
    }
    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            {sources
                .filter(({ failed }) => failed)
                .map(({ origin }) => (
                    <Alert key={origin} variant="destructive">
                        <AlertDescription>
                            {__(
                                'These licenses could not be loaded: %s.',
                                labels[origin],
                            )}
                        </AlertDescription>
                    </Alert>
                ))}
            <div className={cn('flex', 'flex-col', 'gap-2', 'sm:flex-row')}>
                <Input
                    aria-label={__('Search the packages')}
                    placeholder={__('Package or license')}
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                <LicenceSelect
                    choices={choices}
                    value={ids}
                    onChange={setIds}
                />
            </div>
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-x-5',
                    'gap-y-2',
                    'items-center',
                )}
            >
                <div
                    aria-label={__p('licenses', 'Included in')}
                    className={cn('flex', 'flex-wrap', 'gap-x-5', 'gap-y-2')}
                    role="group"
                >
                    {sources.map(({ origin }) => (
                        <Label className={cn('font-normal')} key={origin}>
                            <Checkbox
                                checked={!hidden.includes(origin)}
                                onCheckedChange={(checked) =>
                                    setHidden((now) =>
                                        checked === true
                                            ? now.filter((o) => o !== origin)
                                            : [...now, origin],
                                    )
                                }
                            />
                            {labels[origin]}
                        </Label>
                    ))}
                </div>
                <p
                    aria-live="polite"
                    className={cn(
                        'ml-auto',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {__n(
                        '%d package',
                        '%d packages',
                        found.length,
                        found.length,
                    )}
                </p>
            </div>
            {found.length > 0 && (
                <ul
                    aria-label={__('Packages')}
                    className={cn('border', 'overflow-hidden', 'rounded-lg')}
                >
                    {found.map((licence) => (
                        <LicenceItem
                            key={`${licence.name}@${licence.version}:${licence.origins.join()}`}
                            labels={labels}
                            licence={licence}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
