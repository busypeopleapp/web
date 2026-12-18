import { type KeyboardEvent, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { Marked } from '@busypeople/app/pages/workspace/docs/marked';
import {
    newPageSchema,
    type NewPageValues,
} from '@busypeople/app/pages/workspace/docs/schema';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { type IMatchPart, matchWords } from '@busypeople/lib/strings/match';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Input } from '@busypeople/ui/components/input';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { FileText, LayoutTemplate, type LucideIcon } from 'lucide-react';

/** Templates from which a filter box shows. */
const FILTER_FROM = 8;

interface IStartOption {
    icon: LucideIcon;
    /** The template; '': a blank page. */
    id: string;
    label: string;
    /** The page's name it suggests. */
    name: string;
}

/**
 * What a new page starts from, as radios: blank first, then the templates,
 * filtered (case and accents aside) once there are many. The arrow keys
 * move the choice, from the filter box too, Enter then creates the page.
 */
function StartPicker({
    onPick,
    options,
    value,
}: {
    onPick: (option: IStartOption) => void;
    options: IStartOption[];
    value: string;
}) {
    const { __ } = useI18N();
    const [filter, setFilter] = useState('');
    const radios = useRef(new Map<string, HTMLButtonElement>());
    const filterable = options.length - 1 >= FILTER_FROM;

    // Blank always; the templates matching the filter, marked.
    const shown = options.flatMap((o) => {
        const parts: IMatchPart[] | null =
            o.id && filterable
                ? matchWords(o.label, filter)
                : [{ match: false, text: o.label }];
        return parts ? [{ ...o, parts }] : [];
    });
    const current = Math.max(
        0,
        shown.findIndex((o) => o.id === value),
    );

    const move = (step: number, focus: boolean) => {
        const next = shown[(current + step + shown.length) % shown.length];
        if (!next) return;
        onPick(next);
        const radio = radios.current.get(next.id);
        if (focus) radio?.focus();
        else radio?.scrollIntoView({ block: 'nearest' });
    };

    /** Up and down move the choice; left and right too, but not in the box. */
    const keys = (event: KeyboardEvent, onRadio: boolean) => {
        const steps: Record<string, number> = onRadio
            ? { ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1 }
            : { ArrowDown: 1, ArrowUp: -1 };
        const step = steps[event.key];
        if (!step) return;
        event.preventDefault();
        move(step, onRadio);
    };

    return (
        <div className={cn('flex', 'flex-col', 'gap-2')}>
            {filterable && (
                <Input
                    aria-label={__('Find a template')}
                    placeholder={__('Find a template')}
                    type="search"
                    value={filter}
                    onChange={(event) => {
                        const text = event.target.value;
                        setFilter(text);
                        // The best match picked, so Enter creates from it.
                        const first = options.find(
                            (o) => o.id && matchWords(o.label, text),
                        );
                        const blank = options[0];
                        const pick = text.trim() ? (first ?? blank) : blank;
                        if (pick) onPick(pick);
                    }}
                    onKeyDown={(event) => keys(event, false)}
                />
            )}
            <ul
                aria-label={__('Templates')}
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-1',
                    'max-h-64',
                    'overflow-y-auto',
                )}
                role="radiogroup"
            >
                {shown.map((o, index) => {
                    const picked = index === current;
                    const Icon = o.icon;
                    return (
                        <li key={o.id || 'blank'}>
                            <button
                                aria-checked={picked}
                                className={cn(
                                    'border',
                                    'flex',
                                    'gap-2',
                                    'hover:bg-accent',
                                    'items-center',
                                    'px-3',
                                    'py-2',
                                    'rounded-md',
                                    'text-left',
                                    'text-sm',
                                    'w-full',

                                    picked && 'border-primary',
                                    picked && 'bg-accent',
                                )}
                                ref={(node) => {
                                    if (node) radios.current.set(o.id, node);
                                    else radios.current.delete(o.id);
                                }}
                                role="radio"
                                tabIndex={picked ? 0 : -1}
                                type="button"
                                onClick={() => onPick(o)}
                                onKeyDown={(event) => keys(event, true)}
                            >
                                <Icon
                                    aria-hidden
                                    className={cn(
                                        'shrink-0',
                                        'size-4',
                                        'text-muted-foreground',
                                    )}
                                />
                                <span className={cn('truncate')}>
                                    <Marked parts={o.parts} />
                                </span>
                            </button>
                        </li>
                    );
                })}
                {filterable && shown.length === 1 && (
                    <li
                        className={cn(
                            'px-3',
                            'py-2',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        {__('No template matches.')}
                    </li>
                )}
            </ul>
        </div>
    );
}

/**
 * A new page: its name, and what it starts from, blank or one of the
 * templates the user sees (its name too, until one is typed). From a
 * template, it starts with its content, its properties and labels left out.
 */
export function NewPageDialog({
    onCreated,
    onOpenChange,
    parent,
}: {
    /** Created: the tree to read again. */
    onCreated: () => void;
    onOpenChange: (open: boolean) => void;
    /** Its folder; null: the root. */
    parent: null | string;
}) {
    const { __, __p } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const workspaceId = workspace?.id ?? '';
    // Templates off in the workspace (its plan): blank pages only.
    const { documents: settings } = useWorkspaceSettings();
    const templates = useAPIQuery(
        () =>
            settings.templates
                ? api.documentsTemplatesGet(workspaceId)
                : Promise.resolve({ data: { list: [] } }),
        [api, settings.templates, workspaceId],
        '@busypeople/app/pages/workspace/docs/templates:list',
    );
    const form = useForm<NewPageValues>({
        defaultValues: { name: '', template: '' },
        resolver: zodResolver(newPageSchema),
    });

    const create = async (values: NewPageValues) => {
        try {
            const res = await api.documentsPost(workspaceId, {
                folder: parent,
                name: values.name.trim(),
                template: values.template || undefined,
            });
            onCreated();
            onOpenChange(false);
            void navigate(documentPath(res.data.id));
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/docs/templates').debug(
                'failed to create from a template',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The page could not be created.'),
                });
            }
        }
    };

    const list = templates.data?.list ?? [];
    // Blank first, then the templates.
    const options: IStartOption[] = [
        { icon: FileText, id: '', label: __('Blank page'), name: '' },
        ...list.map((t) => ({
            icon: LayoutTemplate,
            id: t.id,
            label: t.name || __('Untitled'),
            name: t.name,
        })),
    ];

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-lg')}>
                <DialogHeader>
                    <DialogTitle>{__('New page')}</DialogTitle>
                    <DialogDescription className={cn('sr-only')}>
                        {__(
                            'Its name, and whether it starts blank or from a template.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={create}
                >
                    <FormRootError />
                    <FormInput
                        control={form.control}
                        label={__('Name')}
                        name="name"
                        required
                    />
                    {settings.templates && (
                        <FormField
                            control={form.control}
                            description={__(
                                'From a template, it starts with its content; properties and labels aren’t copied. Any page becomes a template from its “⋯” menu.',
                            )}
                            label={__p('page', 'Starts from')}
                            name="template"
                        >
                            {({ field }) =>
                                templates.loading && !templates.data ? (
                                    <Skeleton
                                        className={cn('h-20', 'w-full')}
                                    />
                                ) : (
                                    <StartPicker
                                        options={options}
                                        value={field.value}
                                        onPick={(o) => {
                                            field.onChange(o.id);
                                            // Its name, until one is typed.
                                            if (
                                                !form.getFieldState('name')
                                                    .isDirty ||
                                                !form.getValues('name').trim()
                                            ) {
                                                form.setValue('name', o.name);
                                            }
                                        }}
                                    />
                                )
                            }
                        </FormField>
                    )}
                    <FormSubmit>{__('Create')}</FormSubmit>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
