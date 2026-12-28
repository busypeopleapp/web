import type * as React from 'react';

import {
    referenceState,
    type ReferenceKind,
} from '@busypeople/lib/documents/references';
import { HiddenReference } from '@busypeople/ui/components/hidden-reference';
import { TaskPopover } from '@busypeople/ui/components/task-popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useResolvedMemberName } from '@busypeople/ui/hooks/members/use-member';
import type { IResolvedByKind } from '@busypeople/ui/hooks/references/context';
import useReference, {
    useReferences,
} from '@busypeople/ui/hooks/references/use';
import { getIcon } from '@busypeople/ui/lib/icon';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Blocks,
    Archive,
    CalendarDays,
    Circle,
    CircleCheck,
    CircleUserRound,
    FileText,
    Folder,
    FolderKanban,
    Lock,
    type LucideIcon,
    MessageSquare,
    Paperclip,
    Trash2,
    UsersRound,
    X,
} from 'lucide-react';

interface IReferenceChipProps {
    className?: string;
    id: string;
    kind: ReferenceKind;
    /** Shown with a button to remove the reference (unlink…). */
    onRemove?: () => void;
    /** The remove button's label. */
    removeLabel?: string;
}

/** What a chip shows of an item. */
interface IChipContent {
    /** Shown dimmed: removed, archived, completed. */
    dimmed?: boolean;
    icon: LucideIcon;
    label: string;
    /** A state shown after the label (archived, in the trash…). */
    note?: string;
    noteIcon?: LucideIcon;
}

/**
 * An item a document refers to (a member, group, page, folder, task or
 * project), as a small chip: its name and a link to it, or "Restricted"
 * when the user can't see it, or "Deleted" (struck out) when it's gone.
 * Only what it is, for a reader outside the workspace.
 */
function ReferenceChip({
    className,
    id,
    kind,
    onRemove,
    removeLabel,
}: IReferenceChipProps) {
    const i18n = useI18N();
    const { __, __p } = i18n;
    const value = useReference(kind, id);
    const { hidden, href, linkComponent: LinkComponent } = useReferences();
    // A member: named as the workspace names them.
    const nameOf = useResolvedMemberName();
    if (hidden) return <HiddenReference kind={kind} />;
    const content = value ? chipContent(kind, value, i18n, nameOf) : null;
    const state = value ? referenceState(value) : null;
    const target =
        value && state !== 'deleted' && state !== 'restricted'
            ? href(kind, id, value)
            : null;

    const body = !value ? (
        <span className={cn('opacity-60')}>…</span>
    ) : state === 'restricted' ? (
        <>
            <Lock className={cn('shrink-0', 'size-3.5')} />
            <span>{__('Restricted')}</span>
        </>
    ) : state === 'deleted' && kind === 'member' ? (
        // No longer known (their data erased): a former member.
        <span className={cn('text-muted-foreground')}>
            {__('Former member')}
        </span>
    ) : state === 'deleted' ? (
        <span className={cn('line-through')}>
            {__p('reference', 'Deleted')}
        </span>
    ) : content ? (
        <>
            <content.icon className={cn('shrink-0', 'size-3.5')} />
            <span className={cn('truncate')}>{content.label}</span>
            {content.note && (
                <span
                    className={cn(
                        'flex',
                        'gap-0.5',
                        'items-center',
                        'opacity-70',
                        'shrink-0',
                    )}
                >
                    {content.noteIcon && (
                        <content.noteIcon className={cn('size-3')} />
                    )}
                    {content.note}
                </span>
            )}
        </>
    ) : null;

    return (
        <span
            aria-busy={!value}
            className={cn(
                'align-baseline',
                'bg-muted',
                'gap-1',
                'inline-flex',
                'items-center',
                'max-w-64',
                'px-2',
                'py-0.5',
                'rounded-full',
                'text-xs',

                (state === 'deleted' || state === 'restricted') &&
                    'text-muted-foreground',
                content?.dimmed && 'text-muted-foreground',
                onRemove && 'pr-1',
                className,
            )}
            data-kind={kind}
            data-slot="reference-chip"
            data-state={state ?? 'loading'}
        >
            {target &&
            kind === 'task' &&
            (value as IResolvedByKind['task']).number ? (
                // A task: its details at a glance, its page from there.
                <TaskPopover
                    href={target}
                    number={(value as IResolvedByKind['task']).number!}
                >
                    <button
                        className={cn(
                            'cursor-pointer',
                            'flex',
                            'gap-1',
                            'hover:underline',
                            'items-center',
                            'min-w-0',
                            'text-[color-mix(in_oklab,var(--color-primary)_35%,var(--color-foreground))]',
                        )}
                        type="button"
                    >
                        {body}
                    </button>
                </TaskPopover>
            ) : target && LinkComponent ? (
                <LinkComponent
                    className={cn(
                        'flex',
                        'gap-1',
                        'hover:underline',
                        'items-center',
                        'min-w-0',
                        // A light blue: a link, quietly.
                        'text-[color-mix(in_oklab,var(--color-primary)_35%,var(--color-foreground))]',
                    )}
                    href={target}
                >
                    {body}
                </LinkComponent>
            ) : (
                body
            )}
            {onRemove && (
                <button
                    aria-label={removeLabel ?? __('Remove')}
                    className={cn(
                        'hover:bg-background',
                        'p-0.5',
                        'rounded-full',
                        'shrink-0',
                    )}
                    type="button"
                    onClick={onRemove}
                >
                    <X className={cn('size-3')} />
                </button>
            )}
        </span>
    );
}

/** What a chip shows of a resolved item, by kind. */
function chipContent(
    kind: ReferenceKind,
    value: IResolvedByKind[ReferenceKind],
    { __, __p }: ReturnType<typeof useI18N>,
    nameOf: ReturnType<typeof useResolvedMemberName>,
): IChipContent {
    switch (kind) {
        case 'document': {
            const v = value as IResolvedByKind['document'];
            return {
                dimmed: !!v.trashed,
                icon: FileText,
                label: v.name || __('Untitled'),
                note: v.trashed ? __p('reference', 'In the trash') : undefined,
                noteIcon: v.trashed ? Trash2 : undefined,
            };
        }
        case 'folder': {
            const v = value as IResolvedByKind['folder'];
            return {
                dimmed: !!v.trashed,
                icon: v.system?.startsWith('integration')
                    ? Blocks
                    : v.system
                      ? FolderKanban
                      : Folder,
                label: v.name ?? '',
                note: v.trashed ? __p('reference', 'In the trash') : undefined,
                noteIcon: v.trashed ? Trash2 : undefined,
            };
        }
        case 'event': {
            const v = value as IResolvedByKind['event'];
            return {
                dimmed: !!v.cancelled,
                icon: CalendarDays,
                label: v.busy
                    ? __p('reference', 'Busy')
                    : v.title || __('Untitled event'),
                note: v.cancelled ? __p('reference', 'Cancelled') : undefined,
            };
        }
        case 'file': {
            const v = value as IResolvedByKind['file'];
            return { icon: Paperclip, label: v.name ?? '' };
        }
        case 'message': {
            const v = value as IResolvedByKind['message'];
            return {
                icon: MessageSquare,
                label: v.chat?.name || __('A message'),
            };
        }
        case 'group': {
            const v = value as IResolvedByKind['group'];
            return { icon: UsersRound, label: v.name ?? '' };
        }
        case 'member': {
            const v = value as IResolvedByKind['member'];
            return {
                dimmed: !!v.removed,
                icon: CircleUserRound,
                label: nameOf(v) || __('A member'),
                note: v.removed ? __p('reference', 'Removed') : undefined,
            };
        }
        case 'project': {
            const v = value as IResolvedByKind['project'];
            return {
                dimmed: !!v.archived,
                icon: getIcon({
                    default: FolderKanban,
                    lucide: v.lucide_icon,
                }) as LucideIcon,
                label: v.name ?? '',
                note: v.archived ? __('Archived') : undefined,
                noteIcon: v.archived ? Archive : undefined,
            };
        }
        case 'task': {
            const v = value as IResolvedByKind['task'];
            return {
                dimmed: !!v.completed || !!v.archived,
                icon: v.completed ? CircleCheck : Circle,
                label: `#${v.number ?? ''} ${v.name ?? ''}`.trim(),
                note: v.archived ? __('Archived') : undefined,
                noteIcon: v.archived ? Archive : undefined,
            };
        }
    }
}

export { ReferenceChip, type IReferenceChipProps };
