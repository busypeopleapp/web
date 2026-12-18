import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';

/**
 * A project group created, changed, deleted, one of its members changed,
 * or its label categories or values, or its task statuses, changed.
 */
export type IProjectGroupEvent =
    | {
          group: string;
          type:
              | 'project_group.created'
              | 'labels.changed'
              | 'project_group.deleted'
              | 'statuses.changed'
              | 'project_group.updated';
      }
    | {
          group: string;
          type: 'project_group.members.changed';
          /** The member who joined, left, or was made or unmade admin. */
          user: string;
      };

/**
 * A `project_group.event` frame of this workspace, or null. Its `data` is
 * `{type, group, data}`, `data` being `{user}` for a member change:
 * identifiers only, the group is read back through REST.
 *
 * @param frame       - The frame heard.
 * @param workspaceId - The workspace shown.
 * @returns The event, or null when the frame is not one.
 */
export function parseProjectGroupEvent(
    frame: Pick<IRealtimeFrame, 'data' | 'type' | 'workspace'>,
    workspaceId: string,
): IProjectGroupEvent | null {
    if (
        frame.type !== 'project_group.event' ||
        frame.workspace !== workspaceId
    ) {
        return null;
    }
    const data = frame.data as
        | undefined
        | { data?: { user?: unknown }; group?: unknown; type?: unknown };
    if (typeof data?.group !== 'string') {
        return null;
    }
    switch (data.type) {
        case 'labels.changed':
        case 'project_group.created':
        case 'project_group.deleted':
        case 'project_group.updated':
        case 'statuses.changed':
            return { group: data.group, type: data.type };
        case 'project_group.members.changed':
            return typeof data.data?.user === 'string'
                ? { group: data.group, type: data.type, user: data.data.user }
                : null;
        default:
            return null;
    }
}
