import { useCallback } from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';

/** What a task leaves once moved under a parent. */
export interface ITaskLeaves {
    milestone?: string;
    sprint?: number;
}

/**
 * "#124 will leave sprint 12…", said before a task goes under a parent:
 * subtasks have no milestone or sprint. The function returned gives null
 * when the task leaves nothing.
 */
export default function useLeavesWarning() {
    const { __ } = useI18N();
    return useCallback(
        (number: number, leaves: ITaskLeaves | undefined): null | string => {
            if (leaves?.milestone && leaves.sprint) {
                return __(
                    '#%1$d will leave the milestone %2$s and sprint %3$d: subtasks have neither.',
                    number,
                    leaves.milestone,
                    leaves.sprint,
                );
            }
            if (leaves?.milestone) {
                return __(
                    '#%1$d will leave the milestone %2$s: subtasks have none.',
                    number,
                    leaves.milestone,
                );
            }
            if (leaves?.sprint) {
                return __(
                    '#%1$d will leave sprint %2$d: subtasks have none.',
                    number,
                    leaves.sprint,
                );
            }
            return null;
        },
        [__],
    );
}
