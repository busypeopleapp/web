import * as React from 'react';
import { useParams, useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    privateFailure,
    usePrivateAccess,
    usePrivateMessage,
} from '@busypeople/app/pages/workspace/chats/private-access';
import { PrivateAccessNotice } from '@busypeople/app/pages/workspace/chats/private-access-notice';
import {
    DirectChatReadOnlyError,
    useOpenDirect,
} from '@busypeople/app/pages/workspace/chats/use-open-direct';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { ReadOnlyNote } from '@busypeople/ui/components/read-only-note';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { useMember } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { isBot } from '@busypeople/ui/lib/member';
import { cn } from '@busypeople/ui/lib/utils';

import { Home, MessageCircle } from 'lucide-react';

/**
 * Opens the direct chat with someone, `/chats/with/<user id>`, in place of
 * this page: the existing one, else a new one. Says why when it can't. A
 * bot's isn't encrypted: it needs neither private chats nor encryption.
 */
const ChatWith = () => {
    const { __, __p } = useI18N();
    const { getLogger } = useLogger();
    const { userId = '' } = useParams();
    // A call to start there (from the palette).
    const call = useSearchParams()[0].get('call');
    const search = call === 'audio' || call === 'video' ? `?call=${call}` : '';
    const access = usePrivateAccess();
    const { workspaces: membersApi } = useAPI();
    const { workspace } = useWorkspace();
    // Asked only while private chats aren't ready: a bot's opens anyway.
    const {
        error: lookupFailed,
        former,
        member,
    } = useMember(
        membersApi,
        workspace?.id ?? '',
        access === 'ready' ? undefined : userId,
    );
    const toBot = !!member && isBot(member);
    const ready = access === 'ready' || toBot;
    // Someone (not a bot), or nobody known: private chats are needed.
    const needsPrivate = (!!member && !toBot) || lookupFailed || former;
    const privateMessage = usePrivateMessage();
    const { open } = useOpenDirect();
    const [error, setError] = React.useState<null | string>(null);
    // A read-only workspace, and no chat with them yet: none started.
    const [readOnly, setReadOnly] = React.useState(false);
    const started = React.useRef('');

    useCompactPage({
        breadcrumb: [
            { href: '/', icon: Home, label: __('Home') },
            {
                href: '/chats',
                icon: MessageCircle,
                label: __p('navigation', 'Chats'),
            },
            { label: __('New message') },
        ],
        title: __('New message'),
    });

    React.useEffect(() => {
        if (!ready || !userId || started.current === userId) {
            return;
        }
        started.current = userId;
        open(userId, { replace: true, search }).catch((err: unknown) => {
            if (err instanceof DirectChatReadOnlyError) {
                setReadOnly(true);
                return;
            }
            getLogger('@busypeople/app/pages/workspace/chats/with').debug(
                'failed to open a direct chat',
                describeError(err),
            );
            const reason = privateFailure(err);
            setError(
                reason
                    ? privateMessage(reason)
                    : (getServiceError(err)?.message ??
                          __('Failed to open the conversation.')),
            );
        });
    }, [__, getLogger, open, privateMessage, ready, search, userId]);

    if ((access === 'disabled' || access === 'setup') && needsPrivate) {
        return <PrivateAccessNotice reason={access} />;
    }
    if (readOnly) return <ReadOnlyNote />;
    if (error) {
        return (
            <p className={cn('text-destructive', 'text-sm')} role="alert">
                {error}
            </p>
        );
    }
    return <Skeleton className={cn('h-24', 'w-full')} />;
};

export default ChatWith;
