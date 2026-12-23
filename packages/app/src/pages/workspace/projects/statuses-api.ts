import { isLastPage } from '@busypeople/lib/http/content-range';
import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import type {
    ProjectGroupsApi,
    ProjectsApi,
    StatusesrestStatusBody,
    StatusesrestStatusPatchBody,
    StatusesrestTaskStatusOutput,
} from '@busypeople/server/client/api';

type Status = StatusesrestTaskStatusOutput;

/**
 * Where a set of task statuses is changed: a project's own, or a project
 * group's, which its projects using them share.
 */
export interface IStatusesApi {
    /**
     * Counts the tasks using a status, before deleting it: up to a cap
     * (`complete` false beyond). None for a group's statuses, used across
     * its projects.
     */
    countTasks?: (
        statusId: string,
    ) => Promise<{ complete: boolean; count: number }>;
    create: (body: StatusesrestStatusBody) => Promise<{ data: Status }>;
    /** Whose statuses they are, for the logs. */
    owner: { group?: string; project?: string };
    remove: (statusId: string) => Promise<unknown>;
    /** `open_tasks` in the answer: see `useTellOpenTasks`. */
    update: (
        statusId: string,
        body: StatusesrestStatusPatchBody,
    ) => Promise<{ data: Status }>;
}

const COUNT_PAGE = 50;
const COUNT_CAP = 500;

/** A project's own statuses. */
export function projectStatusesApi(
    api: ProjectsApi,
    workspaceId: string,
    projectId: string,
): IStatusesApi {
    return {
        countTasks: async (statusId) => {
            let offset = 0;
            let count = 0;
            for (;;) {
                const res = await listProjectTasks(
                    api,
                    workspaceId,
                    projectId,
                    {
                        range: `items=${offset}-${offset + COUNT_PAGE - 1}`,
                        status: [statusId],
                    },
                );
                count += res.data.list.length;
                if (isLastPage(res, res.data.list.length, COUNT_PAGE)) {
                    return { complete: true, count };
                }
                offset += res.data.list.length;
                if (count >= COUNT_CAP) {
                    return { complete: false, count };
                }
            }
        },
        create: (body) =>
            api.projectsIdTaskStatusesPost(workspaceId, projectId, body),
        owner: { project: projectId },
        remove: (statusId) =>
            api.projectsIdTaskStatusesStatusIdDelete(
                workspaceId,
                projectId,
                statusId,
            ),
        update: (statusId, body) =>
            api.projectsIdTaskStatusesStatusIdPatch(
                workspaceId,
                projectId,
                statusId,
                body,
            ),
    };
}

/** A project group's statuses. */
export function groupStatusesApi(
    api: ProjectGroupsApi,
    workspaceId: string,
    groupId: string,
): IStatusesApi {
    return {
        create: (body) =>
            api.projectGroupsIdTaskStatusesPost(workspaceId, groupId, body),
        owner: { group: groupId },
        remove: (statusId) =>
            api.projectGroupsIdTaskStatusesStatusIdDelete(
                workspaceId,
                groupId,
                statusId,
            ),
        update: (statusId, body) =>
            api.projectGroupsIdTaskStatusesStatusIdPatch(
                workspaceId,
                groupId,
                statusId,
                body,
            ),
    };
}
