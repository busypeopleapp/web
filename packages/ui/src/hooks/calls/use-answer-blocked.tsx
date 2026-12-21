import useI18N from '@busypeople/ui/hooks/i18n/use';
import useCallsClosed from '@busypeople/ui/hooks/work-hours/use-calls-closed';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';

/**
 * Why the call ringing can't be answered here now, to say it in place of
 * answering: a read-only workspace (its calls aren't joined), or calls
 * closed outside working hours. Undefined when it can be answered. The
 * incoming-call dialog offers no Answer then, and the platform is given
 * none (see `ICallRinging.answer`).
 */
export default function useAnswerBlocked(): string | undefined {
    const { __ } = useI18N();
    const { readOnly } = useWorkspaceState();
    const callsClosed = useCallsClosed();
    return readOnly ? __('This workspace is read-only.') : callsClosed;
}
