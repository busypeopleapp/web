import { useEffect, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';

import { taskPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { parseTaskRef } from '@busypeople/app/pages/workspace/projects/tasks/task-ref';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Short task URL (`/tasks/:taskNumber`): finds the task from its number,
 * unique in the workspace, then its project, and redirects to the task page.
 * An unknown task goes to the project list.
 */
const GoToTask = () => {
    const { __ } = useI18N();
    const { taskNumber } = useParams<{ taskNumber: string }>();
    // Kept on the way: what the link leads to in the task (`?thread=`).
    const { hash, search } = useLocation();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const ref = parseTaskRef(taskNumber);
    const number = ref?.kind === 'number' ? ref.number : null;

    const [target, setTarget] = useState<string | null>(null);
    const [error, setError] = useState<'failed' | 'not-found' | null>(null);

    useEffect(() => {
        if (!workspace || number === null) return;
        let cancelled = false;
        setTarget(null);
        setError(null);
        projectsApi
            .projectsTasksByNumberNumberGet(workspace.id, number)
            .then((task) =>
                projectsApi
                    .projectsIdGet(workspace.id, task.data.project)
                    .then((project) => {
                        if (!cancelled) {
                            setTarget(
                                taskPath(project.data.slug, task.data.number),
                            );
                        }
                    }),
            )
            .catch((err: unknown) => {
                if (!cancelled) {
                    getLogger(
                        '@busypeople/app/pages/workspace/projects/tasks/goto:useEffect',
                    ).debug('failed to resolve task number', {
                        error: describeError(err),
                        number,
                    });
                    setError(isNotFoundError(err) ? 'not-found' : 'failed');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [projectsApi, workspace, number, getLogger]);

    if (number === null || error === 'not-found') {
        return <Navigate replace to="/projects" />;
    }
    if (error) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('Failed to load task.')}
                </AlertDescription>
            </Alert>
        );
    }
    return target ? (
        <Navigate replace to={{ hash, pathname: target, search }} />
    ) : null;
};

export default GoToTask;
