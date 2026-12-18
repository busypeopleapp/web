import React from 'react';

import { customCatalogEmoji } from '@busypeople/lib/emoji/catalog';
import {
    applyEmojiChange,
    type ICustomEmoji,
    type IWorkspaceEmojiFrame,
    WORKSPACE_EMOJI,
} from '@busypeople/lib/emoji/custom';
import { describeError } from '@busypeople/lib/error/describe';
import useAPI from '@busypeople/ui/hooks/api/use';
import EmojiContext, {
    type IEmojiValue,
} from '@busypeople/ui/hooks/emoji/context';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useRealtime from '@busypeople/ui/hooks/realtime/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

interface ICustomEmojiProviderProps {
    /** Opens the page of the workspace's custom emoji. */
    manage?: () => void;
}

/**
 * Keeps the workspace's custom emoji, for {@link EmojiContext}: read once
 * per workspace (`GET /workspaces/emoji`), then followed through the
 * `workspace.emoji` frames, and read again only after a reconnection (the
 * frames sent meanwhile are lost). Must be inside the API, workspace and
 * realtime providers.
 */
export default function CustomEmojiProvider({
    children,
    manage,
}: React.PropsWithChildren<ICustomEmojiProviderProps>) {
    const { workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const { onConnected, subscribe } = useRealtime();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id;
    // The list and the workspace it is of: another one's is never shown.
    const [state, setState] = React.useState<{
        list: null | readonly ICustomEmoji[];
        workspace?: string;
    }>({ list: null });
    // Bumped to read the list again (after a reconnection).
    const [round, setRound] = React.useState(0);

    React.useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        workspaces
            .workspacesEmojiGet(workspaceId)
            .then((res) => {
                if (!cancelled) {
                    setState({ list: res.data.list, workspace: workspaceId });
                }
            })
            .catch((error: unknown) => {
                getLogger('@busypeople/ui/hooks/emoji').debug(
                    'could not read the custom emoji',
                    describeError(error),
                );
            });
        return () => {
            cancelled = true;
        };
    }, [getLogger, /* effect dep */ round, workspaceId, workspaces]);

    const apply = React.useCallback(
        (change: IWorkspaceEmojiFrame) =>
            setState((s) =>
                s.workspace === workspaceId && s.list
                    ? { ...s, list: applyEmojiChange(s.list, change) }
                    : s,
            ),
        [workspaceId],
    );

    React.useEffect(
        () =>
            subscribe((frame) => {
                if (
                    frame.type !== WORKSPACE_EMOJI ||
                    frame.workspace !== workspaceId
                ) {
                    return;
                }
                const data = frame.data as IWorkspaceEmojiFrame | undefined;
                if (data?.shortcode) apply(data);
            }),
        [apply, subscribe, workspaceId],
    );

    React.useEffect(
        () =>
            onConnected(({ reconnected }) => {
                if (reconnected) setRound((r) => r + 1);
            }),
        [onConnected],
    );

    const list = state.workspace === workspaceId ? state.list : null;
    const custom = React.useMemo(() => customCatalogEmoji(list ?? []), [list]);
    const value = React.useMemo<IEmojiValue>(
        () => ({ apply, custom, list, manage }),
        [apply, custom, list, manage],
    );

    return (
        <EmojiContext.Provider value={value}>{children}</EmojiContext.Provider>
    );
}
