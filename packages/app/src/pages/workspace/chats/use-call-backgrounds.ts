import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import type { ChatsBackgroundOutput as Background } from '@busypeople/server/client/api';
import type { ICustomBackgrounds } from '@busypeople/ui/components/call-backgrounds';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMemberDisplayName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** Custom backgrounds per person (the server's limit). */
const MAX_MINE = 5;
/** Largest image, in bytes (the server's limit). */
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * The workspace's custom call backgrounds, for the picker: the shared ones
 * and the user's own, read again each time the picker opens (`refresh`;
 * nothing comes live), with adding, sharing and deleting. `undefined` when
 * the workspace turned them off.
 */
export function useCallBackgrounds(): {
    custom?: ICustomBackgrounds;
    refresh: () => void;
} {
    const { __ } = useI18N();
    const memberDisplayName = useMemberDisplayName();
    const { chats: api, files, workspaces: workspacesAPI } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { workspaceAdmin } = useChats();
    const { callCustomBackgrounds } = useWorkspaceSettings().chats;
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    const [list, setList] = React.useState<Background[]>([]);
    const [loading, setLoading] = React.useState(false);
    const [adding, setAdding] = React.useState(false);
    const [error, setError] = React.useState<null | string>(null);
    const owners = useMembers(
        workspacesAPI,
        workspaceId ?? '',
        list.filter((b) => b.owner !== user?.id).map((b) => b.owner),
    );

    const fail = React.useCallback(
        (err: unknown, fallback: string) => {
            getLogger(
                '@busypeople/app/pages/workspace/chats:backgrounds',
            ).debug('a call background action failed', describeError(err));
            setError(getServiceError(err)?.message ?? fallback);
        },
        [getLogger],
    );

    const refresh = React.useCallback(() => {
        if (!workspaceId || !callCustomBackgrounds) return;
        setLoading(true);
        api.chatsBackgroundsGet(workspaceId)
            .then((res) => setList(res.data.list))
            .catch((err: unknown) =>
                fail(err, __('The backgrounds could not be loaded.')),
            )
            .finally(() => setLoading(false));
    }, [__, api, callCustomBackgrounds, fail, workspaceId]);

    if (!callCustomBackgrounds || !workspaceId) return { refresh };

    const add = async (file: File) => {
        setError(null);
        if (!TYPES.has(file.type)) {
            setError(__('Pick a JPEG, PNG or WebP image.'));
            return;
        }
        if (file.size > MAX_BYTES) {
            setError(__('Pick an image of 10 MB at most.'));
            return;
        }
        setAdding(true);
        try {
            const registered = await files.filesPost(workspaceId, {
                background: true,
                mime_type: file.type,
                name: file.name,
                size: file.size,
            });
            await files.filesIdContentPut(workspaceId, registered.data.id, {
                data: file,
                headers: { 'Content-Type': file.type },
            });
            await api.chatsBackgroundsPost(workspaceId, {
                file: registered.data.id,
                shared: false,
            });
            refresh();
        } catch (err) {
            fail(err, __('The image could not be added.'));
        } finally {
            setAdding(false);
        }
    };

    const share = (id: string, shared: boolean) => {
        setError(null);
        api.chatsBackgroundsIdPatch(workspaceId, id, { shared })
            .then(refresh)
            .catch((err: unknown) =>
                fail(
                    err,
                    shared
                        ? __('The background could not be shared.')
                        : __('The background could not be unshared.'),
                ),
            );
    };

    const remove = (id: string) => {
        setError(null);
        api.chatsBackgroundsIdDelete(workspaceId, id)
            .then(refresh)
            .catch((err: unknown) =>
                fail(err, __('The background could not be deleted.')),
            );
    };

    const item = (b: Background) => ({
        id: b.id,
        name: b.name,
        ownerName:
            b.owner !== user?.id && owners[b.owner]
                ? memberDisplayName(owners[b.owner]!)
                : undefined,
        shared: b.shared,
        width: b.width,
    });
    const mine = list.filter((b) => b.owner === user?.id);

    return {
        custom: {
            adding,
            canAdd: mine.length < MAX_MINE,
            error,
            loading,
            mine: mine.map(item),
            onAdd: (file) => void add(file),
            onDelete: remove,
            // A workspace admin takes someone's shared one away.
            onRemove: workspaceAdmin ? remove : undefined,
            onShare: share,
            shared: list
                .filter((b) => b.owner !== user?.id && b.shared)
                .map(item),
        },
        refresh,
    };
}
