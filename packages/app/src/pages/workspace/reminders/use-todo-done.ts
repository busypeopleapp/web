import { useCallback } from 'react';
import { useNavigate } from 'react-router';

import { findTodo } from '@busypeople/lib/documents/todos';
import { describeError } from '@busypeople/lib/error/describe';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import type { DocumentsReminderOutput } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { rereadReminders } from '@busypeople/ui/hooks/reminders/use-version';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

import { toast } from 'sonner';

/**
 * Marks a to-do's reminder done (or not), as the server wants it: by its
 * to-do. A to-do linked to a task completes (or reopens) the task; any
 * other opens its page at the to-do, to check it there (`open`). The
 * reminder follows, and a live event says so.
 */
export function useTodoDone(
    open: (reminder: DocumentsReminderOutput) => string,
) {
    const { __ } = useI18N();
    const { documents: docs, projects } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const workspaceId = workspace?.id ?? '';

    return useCallback(
        async (
            reminder: DocumentsReminderOutput,
            done: boolean,
        ): Promise<void> => {
            const toPage = () => {
                toast.info(
                    done
                        ? __(
                              'Check the to-do in its page: its reminder follows.',
                          )
                        : __(
                              'Uncheck the to-do in its page: its reminder follows.',
                          ),
                );
                void navigate(open(reminder));
            };
            if (!reminder.document) return;
            try {
                const head = await docs
                    .documentsDocumentIdVersionsGet(
                        workspaceId,
                        reminder.document,
                        'items=0-0',
                    )
                    .catch((err: unknown) => {
                        if (isNotFoundError(err)) return null;
                        throw err;
                    });
                // Its page is gone, or no longer the user's to see.
                if (!head) {
                    toast.error(__('This reminder is no longer available.'));
                    rereadReminders();
                    return;
                }
                const version = head.data.list[0];
                const content = version
                    ? (
                          await docs.documentsDocumentIdVersionsVersionIdGet(
                              workspaceId,
                              reminder.document,
                              version.id,
                          )
                      ).data.content
                    : null;
                const task = findTodo(
                    content,
                    reminder.block,
                    reminder.date,
                )?.task;
                if (!task) {
                    toPage();
                    return;
                }
                const resolved = await docs.documentsResolvePost(workspaceId, {
                    references: [{ id: task, kind: 'task' }],
                });
                const project = resolved.data.tasks[task]?.project;
                if (!project) {
                    toPage();
                    return;
                }
                await projects.projectsIdTasksTaskIdCompletedPut(
                    workspaceId,
                    project,
                    task,
                    { completed: done },
                );
                toast.success(
                    done
                        ? __('Task completed: its reminder is done.')
                        : __('Task reopened: its reminder is back.'),
                );
            } catch (err) {
                getLogger('@busypeople/app/pages/workspace/reminders').debug(
                    'failed to complete a to-do',
                    describeError(err),
                );
                toPage();
            }
        },
        [__, docs, getLogger, navigate, open, projects, workspaceId],
    );
}
