import React from 'react';
import { Link } from 'react-router';

import { groupPath } from '@busypeople/app/pages/workspace/project-groups/group-context';
import {
    type IStatusesActivityTexts,
    useStatusesActivityTexts,
} from '@busypeople/app/pages/workspace/projects/activity-statuses';
import { useProjectLabels } from '@busypeople/app/pages/workspace/projects/labels/context';
import {
    type Milestone,
    useProjectMilestones,
} from '@busypeople/app/pages/workspace/projects/milestones/context';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import type { ILabelCategoryValues } from '@busypeople/lib/labels/types';
import {
    parseGroupMove,
    parseStatusesSwitch,
} from '@busypeople/lib/projects/groups';
import type {
    ProjectsApi,
    ProjectsProjectActivityOutput,
    ProjectsProjectActivityOutputParent,
    WorkspacesApi,
} from '@busypeople/server/client/api';
import { LabelChip } from '@busypeople/ui/components/label-chip';
import { Task } from '@busypeople/ui/components/task';
import { User } from '@busypeople/ui/components/user';
import { ViaAppBadge } from '@busypeople/ui/components/via-app-badge';
import useAPI from '@busypeople/ui/hooks/api/use';
import type { GetFunc, GetNFunc } from '@busypeople/ui/hooks/i18n/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useRelativeTime from '@busypeople/ui/hooks/i18n/use-relative-time';
import { cn } from '@busypeople/ui/lib/utils';

/** What a task left when moved under a parent: named since the server
 *  records it (older activities have none). */
interface IPrevious {
    milestone?: null | string;
    sprint?: null | number;
    /** A status change's statuses, by name: none for older ones. */
    status?: null | { from: string; to: string };
}

function buildActivityLabel(
    __: GetFunc,
    action: string,
    subject: string,
    details: string | null | undefined,
    parent?: null | ProjectsProjectActivityOutputParent,
    previous: IPrevious = {},
): string {
    // A move: the subject is its new kind, `parent` where it went.
    if (action === 'update' && details === 'parent') {
        if (subject === 'task') return __('made a subtask a task of its own');
        if (subject === 'sub_task') {
            return parent?.number
                ? __(
                      'moved a task under #%1$d %2$s',
                      parent.number,
                      parent.name ?? '',
                  )
                : __('moved a task under a deleted task');
        }
    }
    switch (subject) {
        case 'task':
            switch (action) {
                case 'create':
                    return __('created a task');
                case 'update':
                    switch (details) {
                        case 'milestone':
                            return __("changed a task's milestone");
                        case 'sprint':
                            return __("changed a task's sprint");
                        case 'labels':
                            return __("changed a task's labels");
                        case 'status':
                            if (previous.status) {
                                return __(
                                    'moved a task from %1$s to %2$s',
                                    previous.status.from,
                                    previous.status.to,
                                );
                            }
                    }
                    return __('updated a task');
                case 'archive':
                    return details === 'unarchived'
                        ? __('unarchived a task')
                        : __('archived a task');
                case 'comment':
                    return __('commented on a task');
                case 'complete':
                    return details === 'reopened'
                        ? __('reopened a task')
                        : __('completed a task');
                // Done without being completed.
                case 'close':
                    return details === 'reopened'
                        ? __('reopened a task')
                        : __('closed a task');
            }
            break;
        case 'sub_task':
            switch (action) {
                case 'create':
                    return __('created a sub-task');
                case 'update':
                    switch (details) {
                        case 'labels':
                            return __("changed a sub-task's labels");
                        case 'status':
                            if (previous.status) {
                                return __(
                                    'moved a sub-task from %1$s to %2$s',
                                    previous.status.from,
                                    previous.status.to,
                                );
                            }
                            break;
                        // Moved under a parent: it leaves them.
                        case 'milestone':
                            return previous.milestone
                                ? __(
                                      'took a sub-task out of the milestone %s',
                                      previous.milestone,
                                  )
                                : __('took a sub-task out of its milestone');
                        case 'sprint':
                            return previous.sprint
                                ? __(
                                      'took a sub-task out of sprint %d',
                                      previous.sprint,
                                  )
                                : __('took a sub-task out of its sprint');
                    }
                    return __('updated a sub-task');
                case 'archive':
                    return details === 'unarchived'
                        ? __('unarchived a sub-task')
                        : __('archived a sub-task');
                case 'comment':
                    return __('commented on a sub-task');
                case 'complete':
                    return details === 'reopened'
                        ? __('reopened a sub-task')
                        : __('completed a sub-task');
                case 'close':
                    return details === 'reopened'
                        ? __('reopened a sub-task')
                        : __('closed a sub-task');
            }
            break;
        case 'member':
            switch (action) {
                case 'create':
                    return __('added a member');
                case 'delete':
                    return __('removed a member');
            }
            break;
        case 'admin':
            switch (action) {
                case 'create':
                    return __('granted a member to admin');
                case 'delete':
                    return __('revoked admin privilege from a member');
            }
            break;
        case 'milestone':
            switch (action) {
                case 'create':
                    return __('created a milestone');
                case 'update':
                    return details === 'description'
                        ? __("updated a milestone's description")
                        : __('updated a milestone');
                case 'complete':
                    return __('completed or reopened a milestone');
                case 'delete':
                    return __('deleted a milestone');
            }
            break;
        case 'sprint':
            if (action === 'complete') {
                return __('closed a sprint');
            }
            break;
        case 'project_group': {
            if (action !== 'update') break;
            // A statuses switch; the subject is the project's group.
            const turned = parseStatusesSwitch(details);
            if (turned) {
                return turned.switch === 'inherit'
                    ? __("switched the project to the group's statuses")
                    : __(
                          'switched the project to its own statuses, leaving those of the group',
                      );
            }
            // A move; the subject is the group joined, or left for none.
            const move = parseGroupMove(details);
            if (!move) break;
            if (move.from && move.to) {
                return __(
                    'moved the project from %s to the group',
                    move.from.name,
                );
            }
            if (move.to) return __('moved the project into the group');
            return move.reason === 'group_deleted'
                ? __('took the project out of the deleted group')
                : __('took the project out of the group');
        }
        case 'label': {
            const value = details === 'value';
            switch (action) {
                case 'create':
                    return value
                        ? __('created a label value')
                        : __('created a label category');
                case 'update':
                    return value
                        ? __('updated a label value')
                        : __('updated a label category');
                case 'delete':
                    return value
                        ? __('deleted a label value')
                        : __('deleted a label category');
            }
            break;
        }
    }
    // unknown action
    return '';
}

function buildActivitySubject(
    projectsApi: ProjectsApi,
    workspacesApi: WorkspacesApi,
    workspaceId: string,
    projectId: string,
    projectSlug: string,
    subject: string,
    subjectId: string,
    details: string | null | undefined,
    milestoneById: Map<string, Milestone>,
    labelCategories: ILabelCategoryValues[],
    __: GetFunc,
): React.ReactNode {
    switch (subject) {
        case 'task':
        case 'sub_task':
            return (
                <Link
                    className={cn('hover:underline')}
                    // The activity only has the task id: the task page
                    // redirects it to the task's number URL.
                    to={projectPath(projectSlug, `tasks/${subjectId}`)}
                >
                    <Task
                        api={projectsApi}
                        id={subjectId}
                        projectId={projectId}
                        workspaceId={workspaceId}
                    />
                </Link>
            );
        case 'milestone': {
            // A deleted milestone (or milestones turned off) has no page.
            const milestone = milestoneById.get(subjectId);
            return milestone ? (
                <Link
                    className={cn('hover:underline')}
                    to={projectPath(projectSlug, `milestones/${milestone.id}`)}
                >
                    {milestone.name}
                </Link>
            ) : (
                <span className={cn('italic')}>
                    {__('a deleted milestone')}
                </span>
            );
        }
        case 'label': {
            // A deleted category or value no longer resolves.
            if (details === 'value') {
                for (const category of labelCategories) {
                    const value = category.values.find(
                        (v) => v.id === subjectId,
                    );
                    if (value) {
                        return <LabelChip label={{ category, value }} />;
                    }
                }
                return (
                    <span className={cn('italic')}>
                        {__('a deleted label value')}
                    </span>
                );
            }
            const category = labelCategories.find((c) => c.id === subjectId);
            return category ? (
                <span className={cn('font-medium', 'font-mono')}>
                    {category.name}
                </span>
            ) : (
                <span className={cn('italic')}>
                    {__('a deleted label category')}
                </span>
            );
        }
        case 'project_group': {
            // The group it went to, else the one it left, or the one whose
            // statuses it switched from or to: by id, its page follows its
            // slug. Named as it was then.
            const move = parseGroupMove(details);
            const group =
                move?.to ?? move?.from ?? parseStatusesSwitch(details)?.group;
            if (!group) return null;
            // Deleted: no page to open.
            if (!move?.to && move?.reason === 'group_deleted') {
                return <span>{group.name}</span>;
            }
            return (
                <Link
                    className={cn('hover:underline')}
                    to={groupPath(group.id)}
                >
                    {group.name}
                </Link>
            );
        }
        case 'sprint': {
            // The details hold the number of the closed sprint.
            const n = Number(details);
            if (!Number.isInteger(n) || n < 1) return null;
            return (
                <Link
                    className={cn('hover:underline')}
                    to={`${projectPath(projectSlug, 'tasks')}?sprint=${n}`}
                >
                    {__('Sprint %d', n)}
                </Link>
            );
        }
        case 'admin':
        case 'member':
            return (
                <User
                    api={workspacesApi}
                    id={subjectId}
                    workspaceId={workspaceId}
                />
            );
    }
    // unknown action
    return null;
}

/**
 * What a move or a statuses switch did besides, said after its subject:
 * the project's statuses replaced or copied, label categories copied.
 * Null for other activities, and when there is nothing to say.
 */
function buildActivityNote(
    __: GetFunc,
    __n: GetNFunc,
    texts: IStatusesActivityTexts,
    subject: string,
    details: string | null | undefined,
): null | string {
    if (subject !== 'project_group') return null;
    const turned = parseStatusesSwitch(details);
    if (turned) {
        return turned.statuses ? texts.changeSummary(turned.statuses) : null;
    }
    const move = parseGroupMove(details);
    if (!move) return null;
    const parts: string[] = [];
    if (move.statuses) {
        parts.push(texts.changeSummary(move.statuses));
    }
    if (move.labels.copied.length) {
        parts.push(
            __n(
                '%d label category copied into the project',
                '%d label categories copied into the project',
                move.labels.copied.length,
                move.labels.copied.length,
            ),
        );
    }
    return parts.length ? parts.join('; ') : null;
}

interface IActivityItemProps {
    /**
     * The activity to display.
     */
    item: ProjectsProjectActivityOutput;
    /**
     * Project the activity belongs to.
     */
    projectId: string;
    /**
     * Workspace the project belongs to.
     */
    workspaceId: string;
}

/**
 * One line of a project activity feed: who did what, on which subject, and
 * when. Renders nothing for actions or subjects it does not know.
 */
const ActivityItem = ({ item, projectId, workspaceId }: IActivityItemProps) => {
    const { __, __n } = useI18N();
    const texts = useStatusesActivityTexts();
    const ago = useRelativeTime();
    const { projects: projectsApi, workspaces: workspacesApi } = useAPI();
    const { slug: projectSlug } = useCurrentProject();
    const { byId: milestoneById } = useProjectMilestones();
    const { categories: labelCategories } = useProjectLabels();

    const label = buildActivityLabel(
        __,
        item.action,
        item.subject,
        item.details,
        item.parent,
        {
            milestone: item.previous_milestone?.name,
            sprint: item.previous_sprint,
            status:
                item.details === 'status'
                    ? texts.changeNames(item.status_from, item.status_to)
                    : null,
        },
    );
    const note = buildActivityNote(__, __n, texts, item.subject, item.details);
    const subject = buildActivitySubject(
        projectsApi,
        workspacesApi,
        workspaceId,
        projectId,
        projectSlug,
        item.subject,
        item.subject_id,
        item.details,
        milestoneById,
        labelCategories,
        __,
    );
    if (!label || !subject) {
        return null;
    }

    return (
        <li className={cn('flex', 'gap-3', 'items-baseline', 'text-sm')}>
            <span className={cn('font-medium')}>
                <User
                    api={workspacesApi}
                    id={item.user}
                    workspaceId={workspaceId}
                />
                <ViaAppBadge
                    className={cn('ml-1.5')}
                    kind="with"
                    named
                    via={item.via_app}
                />
            </span>
            <span className={cn('text-muted-foreground')}>{label}:</span>
            <span className={cn('font-medium')}>{subject}</span>
            {note && (
                <span className={cn('text-muted-foreground')}>{note}</span>
            )}
            <span className={cn('text-muted-foreground', 'text-xs')}>
                {ago(item.created_at)}
            </span>
        </li>
    );
};

export default ActivityItem;
