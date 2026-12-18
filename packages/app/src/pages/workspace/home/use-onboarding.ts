import * as React from 'react';

import type {
    UsersOnboardingOutput,
    UsersPatchOnboardingInput,
} from '@busypeople/server/client/api';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';

/** A step of the "Get set up" checklist, in the order they're shown. */
export type OnboardingStep =
    | 'calendar_app'
    | 'calls'
    | 'encryption'
    | 'hello'
    | 'palette'
    | 'profile'
    | 'projects'
    | 'time_zone';

export type IOnboarding = UsersOnboardingOutput;

/**
 * The member's "Get set up" checklist in this workspace, from the server
 * (`null` while it's read). Steps are worked out live: it's read again
 * when the user comes back to the tab, or changes their time zone or
 * encryption here. A member already there before it is `completed`.
 */
export function useOnboarding(): {
    dismiss: (dismissed: boolean) => void;
    /** A step only the app can check (`calls`), reported done. */
    markDone: (step: OnboardingStep) => void;
    onboarding: IOnboarding | null;
    refresh: () => void;
    /** Starts the checklist over: active again, nothing skipped. */
    reset: () => void;
    skip: (step: OnboardingStep) => void;
    unskip: (step: OnboardingStep) => void;
} {
    const { users } = useAPI();
    const { user } = useAuth();
    const { workspace } = useWorkspace();
    const { status: e2ee } = useE2EE();
    const { getLogger } = useLogger();
    const workspaceId = workspace?.id ?? '';
    const [onboarding, setOnboarding] = React.useState<IOnboarding | null>(
        null,
    );
    const [tick, setTick] = React.useState(0);

    React.useEffect(() => {
        const onBack = () => {
            if (document.visibilityState === 'visible') setTick((t) => t + 1);
        };
        document.addEventListener('visibilitychange', onBack);
        return () => document.removeEventListener('visibilitychange', onBack);
    }, []);

    React.useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        users
            .usersMeOnboardingGet(workspaceId)
            .then((r) => !cancelled && setOnboarding(r.data))
            .catch((err: Error) => {
                getLogger(
                    '@busypeople/app/pages/workspace/home:onboarding',
                ).debug('failed to read the checklist', err.message);
                // Not readable: Home shows the day rather than nothing.
                if (!cancelled) {
                    setOnboarding(
                        (o) => o ?? { state: 'completed', steps: [] },
                    );
                }
            });
        return () => {
            cancelled = true;
        };
    }, [
        /* effect dep */ e2ee,
        getLogger,
        /* effect dep */ tick,
        user?.time_zone,
        users,
        workspaceId,
    ]);

    const change = (input: UsersPatchOnboardingInput) => {
        users
            .usersMeOnboardingPatch(workspaceId, input)
            .then((r) => setOnboarding(r.data))
            .catch((err: Error) =>
                getLogger(
                    '@busypeople/app/pages/workspace/home:onboarding',
                ).debug('failed to change the checklist', err.message),
            );
    };

    return {
        dismiss: (dismissed) => change({ dismiss: dismissed }),
        markDone: (step) => change({ done: step }),
        onboarding,
        refresh: () => setTick((t) => t + 1),
        reset: () => change({ reset: true }),
        skip: (step) => change({ skip: step }),
        unskip: (step) => change({ unskip: step }),
    };
}
