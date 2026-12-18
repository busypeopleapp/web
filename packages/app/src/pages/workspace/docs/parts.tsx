import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { NameDialog } from '@busypeople/app/pages/workspace/docs/name-dialog';
import { NewPageDialog } from '@busypeople/app/pages/workspace/docs/templates';
import {
    documentPath,
    folderPath,
    useDocs,
} from '@busypeople/app/pages/workspace/docs/use-docs';
import { describeError } from '@busypeople/lib/error/describe';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/** What was just moved to the trash, passed to the page shown next. */
export interface ITrashed {
    id: string;
    kind: 'document' | 'folder';
    name: string;
}

/** The navigation state after moving something to the trash. */
export interface ITrashedState {
    trashed?: ITrashed;
}

/** A folder or page that isn't there, or that the user can't see. */
export function NotFound({ kind }: { kind: 'document' | 'folder' }) {
    const { __ } = useI18N();
    return (
        <Alert>
            <AlertTitle>
                {kind === 'document'
                    ? __('Page not found')
                    : __('Folder not found')}
            </AlertTitle>
            <AlertDescription>
                <p>
                    {kind === 'document'
                        ? __(
                              "This page doesn't exist, or you don't have access to it.",
                          )
                        : __(
                              "This folder doesn't exist, or you don't have access to it.",
                          )}
                </p>
                <Link className={cn('underline')} to="/docs">
                    {__('All documents')}
                </Link>
            </AlertDescription>
        </Alert>
    );
}

/** Says what was just moved to the trash, with a way to bring it back. */
export function TrashedNotice() {
    const { __ } = useI18N();
    const location = useLocation();
    const navigate = useNavigate();
    const { refresh } = useDocs();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [failed, setFailed] = useState(false);
    const trashed = (location.state as ITrashedState | null)?.trashed;
    if (!trashed || !workspace) return null;

    const restore = async () => {
        setFailed(false);
        try {
            if (trashed.kind === 'document') {
                await api.documentsDocumentIdRestorePost(
                    workspace.id,
                    trashed.id,
                );
            } else {
                await api.documentsFoldersFolderIdRestorePost(
                    workspace.id,
                    trashed.id,
                );
            }
            refresh();
            navigate(
                trashed.kind === 'document'
                    ? documentPath(trashed.id)
                    : folderPath(trashed.id),
                { replace: true },
            );
        } catch (err) {
            getLogger(
                '@busypeople/app/pages/workspace/docs/parts:restore',
            ).debug('failed to restore', {
                id: trashed.id,
                ...describeError(err),
            });
            setFailed(true);
        }
    };

    return (
        <Alert className={cn('mb-4')} data-slot="docs-trashed">
            <AlertDescription
                className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}
            >
                <span className={cn('flex-1')}>
                    {failed
                        ? __('%s could not be restored.', trashed.name)
                        : __('%s moved to trash.', trashed.name)}
                </span>
                <Button size="sm" variant="outline" onClick={restore}>
                    {__('Restore')}
                </Button>
            </AlertDescription>
        </Alert>
    );
}

/** Asks before moving a folder or page to the trash. */
export function TrashDialog({
    kind,
    name,
    onConfirm,
    onOpenChange,
    open,
}: {
    kind: 'document' | 'folder';
    name: string;
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}) {
    const { __, __n } = useI18N();
    // How long the workspace keeps what's trashed.
    const days = useWorkspaceSettings().documents.trashRetentionDays;
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {__('Move %s to the trash?', name)}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {kind === 'document'
                            ? __n(
                                  'The page goes to the trash, where it can be restored for %d day.',
                                  'The page goes to the trash, where it can be restored for %d days.',
                                  days,
                                  days,
                              )
                            : __n(
                                  'The folder and everything in it go to the trash, where they can be restored for %d day.',
                                  'The folder and everything in it go to the trash, where they can be restored for %d days.',
                                  days,
                                  days,
                              )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{__('Cancel')}</AlertDialogCancel>
                    <AlertDialogAction onClick={onConfirm}>
                        {__('Move to trash')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

/** Creates a page or folder in a folder (null: at the root), then opens it. */
export function NewItemDialog({
    kind,
    onCreated,
    onOpenChange,
    open,
    parent,
}: {
    kind: 'document' | 'folder';
    /** Created: the tree to read again. */
    onCreated: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    parent: null | string;
}) {
    const { __ } = useI18N();
    const navigate = useNavigate();
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';

    // A page: blank or from a template.
    if (kind === 'document') {
        return open ? (
            <NewPageDialog
                parent={parent}
                onCreated={onCreated}
                onOpenChange={onOpenChange}
            />
        ) : null;
    }

    const create = async (name: string) => {
        const res = await api.documentsFoldersPost(workspaceId, {
            name,
            parent,
        });
        onCreated();
        navigate(folderPath(res.data.id));
    };

    return (
        <NameDialog
            conflict={__('A folder with this name is already there.')}
            failure={__('The folder could not be created.')}
            open={open}
            submitLabel={__('Create')}
            title={__('New folder')}
            onOpenChange={onOpenChange}
            onSave={create}
        />
    );
}
