import * as React from 'react';

import { matchWords } from '@busypeople/lib/strings/match';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, ChevronDownIcon, FolderKanban, Search } from 'lucide-react';

interface IProjectPickerProps {
    /** The trigger's id, for a label's `htmlFor`. */
    id?: string;
    invalid?: boolean;
    /** Called with the id of the project picked. */
    onValueChange: (value: string) => void;
    /** The projects to pick from, in the order shown. */
    projects: readonly { id: string; name: string }[];
    ref?: React.Ref<HTMLButtonElement>;
    /** The id of the project picked; empty: none yet. */
    value: string;
}

/**
 * Picks a project by typing part of its name, case and accents aside. The
 * arrow keys move through the matches, Enter picks one.
 */
function ProjectPicker({
    id,
    invalid,
    onValueChange,
    projects,
    ref,
    value,
}: IProjectPickerProps) {
    const { __ } = useI18N();
    const listId = React.useId();
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [active, setActive] = React.useState(0);
    const list = React.useRef<HTMLUListElement>(null);

    const matches = projects.filter((p) => matchWords(p.name, query));
    const selected = projects.find((p) => p.id === value);

    // The active match stays in view.
    React.useEffect(() => {
        list.current
            ?.querySelector('[data-active="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ active]);

    const search = (text: string) => {
        setQuery(text);
        setActive(0);
    };

    const toggle = (next: boolean) => {
        setOpen(next);
        search('');
    };

    const pick = (project: string) => {
        onValueChange(project);
        toggle(false);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.max(0, Math.min(i + 1, matches.length - 1)));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const project = matches[active];
            if (project) pick(project.id);
        }
    };

    return (
        // Modal: its list scrolls inside a dialog too.
        <Popover modal open={open} onOpenChange={toggle}>
            <PopoverTrigger
                aria-invalid={invalid || undefined}
                className={cn(
                    'aria-invalid:border-destructive',
                    'aria-invalid:ring-destructive/20',
                    'bg-transparent',
                    'border',
                    'border-input',
                    'flex',
                    'focus-visible:border-ring',
                    'focus-visible:ring-[3px]',
                    'focus-visible:ring-ring/50',
                    'gap-2',
                    'h-9',
                    'items-center',
                    'outline-none',
                    'px-3',
                    'py-2',
                    'rounded-md',
                    'shadow-xs',
                    'text-sm',
                    'w-full',
                )}
                data-slot="project-picker-trigger"
                id={id}
                ref={ref}
                type="button"
            >
                <FolderKanban
                    className={cn('opacity-50', 'shrink-0', 'size-4')}
                />
                <span
                    className={cn(
                        'min-w-0',
                        'truncate',

                        !selected && 'text-muted-foreground',
                    )}
                >
                    {selected?.name ?? __('Pick a project…')}
                </span>
                <ChevronDownIcon
                    className={cn(
                        'ml-auto',
                        'opacity-50',
                        'shrink-0',
                        'size-4',
                    )}
                />
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn('p-0', 'w-(--radix-popover-trigger-width)')}
                data-slot="project-picker-content"
            >
                <div className={cn('flex', 'flex-col', 'gap-2', 'p-2')}>
                    <div className={cn('relative')}>
                        <Search
                            className={cn(
                                '-translate-y-1/2',
                                'absolute',
                                'left-2',
                                'opacity-50',
                                'pointer-events-none',
                                'size-4',
                                'top-1/2',
                            )}
                        />
                        <Input
                            aria-activedescendant={
                                matches[active]
                                    ? `${listId}-${active}`
                                    : undefined
                            }
                            aria-controls={listId}
                            aria-expanded
                            aria-label={__('Search projects')}
                            autoComplete="off"
                            className={cn('pl-8')}
                            role="combobox"
                            value={query}
                            onChange={(e) => search(e.target.value)}
                            onKeyDown={onKeyDown}
                        />
                    </div>
                    {matches.length === 0 ? (
                        <p
                            className={cn(
                                'p-4',
                                'text-center',
                                'text-muted-foreground',
                                'text-sm',
                            )}
                            role="status"
                        >
                            {__('No project found.')}
                        </p>
                    ) : (
                        <ul
                            aria-label={__('Projects')}
                            className={cn('max-h-60', 'overflow-y-auto')}
                            id={listId}
                            ref={list}
                            role="listbox"
                        >
                            {matches.map((project, index) => (
                                <li
                                    aria-selected={project.id === value}
                                    className={cn(
                                        'cursor-default',
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'px-2',
                                        'py-1.5',
                                        'rounded-sm',
                                        'text-sm',

                                        index === active &&
                                            'bg-accent text-accent-foreground',
                                    )}
                                    data-active={index === active}
                                    id={`${listId}-${index}`}
                                    key={project.id}
                                    role="option"
                                    onClick={() => pick(project.id)}
                                    onMouseMove={() => setActive(index)}
                                >
                                    <span className={cn('flex-1', 'truncate')}>
                                        <Highlight
                                            query={query}
                                            text={project.name}
                                            words
                                        />
                                    </span>
                                    {project.id === value && (
                                        <Check
                                            className={cn('shrink-0', 'size-4')}
                                        />
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}

export { ProjectPicker };
