import React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { CalendarsProjectItemOutput as ProjectItem } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useMissedChanges from '@busypeople/ui/hooks/realtime/use-missed-changes';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * The read-only items of some projects' calendars (milestones, task due
 * dates, sprints) between `from` and `to`, by project: read again when
 * the range changes, or when the project changes live.
 */
export default function useProjectEvents(
    projectIds: string[],
    from: string,
    to: string,
): ReadonlyMap<string, ProjectItem[]> {
    const { calendars: api } = useAPI();
    const { workspace } = useWorkspace();
    const { subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const [items, setItems] = React.useState<
        ReadonlyMap<string, ProjectItem[]>
    >(new Map());
    const [versions, setVersions] = React.useState<ReadonlyMap<string, number>>(
        new Map(),
    );
    const read = React.useRef(new Map<string, string>());
    const keys = projectIds.map(
        (id) => `${id}|${from}|${to}|${versions.get(id) ?? 0}`,
    );

    // A project changed: its items, read again.
    React.useEffect(() => {
        if (!workspaceId || !projectIds.length) return;
        return subscribe((frame) => {
            if (
                frame.type !== 'project.event' ||
                frame.workspace !== workspaceId
            ) {
                return;
            }
            const project = (frame.data as { project?: string } | undefined)
                ?.project;
            if (project && projectIds.includes(project)) {
                setVersions((current) =>
                    new Map(current).set(
                        project,
                        (current.get(project) ?? 0) + 1,
                    ),
                );
            }
        });
        // The ids as a key.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectIds.join(','), subscribe, workspaceId]);

    useMissedChanges(() =>
        setVersions(
            (current) =>
                new Map(
                    projectIds.map((id) => [id, (current.get(id) ?? 0) + 1]),
                ),
        ),
    );

    React.useEffect(() => {
        if (!workspaceId) return;
        setItems((current) => {
            const next = new Map(
                [...current].filter(([id]) => projectIds.includes(id)),
            );
            return next.size === current.size ? current : next;
        });
        for (const [i, id] of projectIds.entries()) {
            const key = keys[i];
            if (read.current.get(id) === key) continue;
            read.current.set(id, key);
            api.calendarsProjectsProjectEventsGet(workspaceId, id, from, to)
                .then((res) => {
                    if (read.current.get(id) !== key) return;
                    setItems((current) =>
                        new Map(current).set(id, res.data.list),
                    );
                })
                .catch((err: unknown) =>
                    getLogger('@busypeople/ui/hooks/calendars').debug(
                        'could not read a project’s calendar',
                        { project: id, ...describeError(err) },
                    ),
                );
        }
        for (const id of [...read.current.keys()]) {
            if (!projectIds.includes(id)) read.current.delete(id);
        }
        // `keys` holds the ids, range and versions.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, getLogger, keys.join(','), workspaceId]);

    return items;
}
