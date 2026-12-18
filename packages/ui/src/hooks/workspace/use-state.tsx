import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/**
 * What members may do in the open workspace: `readOnly` when they may only
 * read (hide or disable what writes), `locked` when they may do nothing.
 */
export default function useWorkspaceState() {
    const { state = 'active' } = useWorkspace();
    return {
        locked: state === 'locked',
        readOnly: state === 'read_only',
        state,
    };
}
