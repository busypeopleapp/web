import * as React from 'react';
import { useNavigate } from 'react-router';

import { isDefaultChannel } from '@busypeople/lib/chats/list';
import { isMuted } from '@busypeople/lib/chats/unread';
import { describeError } from '@busypeople/lib/error/describe';
import { DateTime } from '@busypeople/lib/time/types';
import type {
    ChatsChatOutput as Chat,
    ChatsChatOutputMembership as Membership,
    ChatsPatchPrefsInput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { Label } from '@busypeople/ui/components/label';
import {
    RadioGroup,
    RadioGroupItem,
} from '@busypeople/ui/components/radio-group';
import { Separator } from '@busypeople/ui/components/separator';
import useAPI from '@busypeople/ui/hooks/api/use';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { BellOff, BellRing, EyeOff } from 'lucide-react';

/** Mute durations offered, in hours. */
const MUTE_HOURS = [1, 8, 24, 24 * 7] as const;

interface INotificationsTabProps {
    chat: Chat & { membership: Membership };
    onChange: (chat: Chat) => void;
}

/**
 * The user's own settings for a chat, saved as they change: what notifies
 * them, muting for a while, and hiding the chat from the list.
 */
export function NotificationsTab({ chat, onChange }: INotificationsTabProps) {
    const { __, __n, locale } = useI18N();
    const { chats: api } = useAPI();
    const { remove } = useChats();
    const { workspace } = useWorkspace();
    const { getLogger } = useLogger();
    const navigate = useNavigate();
    const id = React.useId();
    const [error, setError] = React.useState<string | null>(null);
    const membership = chat.membership;
    const muted = isMuted({ ...membership, notify: 'all' });
    // A read-only workspace: the preferences show, none changes.
    const { readOnly } = useWorkspaceState();

    const save = (prefs: ChatsPatchPrefsInput, then?: () => void) => {
        if (!workspace) return;
        setError(null);
        api.chatsIdPrefsPatch(workspace.id, chat.id, prefs)
            .then((res) => {
                onChange({
                    ...chat,
                    membership: res.data as Membership,
                });
                then?.();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/chats/details:notifications',
                ).debug('failed to save chat preferences', {
                    chat: chat.id,
                    ...describeError(err),
                });
                setError(__('The change could not be saved.'));
            });
    };

    const until = membership.muted_until
        ? (DateTime.fromISO(membership.muted_until)
              .setLocale(locale?.luxonCode ?? 'en-US')
              .toLocaleString(DateTime.DATETIME_MED) ?? '')
        : '';

    const notifyOptions = [
        { label: __('All messages'), value: 'all' },
        { label: __('Mentions only'), value: 'mentions' },
        { label: __('Nothing'), value: 'none' },
    ] as const;

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}
            <div className={cn('flex', 'flex-col', 'gap-2')}>
                <h3
                    className={cn('font-medium', 'text-sm')}
                    id={`${id}-notify`}
                >
                    {__('Notify me about')}
                </h3>
                <RadioGroup
                    aria-labelledby={`${id}-notify`}
                    disabled={readOnly}
                    value={membership.notify}
                    onValueChange={(notify) =>
                        save({
                            notify: notify as ChatsPatchPrefsInput['notify'],
                        })
                    }
                >
                    {notifyOptions.map((o) => (
                        <div
                            className={cn('flex', 'gap-2', 'items-center')}
                            key={o.value}
                        >
                            <RadioGroupItem
                                id={`${id}-notify-${o.value}`}
                                value={o.value}
                            />
                            <Label htmlFor={`${id}-notify-${o.value}`}>
                                {o.label}
                            </Label>
                        </div>
                    ))}
                </RadioGroup>
            </div>
            {(muted || !readOnly) && <Separator />}
            {(muted || !readOnly) && (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <h3 className={cn('font-medium', 'text-sm')}>
                        {__('Mute')}
                    </h3>
                    {muted ? (
                        <div
                            className={cn(
                                'flex',
                                'flex-wrap',
                                'gap-2',
                                'items-center',
                            )}
                        >
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-sm',
                                )}
                            >
                                {until
                                    ? __('Muted until %s.', until)
                                    : __('Muted until you turn it back on.')}
                            </span>
                            {!readOnly && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => save({ muted: false })}
                                >
                                    <BellRing />
                                    {__('Unmute')}
                                </Button>
                            )}
                        </div>
                    ) : (
                        <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                            {MUTE_HOURS.map((hours) => (
                                <Button
                                    key={hours}
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        save({
                                            muted: true,
                                            muted_until: new Date(
                                                Date.now() + hours * 3_600_000,
                                            ).toISOString(),
                                        })
                                    }
                                >
                                    <BellOff />
                                    {hours < 24
                                        ? __n(
                                              '%d hour',
                                              '%d hours',
                                              hours,
                                              hours,
                                          )
                                        : __n(
                                              '%d day',
                                              '%d days',
                                              hours / 24,
                                              hours / 24,
                                          )}
                                </Button>
                            ))}
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => save({ muted: true })}
                            >
                                <BellOff />
                                {__('Until I turn it back on')}
                            </Button>
                        </div>
                    )}
                </div>
            )}
            {/* The default channel stays in everyone's list. */}
            {!isDefaultChannel(chat) && !readOnly && (
                <>
                    <Separator />
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-2',
                            'items-start',
                        )}
                    >
                        <p className={cn('text-muted-foreground', 'text-sm')}>
                            {__(
                                'A hidden chat leaves the list until someone writes in it again.',
                            )}
                        </p>
                        <Button
                            variant="outline"
                            onClick={() =>
                                save({ hidden: true }, () => {
                                    remove(chat.id);
                                    navigate('/chats');
                                })
                            }
                        >
                            <EyeOff />
                            {__('Hide from the list')}
                        </Button>
                    </div>
                </>
            )}
        </div>
    );
}
