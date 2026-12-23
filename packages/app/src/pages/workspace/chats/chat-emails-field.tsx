import * as React from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import type { ChatsPutNotificationsInputEmailEnum as Email } from '@busypeople/server/client/api';
import {
    Field,
    FieldDescription,
    FieldError,
    FieldTitle,
} from '@busypeople/ui/components/field';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@busypeople/ui/components/toggle-group';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

/**
 * How the user is told by email about the chat messages they didn't read
 * in the workspace's channels and topics (mentions, followed threads;
 * never direct messages nor groups, which are end-to-end encrypted):
 * a little after they arrive, in a daily digest, or never. Saved as it
 * changes: a field of the notification emails card, out of its form.
 */
export function ChatEmailsField() {
    const { __, __p } = useI18N();
    const { chats: api } = useAPI();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const [email, setEmail] = React.useState<Email | null>(null);
    const [error, setError] = React.useState<null | string>(null);
    const workspaceId = workspace?.id;

    React.useEffect(() => {
        if (!workspaceId) return;
        let cancelled = false;
        api.chatsNotificationsGet(workspaceId)
            .then((res) => {
                if (!cancelled) setEmail(res.data.email as Email);
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                getLogger('@busypeople/app/pages/workspace/chats:emails').debug(
                    'failed to read the chat emails setting',
                    describeError(err),
                );
                setError(__('The setting could not be loaded.'));
            });
        return () => {
            cancelled = true;
        };
    }, [__, api, getLogger, workspaceId]);

    const change = (next: Email) => {
        if (!workspaceId) return;
        const before = email;
        setEmail(next);
        setError(null);
        api.chatsNotificationsPut(workspaceId, { email: next })
            .then(() => toast.success(__('Chat emails saved.')))
            .catch((err: unknown) => {
                getLogger('@busypeople/app/pages/workspace/chats:emails').debug(
                    'failed to save the chat emails setting',
                    {
                        ...describeError(err),
                    },
                );
                setEmail(before);
                toast.error(__('The change could not be saved.'));
            });
    };

    const options: { label: string; value: Email }[] = [
        {
            label: __('Soon after, hourly at most'),
            value: 'batched',
        },
        { label: __('One digest a day'), value: 'daily' },
        { label: __p('email-mode', 'Never'), value: 'off' },
    ];

    return (
        <Field data-slot="chat-emails-field">
            <FieldTitle>{__('Chat messages')}</FieldTitle>
            <FieldDescription>
                {__(
                    'Emails about the messages you didn’t read in this workspace’s channels: mentions and threads you follow.',
                )}{' '}
                {/* The daily digest is sent even to a member online. */}
                {email === 'batched' && (
                    <>{__('Never while you’re online.')} </>
                )}
                {__(
                    'Direct messages, groups and private channels are end-to-end encrypted: they are never in emails.',
                )}
            </FieldDescription>
            {email === null && !error ? (
                <Skeleton className={cn('h-10', 'w-80')} />
            ) : (
                <ToggleGroup
                    aria-label={__('Chat messages')}
                    // The field stretches its children.
                    className={cn('flex-wrap', 'max-w-fit')}
                    disabled={email === null}
                    type="single"
                    value={email ?? ''}
                    onValueChange={(v) => {
                        if (v) change(v as Email);
                    }}
                >
                    {options.map((o) => (
                        <ToggleGroupItem
                            className={cn('flex-none')}
                            key={o.value}
                            value={o.value}
                        >
                            {o.label}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            )}
            {error && <FieldError>{error}</FieldError>}
        </Field>
    );
}
