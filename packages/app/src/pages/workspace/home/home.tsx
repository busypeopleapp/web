import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { Today } from '@busypeople/app/pages/workspace/home/today';
import { useGreeting } from '@busypeople/app/pages/workspace/home/use-greeting';
import { useOnboarding } from '@busypeople/app/pages/workspace/home/use-onboarding';
import { Welcome } from '@busypeople/app/pages/workspace/home/welcome';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

/** While the setup state loads: the day's header already, so it doesn't blink. */
function Loading() {
    const { hello, today } = useGreeting();
    useCompactPage({ description: today, title: hello });
    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <Skeleton className={cn('h-10', 'w-1/2')} />
            <Skeleton className={cn('h-40', 'w-full')} />
        </div>
    );
}

/**
 * The workspace's home: for a member new to it, a welcome and the steps to
 * get set up; once they're done, skipped or hidden, the member's day.
 */
const Home = () => {
    const { dismiss, markDone, onboarding, refresh, reset, skip, unskip } =
        useOnboarding();
    // `?restart-setup` (the settings menu): the checklist starts over.
    const [params, setParams] = useSearchParams();
    // A read-only workspace: no setup (it writes), the day only.
    const { readOnly } = useWorkspaceState();
    const restart = params.has('restart-setup') && !readOnly;
    const restarted = React.useRef(false);
    React.useEffect(() => {
        if (!restart) {
            restarted.current = false;
            return;
        }
        // Once per visit of the link (`reset` changes each render).
        if (restarted.current) return;
        restarted.current = true;
        reset();
        setParams(
            (p) => {
                p.delete('restart-setup');
                return p;
            },
            { replace: true },
        );
    }, [reset, restart, setParams]);

    // Setup just finished here (the last step done or skipped): on to
    // Pulse, which says what it is. Not when it was already done.
    const navigate = useNavigate();
    const state = onboarding?.state;
    const before = React.useRef(state);
    React.useEffect(() => {
        const was = before.current;
        before.current = state;
        if (was === 'active' && state === 'completed') {
            void navigate('/pulse?welcome');
        }
    }, [navigate, state]);

    if (readOnly) return <Today />;
    if (!onboarding) return <Loading />;
    if (onboarding.state === 'active') {
        return (
            <Welcome
                onboarding={onboarding}
                onDismiss={() => dismiss(true)}
                onDone={markDone}
                onRefresh={refresh}
                onSkip={skip}
                onUnskip={unskip}
            />
        );
    }
    return (
        <Today
            onRedo={onboarding.state === 'completed' ? reset : undefined}
            onSetup={
                onboarding.state === 'dismissed'
                    ? () => dismiss(false)
                    : undefined
            }
        />
    );
};

export default Home;
