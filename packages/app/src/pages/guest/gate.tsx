import type * as React from 'react';

import { GuestFailureMessage } from '@busypeople/app/pages/guest/failure';
import InvalidLink from '@busypeople/app/pages/guest/invalid-link';
import { GuestLoading } from '@busypeople/app/pages/guest/loading';
import { useGuestLink } from '@busypeople/app/pages/guest/use-guest-link';
import type {
    GuestInvitationKind,
    IGuestInvitation,
    IGuestSession,
} from '@busypeople/lib/guests/client';
import { GuestEntry } from '@busypeople/ui/components/guest-entry';
import useGuestSession, {
    type IGuestEntry,
} from '@busypeople/ui/hooks/guests/use-session';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A guest who is in: what they came for, and as whom. */
interface IGuestVisit {
    fail: IGuestEntry['fail'];
    invitation: IGuestInvitation;
    session: IGuestSession;
    /** The link's token. */
    token: string;
}

interface IGuestGateProps {
    /** What they came for, once in. */
    children: (visit: IGuestVisit) => React.ReactNode;
    /** What the page shows: the link of something else isn't valid here. */
    kind: GuestInvitationKind;
}

/**
 * Lets someone outside the workspace in, from the link of their mail
 * (`/guest/page#t=<token>`): the code sent to their email and their name
 * first, unless this browser already has their session.
 */
export function GuestGate(props: IGuestGateProps) {
    const { token } = useGuestLink();
    if (!token)
        return (
            <Narrow>
                <InvalidLink />
            </Narrow>
        );
    return <OpenGate {...props} key={token} token={token} />;
}

/** As wide as a form, whatever the page shows once in. */
function Narrow({ children }: React.PropsWithChildren) {
    return (
        <div className={cn('max-w-xl', 'mx-auto', 'w-full')}>{children}</div>
    );
}

function OpenGate({
    children,
    kind,
    token,
}: IGuestGateProps & { token: string }) {
    const { __ } = useI18N();
    const { fail, failure, invitation, retry, session, ...actions } =
        useGuestSession(token);

    if (failure) {
        return (
            <Narrow>
                <GuestFailureMessage
                    failure={failure}
                    title={__('The invitation could not be loaded')}
                    onRetry={retry}
                />
            </Narrow>
        );
    }
    if (!invitation)
        return (
            <Narrow>
                <GuestLoading />
            </Narrow>
        );
    if (invitation.kind !== kind)
        return (
            <Narrow>
                <InvalidLink />
            </Narrow>
        );
    if (!session?.name) {
        return (
            <Narrow>
                <GuestEntry
                    {...actions}
                    invitation={invitation}
                    verified={session !== null}
                />
            </Narrow>
        );
    }
    return children({ fail, invitation, session, token });
}
