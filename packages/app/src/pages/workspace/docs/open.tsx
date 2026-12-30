import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router';

import { findDescriptionOwner } from '@busypeople/app/pages/workspace/docs/owner';
import { documentPath } from '@busypeople/app/pages/workspace/docs/use-docs';
import {
    projectPath,
    taskPath,
    taskShortPath,
} from '@busypeople/app/pages/workspace/projects/project-tab';
import { describeError } from '@busypeople/lib/error/describe';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

type Outcome =
    | { kind: 'comment' }
    | { kind: 'failed' }
    | { kind: 'gone' }
    | { kind: 'go'; to: string }
    | { kind: 'orphan'; project: null | string };

/**
 * Opens a document where it's shown (`/docs/:documentId/open`): a page
 * itself, a task's or milestone's description in its task or milestone, a
 * comment in its page or task, at its thread. The hash (a block to show) is
 * kept, but a comment's: its page or task doesn't hold that block.
 */
const OpenDocument = () => {
    const { __ } = useI18N();
    const { documentId = '' } = useParams<{ documentId: string }>();
    const { hash } = useLocation();
    const { documents: docsApi, projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [outcome, setOutcome] = useState<null | Outcome>(null);

    useEffect(() => {
        if (!workspaceId || !documentId) return;
        let cancelled = false;
        setOutcome(null);
        const open = async (): Promise<Outcome> => {
            const resolved = await docsApi.documentsResolvePost(workspaceId, {
                references: [{ id: documentId, kind: 'document' }],
            });
            const doc = resolved.data.documents[documentId];
            if (!doc || doc.deleted || doc.restricted) return { kind: 'gone' };
            if (!doc.profile || doc.profile === 'page') {
                return { kind: 'go', to: documentPath(documentId) };
            }
            if (doc.profile === 'comment') {
                const { document, task, thread = '' } = doc.comment ?? {};
                const at = `?thread=${encodeURIComponent(thread)}`;
                if (document) {
                    return { kind: 'go', to: `${documentPath(document)}${at}` };
                }
                if (!task) return { kind: 'comment' };
                const owner = await docsApi.documentsResolvePost(workspaceId, {
                    references: [{ id: task, kind: 'task' }],
                });
                const number = owner.data.tasks[task]?.number;
                return number
                    ? { kind: 'go', to: `${taskShortPath(number)}${at}` }
                    : { kind: 'comment' };
            }
            const project = doc.project ?? null;
            if (!project) return { kind: 'orphan', project: null };
            const [slugRes, owner] = await Promise.all([
                projectsApi.projectsIdGet(workspaceId, project),
                findDescriptionOwner(
                    {
                        milestones: () =>
                            projectsApi
                                .projectsIdMilestonesGet(workspaceId, project)
                                .then((r) => r.data.list),
                        tasks: (range, name) =>
                            listProjectTasks(
                                projectsApi,
                                workspaceId,
                                project,
                                {
                                    // Archived and completed ones too.
                                    archived: true,
                                    completed: true,
                                    name,
                                    range,
                                },
                            ),
                    },
                    documentId,
                    doc.profile,
                    doc.name,
                ),
            ]);
            const slug = slugRes.data.slug;
            if (!owner) return { kind: 'orphan', project: projectPath(slug) };
            return {
                kind: 'go',
                to:
                    owner.kind === 'task'
                        ? taskPath(slug, owner.number)
                        : projectPath(slug, `milestones/${owner.id}`),
            };
        };
        open()
            .then((next) => {
                if (!cancelled) setOutcome(next);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger('@busypeople/app/pages/workspace/docs/open').debug(
                    'failed to find where the document is shown',
                    { documentId, error: describeError(err) },
                );
                setOutcome({ kind: 'failed' });
            });
        return () => {
            cancelled = true;
        };
    }, [docsApi, documentId, getLogger, projectsApi, workspaceId]);

    if (outcome?.kind === 'go') {
        return (
            <Navigate
                replace
                to={
                    outcome.to.includes('?thread=')
                        ? outcome.to
                        : `${outcome.to}${hash}`
                }
            />
        );
    }
    if (!outcome) {
        return <Skeleton className={cn('h-40', 'w-full')} />;
    }
    return (
        <Alert className={cn('max-w-xl')} variant="destructive">
            <AlertTitle>{__('This document can’t be opened')}</AlertTitle>
            <AlertDescription>
                {outcome.kind === 'gone'
                    ? __('It was deleted, or you no longer have access to it.')
                    : outcome.kind === 'orphan'
                      ? __('The task or milestone it describes wasn’t found.')
                      : outcome.kind === 'comment'
                        ? __(
                              'The page or the task this comment is on wasn’t found.',
                          )
                        : __('It could not be loaded. Try again later.')}
                {outcome.kind === 'orphan' && outcome.project && (
                    <Link
                        className={cn('block', 'mt-2', 'underline')}
                        to={outcome.project}
                    >
                        {__('Open the project')}
                    </Link>
                )}
            </AlertDescription>
        </Alert>
    );
};

export default OpenDocument;
