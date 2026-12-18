import * as React from 'react';
import { useNavigate } from 'react-router';

import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsChatOutput as Chat } from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Opens a task's topic, its chat: created the first time (with the task's
 * creator and assignee), the user joining it. `error` says why it failed.
 */
export function useOpenTopic(): {
    busy: boolean;
    error: null | string;
    open: (taskId: string) => void;
} {
    const { __ } = useI18N();
    const { chats: api } = useAPI();
    const { upsert } = useChats();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<null | string>(null);

    const open = (taskId: string) => {
        if (!workspace || busy) return;
        setBusy(true);
        setError(null);
        api.chatsTopicsPost(workspace.id, { task: taskId })
            .then((res) => {
                const chat = res.data as Chat;
                upsert(chat);
                navigate(`/chats/${chat.id}`);
            })
            .catch((err: unknown) => {
                getLogger('@busypeople/app/pages/workspace/chats:topic').debug(
                    'failed to open a task topic',
                    { task: taskId, ...describeError(err) },
                );
                setError(
                    getServiceError(err)?.message ??
                        __('The discussion could not be opened.'),
                );
            })
            .finally(() => setBusy(false));
    };

    return { busy, error, open };
}
