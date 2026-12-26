import type { ICallBot } from '@busypeople/lib/chats/call-bots';
import { BotBadge } from '@busypeople/ui/components/bot-badge';
import { RemoveCallBot } from '@busypeople/ui/components/call-bots';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

interface ICallBotLinesProps {
    bots: ICallBot[];
    /** Removes one, or its invitation; absent when they may not. */
    onRemove?: (bot: ICallBot) => void;
}

/**
 * The bots of a call seen from outside it, apart from its people: where
 * each is, and removing it for those who may.
 */
function CallBotLines({ bots, onRemove }: ICallBotLinesProps) {
    const { __ } = useI18N();
    if (!bots.length) return null;
    return (
        <ul
            aria-label={__('Bots in the call')}
            className={cn('flex', 'flex-col', 'gap-1', 'w-full')}
            data-slot="call-bot-lines"
        >
            {bots.map((bot) => (
                <li
                    className={cn('flex', 'gap-2', 'items-center', 'text-sm')}
                    key={bot.id}
                >
                    <span className={cn('flex-1', 'min-w-0', 'wrap-anywhere')}>
                        {bot.name} <BotBadge />{' '}
                        <span
                            className={cn('text-muted-foreground', 'text-xs')}
                        >
                            {bot.state === 'invited'
                                ? __('Waiting for it to join…')
                                : bot.state === 'disconnected'
                                  ? __('It lost its connection.')
                                  : __('It is in the call.')}
                        </span>
                    </span>
                    {onRemove && (
                        <RemoveCallBot
                            bot={bot}
                            onRemove={() => onRemove(bot)}
                        />
                    )}
                </li>
            ))}
        </ul>
    );
}

export { CallBotLines };
