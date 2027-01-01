import { isDimmed } from '@busypeople/lib/chats/messages';
import useAPI from '@busypeople/ui/hooks/api/use';
import { useMember } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * Whether a message shows dimmed: its bot says so, once what it asks for
 * is done. Never a person's, whatever it carries. For `data-dimmed`, around
 * the parts that grey, with `data-dim` (see `dimmed.css`).
 */
export default function useDimmed(
    author: null | string | undefined,
    payload: unknown,
): true | undefined {
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const dimmed = isDimmed(payload);
    const { member } = useMember(
        api,
        workspace?.id ?? '',
        dimmed ? author : null,
    );
    return (dimmed && member?.kind === 'bot') || undefined;
}
