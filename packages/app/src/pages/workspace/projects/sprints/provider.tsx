import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import {
    type IProjectSprints,
    type IProjectSprintSettings,
    ProjectSprintsContext,
    type Sprint,
} from '@busypeople/app/pages/workspace/projects/sprints/context';
import { describeError } from '@busypeople/lib/error/describe';
import { isLastPage } from '@busypeople/lib/http/content-range';
import { WEEKDAYS, type Weekday } from '@busypeople/lib/time/sprints';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Upcoming sprints listed after the current one. */
const UPCOMING = 5;
const PAGE_SIZE = 100;

/**
 * Loads the current project's sprints once, for every project page, and
 * again on `reload`: every past sprint, the current one and the next five.
 * Nothing is loaded while sprints are off for the project.
 */
export const SprintsProvider = ({ children }: { children: ReactNode }) => {
    const { project, projectId, setProject } = useCurrentProject();
    const { projects: projectsApi } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const enabled = project.sprints_enabled;

    const [sprints, setSprints] = useState<Sprint[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [tick, setTick] = useState(0);

    // Another project: forget the previous list.
    useEffect(() => {
        setSprints([]);
        setLoaded(false);
    }, [/* effect dep */ projectId]);

    useEffect(() => {
        if (!enabled || !workspace) {
            setSprints([]);
            setLoaded(true);
            return;
        }
        let cancelled = false;
        const fetchAll = async () => {
            const all: Sprint[] = [];
            for (;;) {
                const res = await projectsApi.projectsIdSprintsGet(
                    workspace.id,
                    projectId,
                    `items=${all.length}-${all.length + PAGE_SIZE - 1}`,
                    UPCOMING,
                );
                all.push(...res.data.list);
                if (isLastPage(res, res.data.list.length, PAGE_SIZE)) {
                    return all;
                }
            }
        };
        fetchAll()
            .then((list) => {
                if (!cancelled) setSprints(list);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger(
                    '@busypeople/app/pages/workspace/projects/sprints/provider:useEffect',
                ).warn('failed to load sprints, list left empty', {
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
        // A closed sprint changes the current one.
        /* effect dep */ project.current_sprint,
        /* effect dep */ project.sprint_begin_date,
        /* effect dep */ project.sprint_length_days,
        /* effect dep */ tick,
    ]);

    const reload = useCallback(
        (options?: { project?: boolean }) => {
            if (options?.project && workspace) {
                projectsApi
                    .projectsIdGet(workspace.id, projectId)
                    .then((res) => setProject(res.data))
                    .catch((err: unknown) => {
                        getLogger(
                            '@busypeople/app/pages/workspace/projects/sprints/provider:reload',
                        ).warn(
                            'failed to reload project, sprint settings may be stale',
                            { error: describeError(err), projectId },
                        );
                    });
            }
            setTick((t) => t + 1);
        },
        [projectsApi, workspace, projectId, setProject, getLogger],
    );

    const settings = useMemo<IProjectSprintSettings | null>(() => {
        const {
            sprint_begin_date: beginDate,
            sprint_length_days: lengthDays,
            sprint_start_day: startDay,
        } = project;
        if (
            !enabled ||
            !beginDate ||
            !lengthDays ||
            !WEEKDAYS.includes(startDay as Weekday)
        ) {
            return null;
        }
        return { beginDate, lengthDays, startDay: startDay as Weekday };
    }, [enabled, project]);

    const value = useMemo<IProjectSprints>(() => {
        const list = enabled ? sprints : [];
        return {
            current: list.find((s) => s.current),
            currentNumber: project.current_sprint,
            enabled,
            loaded: !enabled || loaded,
            reload,
            settings,
            sprints: list,
            upcoming: list.filter((s) => !s.closed),
        };
    }, [sprints, enabled, loaded, reload, settings, project.current_sprint]);

    return (
        <ProjectSprintsContext.Provider value={value}>
            {children}
        </ProjectSprintsContext.Provider>
    );
};
