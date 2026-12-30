import { useCallback } from 'react';

import { joinReminderText } from '@busypeople/lib/reminders/text';
import type {
    DocumentsApi,
    DocumentsPostReminderInput,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** No reminder has this id: only asks whether reminders can be read alone. */
const NOBODY = '00000000-0000-7000-8000-000000000000';

/**
 * Whether the server keeps descriptions. An older one takes them without a
 * word and drops them, but has no route to read a reminder alone (405).
 */
async function keepsDescriptions(
    api: DocumentsApi,
    workspace: string,
): Promise<boolean> {
    try {
        await api.documentsRemindersReminderIdGet(workspace, NOBODY);
        return true;
    } catch (err) {
        const { response } = err as { response?: { status?: number } };
        return response?.status !== 405;
    }
}

/**
 * Sets a reminder. A server that knows no description gets it in the note,
 * after the title, so none of what was written is lost.
 */
export function usePostReminder() {
    const { documents: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    return useCallback(
        async (input: DocumentsPostReminderInput & { description: string }) => {
            const { description, note = '' } = input;
            if (description && !(await keepsDescriptions(api, workspaceId))) {
                return api.documentsRemindersPost(workspaceId, {
                    ...input,
                    description: undefined,
                    note: joinReminderText(note, description),
                });
            }
            return api.documentsRemindersPost(workspaceId, input);
        },
        [api, workspaceId],
    );
}
