import { GuestFailureMessage } from '@busypeople/app/pages/guest/failure';
import { GuestGate } from '@busypeople/app/pages/guest/gate';
import { GuestLoading } from '@busypeople/app/pages/guest/loading';
import { useBuiltinBackgrounds } from '@busypeople/app/pages/workspace/chats/call-backgrounds';
import type {
    IGuestInvitation,
    IGuestSession,
} from '@busypeople/lib/guests/client';
import { GuestCall } from '@busypeople/ui/components/guest-call';
import CameraEffectsProvider from '@busypeople/ui/hooks/calls/camera-provider';
import useGuestCall from '@busypeople/ui/hooks/guests/use-call';
import type { IGuestEntry } from '@busypeople/ui/hooks/guests/use-session';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * A call someone outside the workspace is invited to
 * (`/guest/call#t=<token>`), once in.
 */
const GuestCallPage = () => (
    <GuestGate kind="call">
        {(visit) => (
            <CameraEffectsProvider>
                <LinkCall {...visit} />
            </CameraEffectsProvider>
        )}
    </GuestGate>
);

function LinkCall({
    fail,
    invitation,
    session,
    token,
}: {
    fail: IGuestEntry['fail'];
    invitation: IGuestInvitation;
    session: IGuestSession;
    token: string;
}) {
    const { __ } = useI18N();
    const backgrounds = useBuiltinBackgrounds();
    const { calls, failure, giveUp, join, load, status, step } = useGuestCall({
        fail,
        guest: invitation.guest,
        session: session.token,
        token,
    });
    if (status) {
        return (
            <GuestCall
                backgrounds={backgrounds}
                calls={calls}
                me={invitation.guest}
                status={status}
                step={step}
                workspace={invitation.workspace}
                onGiveUp={giveUp}
                onJoin={() => void join()}
            />
        );
    }
    if (failure) {
        return (
            <GuestFailureMessage
                failure={failure}
                title={__('The call could not be loaded')}
                onRetry={() => void load()}
            />
        );
    }
    return <GuestLoading />;
}

export default GuestCallPage;
