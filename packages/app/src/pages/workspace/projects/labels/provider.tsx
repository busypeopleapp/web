import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import {
    type IProjectLabels,
    ProjectLabelsContext,
} from '@busypeople/app/pages/workspace/projects/labels/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { describeError } from '@busypeople/lib/error/describe';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Loads the current project's label categories once, for every project
 * page, again on `reload` and whenever they change (`labels.changed`, from
 * anyone). The server orders them: categories by priority then name,
 * values by position.
 */
export const LabelsProvider = ({ children }: { children: ReactNode }) => {
    const { projectId } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const { subscribe } = useRealtime();

    const [categories, setCategories] = useState<ILabelCategoryValues[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [tick, setTick] = useState(0);
    const workspaceId = workspace?.id;

    // Another project: forget the previous list.
    useEffect(() => {
        setCategories([]);
        setLoaded(false);
    }, [/* effect dep */ projectId]);

    useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        projectsApi
            .projectsIdLabelsGet(workspaceId, projectId)
            .then((res) => {
                if (cancelled) return;
                setCategories(
                    res.data.list.map((c) => ({
                        ...c,
                        values: c.values ?? [],
                    })),
                );
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/labels/provider:useEffect',
                ).warn('failed to load labels, list left empty', {
                    error: describeError(err),
                    projectId,
                });
            })
            .finally(() => {
                if (!cancelled) setLoaded(true);
            });
        return () => {
            cancelled = true;
        };
    }, [projectsApi, workspaceId, projectId, getLogger, /* effect dep */ tick]);

    // Changed by anyone: read again.
    useEffect(() => {
        if (!workspaceId) return;
        return subscribe((frame) => {
            const data = frame.data as
                undefined | { project?: string; type?: string };
            if (
                frame.type === 'project.event' &&
                frame.workspace === workspaceId &&
                data?.project === projectId &&
                data.type === 'labels.changed'
            ) {
                setTick((t) => t + 1);
            }
        });
    }, [projectId, subscribe, workspaceId]);

    const reload = useCallback(() => setTick((t) => t + 1), []);
    useMissedChanges(reload);

    const value = useMemo<IProjectLabels>(
        () => ({ categories, loaded, reload }),
        [categories, loaded, reload],
    );

    return (
        <ProjectLabelsContext.Provider value={value}>
            {children}
        </ProjectLabelsContext.Provider>
    );
};
