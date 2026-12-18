import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { FolderPickerDialog } from '@busypeople/app/pages/workspace/docs/folder-picker';
import {
    projectSchema,
    type ProjectValues,
} from '@busypeople/app/pages/workspace/docs/schema';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { projectsByName } from '@busypeople/lib/projects/groups';
import type { DocumentsDocumentDetailsOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';

interface IPageLinksProps {
    /** May link it into folders and unlink them. */
    canEdit: boolean;
    /** May link it to projects and unlink them. */
    canManage: boolean;
    document: DocumentsDocumentDetailsOutput;
    onChanged: () => void;
}

/**
 * Where else a page shows: the folders it's linked into besides its home,
 * and the projects it's linked to; each added and removed by those allowed.
 */
export function PageLinks({
    canEdit,
    canManage,
    document,
    onChanged,
}: IPageLinksProps) {
    const { __ } = useI18N();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { get } = useReferences();
    const { getLogger } = useLogger();
    const [dialog, setDialog] = useState<'folder' | 'project' | null>(null);
    const [error, setError] = useState<null | string>(null);
    const workspaceId = workspace?.id ?? '';

    if (!canEdit && !document.folders.length && !document.projects.length) {
        return null;
    }

    const unlink = async (kind: 'folder' | 'project', id: string) => {
        setError(null);
        try {
            if (kind === 'folder') {
                await api.documentsDocumentIdFoldersFolderIdDelete(
                    workspaceId,
                    document.id,
                    id,
                );
            } else {
                await api.documentsDocumentIdProjectsProjectDelete(
                    workspaceId,
                    document.id,
                    id,
                );
            }
            onChanged();
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/docs/page-links').debug(
                'failed to unlink',
                { documentId: document.id, id, kind, ...describeError(err) },
            );
            setError(__('The link could not be removed.'));
        }
    };

    const linkedFolders = new Set([
        ...document.folders,
        ...(document.folder ? [document.folder] : []),
    ]);

    return (
        <section
            aria-label={__('Links')}
            className={cn('flex', 'flex-col', 'gap-1')}
            data-slot="docs-page-links"
        >
            <h2
                className={cn(
                    'font-medium',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {__('Linked to')}
            </h2>
            <div
                className={cn(
                    'flex',
                    'flex-wrap',
                    'gap-1.5',
                    'items-center',
                    'text-sm',
                )}
            >
                {document.folders
                    .filter((id) => {
                        // A linked project's own folder: shown as the project.
                        const project = get('folder', id)?.project;
                        return !project || !document.projects.includes(project);
                    })
                    .map((id) => (
                        <ReferenceChip
                            id={id}
                            key={id}
                            kind="folder"
                            removeLabel={__('Unlink')}
                            onRemove={
                                canEdit ? () => unlink('folder', id) : undefined
                            }
                        />
                    ))}
                {document.projects.map((id) => (
                    <ReferenceChip
                        id={id}
                        key={id}
                        kind="project"
                        removeLabel={__('Unlink')}
                        onRemove={
                            canManage ? () => unlink('project', id) : undefined
                        }
                    />
                ))}
                {canEdit && (
                    <Button
                        className={cn('text-muted-foreground')}
                        size="xs"
                        variant="ghost"
                        onClick={() => setDialog('folder')}
                    >
                        <Plus />
                        {__('Link to a folder')}
                    </Button>
                )}
                {canManage && (
                    <Button
                        className={cn('text-muted-foreground')}
                        size="xs"
                        variant="ghost"
                        onClick={() => setDialog('project')}
                    >
                        <Plus />
                        {__('Link to a project')}
                    </Button>
                )}
            </div>
            {error && (
                <span className={cn('text-destructive', 'text-xs')}>
                    {error}
                </span>
            )}

            <FolderPickerDialog
                description={__(
                    'The page also shows in that folder; it stays in its own.',
                )}
                disabled={linkedFolders}
                failure={__('The page could not be linked to this folder.')}
                open={dialog === 'folder'}
                submitLabel={__('Link')}
                title={__('Link to a folder')}
                onOpenChange={(open) => !open && setDialog(null)}
                onPick={async (folderId) => {
                    if (!folderId) return;
                    await api.documentsDocumentIdFoldersFolderIdPut(
                        workspaceId,
                        document.id,
                        folderId,
                    );
                    onChanged();
                }}
            />
            <LinkProjectDialog
                document={document}
                open={dialog === 'project'}
                onChanged={onChanged}
                onOpenChange={(open) => !open && setDialog(null)}
            />
        </section>
    );
}

/** Links a page to one of the user's projects: its members can view it. */
function LinkProjectDialog({
    document,
    onChanged,
    onOpenChange,
    open,
}: {
    document: DocumentsDocumentDetailsOutput;
    onChanged: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}) {
    const { __, locale } = useI18N();
    const { documents: api, projects: projectsAPI } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const form = useForm<ProjectValues>({
        defaultValues: { project: '' },
        resolver: zodResolver(projectSchema),
    });
    const { reset } = form;
    const { data } = useAPIQuery(
        () =>
            open
                ? projectsAPI.projectsMyGet(workspaceId)
                : Promise.resolve({ data: null }),
        [open, projectsAPI, workspaceId],
        '@busypeople/app/pages/workspace/docs/page-links:projects',
    );

    useEffect(() => {
        if (open) reset({ project: '' });
    }, [open, reset]);

    const linked = new Set(document.projects);
    const options = projectsByName(data?.list ?? [], locale.luxonCode)
        .filter((p) => !p.archived_at && !linked.has(p.id))
        .map((p) => ({ label: p.name, value: p.id }));

    const save = async (values: ProjectValues) => {
        try {
            await api.documentsDocumentIdProjectsProjectPut(
                workspaceId,
                document.id,
                values.project,
            );
            onChanged();
            onOpenChange(false);
        } catch (err) {
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __(
                        'The page could not be linked to this project.',
                    ),
                });
            }
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={cn('sm:max-w-md')}>
                <DialogHeader>
                    <DialogTitle>{__('Link to a project')}</DialogTitle>
                </DialogHeader>
                <Form
                    className={cn('flex', 'flex-col', 'gap-4')}
                    form={form}
                    onSubmit={save}
                >
                    <FormRootError />
                    <FormSelect
                        control={form.control}
                        description={__(
                            "The project's members can view the page, and find it in the project's documents.",
                        )}
                        label={__('Project')}
                        name="project"
                        options={options}
                        placeholder={
                            options.length
                                ? __('Pick a project…')
                                : __('No other project')
                        }
                        required
                    />
                    <DialogFooter>
                        <FormSubmit>{__('Link')}</FormSubmit>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
