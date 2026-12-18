import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import {
    type IProjectMilestones,
    type Milestone,
    ProjectMilestonesContext,
} from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Loads the current project's milestones once, for every project page, and
 * again on `reload`. Nothing is loaded while milestones are off for the
 * project. The list is not paginated.
 */
export const MilestonesProvider = ({ children }: { children: ReactNode }) => {
    const { project, projectId } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const enabled = project.milestones_enabled;

    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [tick, setTick] = useState(0);

    // Another project: forget the previous list.
    useEffect(() => {
        setMilestones([]);
        setLoaded(false);
    }, [/* effect dep */ projectId]);

    useEffect(() => {
        if (!enabled || !workspace) {
            setMilestones([]);
            setLoaded(true);
            return;
        }
        let cancelled = false;
        projectsApi
            .projectsIdMilestonesGet(workspace.id, projectId)
            .then((res) => {
                if (!cancelled) setMilestones(res.data.list);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/milestones/provider:useEffect',
                ).warn('failed to load milestones, list left empty', {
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
    }, [
        projectsApi,
        workspace,
        projectId,
        enabled,
        getLogger,
        /* effect dep */ tick,
    ]);

    const reload = useCallback(() => setTick((t) => t + 1), []);

    const value = useMemo<IProjectMilestones>(
        () => ({
            byId: new Map(milestones.map((m) => [m.id, m])),
            enabled,
            loaded: !enabled || loaded,
            milestones: enabled ? milestones : [],
            reload,
        }),
        [milestones, enabled, loaded, reload],
    );

    return (
        <ProjectMilestonesContext.Provider value={value}>
            {children}
        </ProjectMilestonesContext.Provider>
    );
};
