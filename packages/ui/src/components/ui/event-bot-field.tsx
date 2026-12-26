import type { WorkspacesWorkspaceMemberOutput as Member } from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Adds a bot to an event's attendees, one at most: invited to its call each
 * time it starts. Without a call, says that the bot does nothing.
 */
function EventBotField({
    bots,
    chosen,
    hasCall,
    onPick,
}: {
    /** The workspace's bots that can join calls. */
    bots: Member[];
    /** The event has a bot already. */
    chosen: boolean;
    hasCall: boolean;
    onPick: (bot: string) => void;
}) {
    const { __ } = useI18N();
    const nameOf = useMemberDisplayName();
    if (chosen) {
        return hasCall ? (
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__(
                    'The bot is invited each time the call starts. It gets the audio only of the people who accept.',
                )}
            </p>
        ) : (
            <Alert data-slot="event-bot-no-call" variant="warning">
                <AlertDescription>
                    {__(
                        'This event has no call: the bot will do nothing. Add a call, or remove the bot.',
                    )}
                </AlertDescription>
            </Alert>
        );
    }
    if (!hasCall || !bots.length) return null;
    return (
        // Never holds a value: the bot picked goes in the list above.
        <Select value="" onValueChange={onPick}>
            <SelectTrigger
                aria-label={__('Add a bot to the call')}
                className={cn('w-full')}
            >
                <SelectValue placeholder={__('Add a bot to the call')} />
            </SelectTrigger>
            <SelectContent>
                {bots.map((bot) => (
                    <SelectItem key={bot.user_id} value={bot.user_id}>
                        {nameOf(bot)}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

export { EventBotField };
