import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { folderIcon } from '@busypeople/app/pages/workspace/docs/items';
import {
    ROOT_TARGET,
    targetSchema,
    type TargetValues,
} from '@busypeople/app/pages/workspace/docs/schema';
import { useFolderName } from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    hasAccess,
    holdsSystemFolders,
} from '@busypeople/lib/documents/access';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { DocumentsTreeOutput } from '@busypeople/server/client/api';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormField,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronRight, Library } from 'lucide-react';

/** A folder as the tree lists it. */
type TreeFolderItem = DocumentsTreeOutput['folders'][number];

interface IFolderPickerDialogProps {
    /** The root can be picked (a move, not a link). */
    allowRoot?: boolean;
    /** Shown on a 409 (a folder's name taken there…). */
    conflict?: string;
    description?: string;
    /** Folders that can't be picked: where it already is… */
    disabled?: ReadonlySet<string>;
    /** A folder left out with all it holds: the folder moved. */
    exclude?: string;
    /** Shown on any other failure. */
    failure: string;
    onOpenChange: (open: boolean) => void;
    /** Acts on the folder picked (null: the root); throws on failure. */
    onPick: (folderId: null | string) => Promise<void>;
    open: boolean;
    submitLabel: string;
    title: string;
}

/** Indent per level, in rem. */
const INDENT = 1;

/**
 * Picks a folder to move or link something to: the folders the user can
 * add to (edit, not archived), opened one level at a time.
 */
export function FolderPickerDialog({
    allowRoot = false,
    conflict,
    description,
    disabled,
    exclude,
    failure,
    onOpenChange,
    onPick,
    open,
    submitLabel,
    title,
}: IFolderPickerDialogProps) {
    const { __ } = useI18N();
    const form = useForm<TargetValues>({
        defaultValues: { target: '' },
        resolver: zodResolver(targetSchema),
    });
    const { reset } = form;

    useEffect(() => {
        if (open) reset({ target: '' });
    }, [open, reset]);

    const save = async (values: TargetValues) => {
        try {
            await onPick(values.target === ROOT_TARGET ? null : values.target);
            onOpenChange(false);
        } catch (err) {
            const handled = setServiceErrors(form, err, {
                ...(conflict
                    ? { conflict: { field: 'target', message: conflict } }
                    : {}),
            });
            if (!handled) form.setError('root', { message: failure });
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description && (
                        <DialogDescription>{description}</DialogDescription>
                    )}
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormField
                        control={form.control}
                        label={__('Folder')}
                        labelClassName={cn('sr-only')}
                        name="target"
                        required
                    >
                        {({ field, required }) => (
                            <div
                                aria-required={required}
                                className={cn(
                                    'border',
                                    'flex',
                                    'flex-col',
                                    'gap-0.5',
                                    'max-h-80',
                                    'overflow-y-auto',
                                    'p-1',
                                    'rounded-md',
                                    'text-sm',
                                )}
                                data-slot="docs-folder-picker"
                                role="listbox"
                            >
                                {allowRoot && (
                                    <PickerRow
                                        depth={0}
                                        icon={Library}
                                        label={__('Documents')}
                                        selected={field.value === ROOT_TARGET}
                                        onSelect={() =>
                                            field.onChange(ROOT_TARGET)
                                        }
                                    />
                                )}
                                {open && (
                                    <PickerLevel
                                        depth={allowRoot ? 1 : 0}
                                        disabled={disabled}
                                        exclude={exclude}
                                        parent={null}
                                        value={field.value}
                                        onSelect={field.onChange}
                                    />
                                )}
                            </div>
                        )}
                    </FormField>
                    <DialogFooter>
                        <FormSubmit>{submitLabel}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

interface IPickerLevelProps {
    depth: number;
    disabled?: ReadonlySet<string>;
    exclude?: string;
    onSelect: (folderId: string) => void;
    parent: null | string;
    value: string;
}

/** One folder's subfolders, each pickable when the user can add to it. */
function PickerLevel({
    depth,
    disabled,
    exclude,
    onSelect,
    parent,
    value,
}: IPickerLevelProps) {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const { data } = useAPIQuery(
        () => api.documentsTreeGet(workspaceId, parent),
        [api, parent, workspaceId],
        '@busypeople/app/pages/workspace/docs/folder-picker:level',
    );
    if (!data) {
        return (
            <div
                className={cn('py-1')}
                style={{ paddingLeft: `${depth * INDENT + 0.5}rem` }}
            >
                <Skeleton className={cn('h-4', 'w-32')} />
            </div>
        );
    }
    return (
        <>
            {data.folders
                .filter((f) => f.id !== exclude)
                .map((f) => (
                    <PickerFolder
                        depth={depth}
                        disabled={disabled}
                        exclude={exclude}
                        folder={f}
                        key={f.id}
                        value={value}
                        onSelect={onSelect}
                    />
                ))}
        </>
    );
}

/** A folder: its toggle, the folder to pick, then its subfolders. */
function PickerFolder({
    depth,
    disabled,
    exclude,
    folder,
    onSelect,
    value,
}: Omit<IPickerLevelProps, 'parent'> & {
    folder: TreeFolderItem;
}) {
    const { __ } = useI18N();
    const folderName = useFolderName();
    const [open, setOpen] = useState(false);
    const pickable =
        !folder.read_only &&
        !holdsSystemFolders(folder) &&
        hasAccess(folder.access, 'edit') &&
        !disabled?.has(folder.id);

    return (
        <>
            <PickerRow
                depth={depth}
                disabled={!pickable}
                icon={folderIcon(folder)}
                label={folderName(folder)}
                open={folder.has_children ? open : undefined}
                selected={value === folder.id}
                toggleLabel={open ? __('Close folder') : __('Open folder')}
                onSelect={() => onSelect(folder.id)}
                onToggle={() => setOpen((o) => !o)}
            />
            {open && (
                <PickerLevel
                    depth={depth + 1}
                    disabled={disabled}
                    exclude={exclude}
                    parent={folder.id}
                    value={value}
                    onSelect={onSelect}
                />
            )}
        </>
    );
}

/** A row of the picker: a toggle when it has subfolders, then the choice. */
function PickerRow({
    depth,
    disabled = false,
    icon: Icon,
    label,
    onSelect,
    onToggle,
    open,
    selected,
    toggleLabel,
}: {
    depth: number;
    disabled?: boolean;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    onSelect: () => void;
    onToggle?: () => void;
    /** Undefined: nothing to open. */
    open?: boolean;
    selected: boolean;
    toggleLabel?: string;
}) {
    return (
        <div
            className={cn('flex', 'gap-1', 'items-center')}
            style={{ paddingLeft: `${depth * INDENT}rem` }}
        >
            <button
                aria-label={toggleLabel}
                className={cn(
                    'hover:bg-muted',
                    'rounded-sm',
                    'shrink-0',
                    'size-6',

                    open === undefined && 'invisible',
                )}
                tabIndex={open === undefined ? -1 : 0}
                type="button"
                onClick={onToggle}
            >
                <ChevronRight
                    className={cn(
                        'mx-auto',
                        'size-3.5',
                        'transition-transform',
                        open && 'rotate-90',
                    )}
                />
            </button>
            <button
                aria-selected={selected}
                className={cn(
                    'aria-selected:bg-accent',
                    'aria-selected:font-medium',
                    'disabled:cursor-not-allowed',
                    'disabled:opacity-50',
                    'flex',
                    'flex-1',
                    'gap-2',
                    'hover:bg-accent',
                    'items-center',
                    'min-w-0',
                    'px-2',
                    'py-1.5',
                    'rounded-sm',
                    'text-left',
                )}
                disabled={disabled}
                role="option"
                type="button"
                onClick={onSelect}
            >
                <Icon
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                <span className={cn('truncate')}>{label}</span>
            </button>
        </div>
    );
}
