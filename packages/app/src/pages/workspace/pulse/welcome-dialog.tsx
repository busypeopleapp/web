import { Link, useSearchParams } from 'react-router';

import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import {
    Activity,
    CalendarDays,
    FolderKanban,
    Gauge,
    Hash,
    House,
    UserPlus,
} from 'lucide-react';

/**
 * Pulse, shown to a member who just finished setting up (`?welcome`): what
 * each part says, and that Home is now their day. Closed, the parameter
 * leaves the address.
 */
export function PulseWelcomeDialog() {
    const { __, __p } = useI18N();
    const [params, setParams] = useSearchParams();
    const open = params.has('welcome');
    const close = () =>
        setParams(
            (p) => {
                p.delete('welcome');
                return p;
            },
            { replace: true },
        );

    const parts = [
        {
            icon: Activity,
            text: __(
                'Activity: what changed lately in your projects and pages, and who joined.',
            ),
        },
        {
            icon: FolderKanban,
            text: __('Projects: how each of your projects is moving along.'),
        },
        {
            icon: Gauge,
            text: __(
                'Figures: open tasks, tasks done this week, pages waiting for review, your events this week.',
            ),
        },
        {
            icon: CalendarDays,
            text: __('Your calendar this week.'),
        },
        {
            icon: Hash,
            text: __('Active channels: where the team talks most lately.'),
        },
        {
            icon: UserPlus,
            text: __('New here: the latest people to join.'),
        },
    ];

    return (
        <Dialog open={open} onOpenChange={(next) => !next && close()}>
            <DialogContent data-slot="pulse-welcome">
                <DialogHeader>
                    <DialogTitle>
                        {__(
                            'You’re all set: this is %s',
                            __p('navigation', 'Pulse'),
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            'Pulse shows how your team is doing, at a glance. Come back to it from the menu.',
                        )}
                    </DialogDescription>
                </DialogHeader>
                <ul className={cn('flex', 'flex-col', 'gap-3')}>
                    {parts.map(({ icon: Icon, text }) => (
                        <li
                            className={cn(
                                'flex',
                                'gap-3',
                                'items-start',
                                'text-sm',
                            )}
                            key={text}
                        >
                            <Icon
                                aria-hidden
                                className={cn(
                                    'mt-0.5',
                                    'shrink-0',
                                    'size-4',
                                    'text-muted-foreground',
                                )}
                            />
                            {text}
                        </li>
                    ))}
                </ul>
                <p
                    className={cn(
                        'bg-muted/60',
                        'flex',
                        'gap-3',
                        'items-start',
                        'px-3',
                        'py-2',
                        'rounded-md',
                        'text-sm',
                    )}
                >
                    <House
                        aria-hidden
                        className={cn('mt-0.5', 'shrink-0', 'size-4')}
                    />
                    {__(
                        'Home is now your day: what needs you, your agenda, your tasks and your unread chats.',
                    )}
                </p>
                <DialogFooter>
                    <Button asChild variant="outline">
                        <Link to="/">{__('Go to my day')}</Link>
                    </Button>
                    <Button onClick={close}>{__('Explore Pulse')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
