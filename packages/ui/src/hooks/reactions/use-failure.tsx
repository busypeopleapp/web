import { describeError } from '@busypeople/lib/error/describe';
import {
    isConflictError,
    isInvalidRequestError,
    isProjectArchivedError,
} from '@busypeople/lib/error/service.error';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';

import { toast } from 'sonner';

/**
 * Why a reaction was refused: not one emoji nor a live custom one (422),
 * one emoji too many on the item (409), or its project archived.
 */
export function useReactionFailureMessage(): (err: unknown) => string {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    return (err) => {
        getLogger('@busypeople/ui/hooks/reactions/use-failure').debug(
            'failed to save a reaction',
            describeError(err),
        );
        return isProjectArchivedError(err)
            ? __('This project is archived: it is read-only.')
            : isConflictError(err)
              ? __('There are already too many different reactions here.')
              : isInvalidRequestError(err)
                ? __(
                      'A reaction is a single emoji, or a custom emoji of this workspace.',
                  )
                : __('The reaction could not be saved.');
    };
}

/** Says why a reaction was refused, in a toast. */
export default function useReactionFailure(): (err: unknown) => void {
    const message = useReactionFailureMessage();
    return (err) => toast.error(message(err));
}
