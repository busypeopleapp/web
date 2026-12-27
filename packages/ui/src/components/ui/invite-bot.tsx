import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@busypeople/ui/components/dropdown-menu';
import useCallableBots from '@busypeople/ui/hooks/calls/use-callable-bots';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useStorage from '@busypeople/ui/hooks/storage/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Bot, ChevronDown } from 'lucide-react';

/** Where the bot last chosen in the workspace is kept, on this device. */
const CHOICE_KEY = 'calls.bot';

/**
 * "Invite <bot>", in a call, for those who may: invites the bot last chosen
 * on this device, else the first one. Its menu lists the workspace's bots
 * that can join calls, to choose another one: that invites nobody yet.
 * Nothing while none is known to.
 */
function InviteBot({
    onInvite,
}: {
    /** Invites it (`name`, as said); done, or its failure said, once settled. */
    onInvite: (bot: string, name: string) => Promise<unknown>;
}) {
    const { __ } = useI18N();
    const store = useStorage();
    const nameOf = useMemberDisplayName();
    const { bots } = useCallableBots();
    const [chosen, setChosen] = React.useState(() =>
        store.get<string>(CHOICE_KEY),
    );
    const [inviting, setInviting] = React.useState(false);
    // The one chosen may be gone, or no longer able to.
    const bot = bots?.find((b) => b.user_id === chosen) ?? bots?.[0];
    if (!bots || !bot) return null;

    const choose = (id: string) => {
        setChosen(id);
        store.set(CHOICE_KEY, id, null);
    };
    const invite = async () => {
        setInviting(true);
        try {
            await onInvite(bot.user_id, nameOf(bot));
        } finally {
            setInviting(false);
        }
    };

    return (
        <div className={cn('flex', 'max-w-full')} data-slot="invite-bot">
            <Button
                className={cn('min-w-0', 'rounded-r-none')}
                disabled={inviting}
                type="button"
                variant="outline"
                onClick={() => void invite()}
            >
                <Bot />
                <span className={cn('max-w-40', 'truncate')}>
                    {__('Invite %s', nameOf(bot))}
                </span>
            </Button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        aria-label={__('Choose the bot to invite')}
                        className={cn('-ml-px', 'px-2', 'rounded-l-none')}
                        disabled={inviting}
                        type="button"
                        variant="outline"
                    >
                        <ChevronDown />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align="end"
                    className={cn(
                        'max-h-[min(50vh,24rem)]',
                        'max-w-72',
                        'overflow-y-auto',
                    )}
                    collisionPadding={16}
                    side="top"
                >
                    <DropdownMenuRadioGroup
                        value={bot.user_id}
                        onValueChange={choose}
                    >
                        {bots.map((b) => (
                            <DropdownMenuRadioItem
                                key={b.user_id}
                                value={b.user_id}
                            >
                                <span className={cn('min-w-0', 'truncate')}>
                                    {nameOf(b)}
                                </span>
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}

export { InviteBot };
