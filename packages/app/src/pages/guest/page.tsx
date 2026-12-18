import { GuestFailureMessage } from '@busypeople/app/pages/guest/failure';
import { GuestGate } from '@busypeople/app/pages/guest/gate';
import { GuestLoading } from '@busypeople/app/pages/guest/loading';
import type {
    IGuestInvitation,
    IGuestSession,
} from '@busypeople/lib/guests/client';
import { GuestPage } from '@busypeople/ui/components/guest-page';
import useGuestPage from '@busypeople/ui/hooks/guests/use-page';
import type { IGuestEntry } from '@busypeople/ui/hooks/guests/use-session';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * A page someone outside the workspace is invited to read
 * (`/guest/page#t=<token>`), once in.
 */
const GuestPagePage = () => (
    <GuestGate kind="page">{(visit) => <SharedPage {...visit} />}</GuestGate>
);

function SharedPage({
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
    const { decide, failure, files, load, newer, page } = useGuestPage({
        fail,
        session: session.token,
        token,
    });
    if (page) {
        return (
            <GuestPage
                files={files}
                newer={newer}
                page={page}
                workspace={invitation.workspace}
                onDecide={decide}
                onShowNewer={load}
            />
        );
    }
    if (failure) {
        return (
            <GuestFailureMessage
                failure={failure}
                title={__('The page could not be loaded')}
                onRetry={() => void load()}
            />
        );
    }
    return <GuestLoading />;
}

export default GuestPagePage;
