import type { MentionInvite } from '@busypeople/app/pages/workspace/chats/use-mention-invites';
import { Button } from '@busypeople/ui/components/button';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { UserPlus, X } from 'lucide-react';

interface IMentionInvitePromptProps {
    /** The user may add members to the channel: "Invite them" shows. */
    canInvite: boolean;
    invite: MentionInvite;
    onDismiss: () => void;
    onInvite: () => void;
}

/**
 * Under a message the user sent: who it mentions outside the channel, with
 * "Invite them" when they may add members, then "Added to the channel" or
 * why not. Only the user sees it; it's never sent.
 */
export function MentionInvitePrompt({
    canInvite,
    invite,
    onDismiss,
    onInvite,
}: IMentionInvitePromptProps) {
    const { __, __n } = useI18N();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const members = useMembers(api, workspace?.id, invite.users);
    const memberName = useMemberName();

    const [first] = invite.users;
    const member = first ? members[first] : null;
    const name = memberName(member);
    const others = invite.users.length - 1;
    // A bot only hears mentions in chats it's a member of.
    const bot = !others && member?.kind === 'bot';

    const text = (() => {
        switch (invite.state) {
            case 'added':
                return __('Added to the channel.');
            case 'failed':
                return (
                    invite.reason ||
                    __('They could not be added to the channel.')
                );
            default:
                if (bot) {
                    return __(
                        '%s isn’t in this channel, so it didn’t get your message.',
                        name,
                    );
                }
                return others
                    ? __n(
                          '%s and %d other aren’t in this channel.',
                          '%s and %d others aren’t in this channel.',
                          others,
                          name,
                          others,
                      )
                    : __('%s isn’t in this channel.', name);
        }
    })();

    return (
        <div
            className={cn(
                'flex',
                'flex-wrap',
                'gap-x-2',
                'gap-y-1',
                'items-center',
                'pl-13',
                'pr-2',
                'py-1',
                'text-muted-foreground',
                'text-xs',
            )}
            data-slot="mention-invite"
            role="status"
        >
            <UserPlus aria-hidden className={cn('shrink-0', 'size-3.5')} />
            <span
                className={cn(invite.state === 'failed' && 'text-destructive')}
            >
                {text}
            </span>
            {canInvite &&
                (invite.state === 'ask' || invite.state === 'adding') && (
                    <Button
                        className={cn('h-auto', 'p-0', 'text-xs')}
                        disabled={invite.state === 'adding'}
                        type="button"
                        variant="link"
                        onClick={onInvite}
                    >
                        {bot ? __('Add it') : __('Invite them')}
                    </Button>
                )}
            <span className={cn('italic')}>{__('Only you see this.')}</span>
            <Button
                aria-label={__('Dismiss')}
                className={cn('ml-auto', 'size-5')}
                size="icon-xs"
                title={__('Dismiss')}
                type="button"
                variant="ghost"
                onClick={onDismiss}
            >
                <X aria-hidden />
            </Button>
        </div>
    );
}
