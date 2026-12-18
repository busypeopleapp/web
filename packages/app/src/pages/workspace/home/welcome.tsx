import * as React from 'react';

import { usePalette } from '@busypeople/app/layouts/palette/context';
import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import {
    ConnectDialog,
    type IConnectTarget,
} from '@busypeople/app/pages/workspace/calendar/connect-dialog';
import { CalendarStartCard } from '@busypeople/app/pages/workspace/home/calendar-start';
import { MeetTeamCard } from '@busypeople/app/pages/workspace/home/meet-team';
import { StayInTouchCard } from '@busypeople/app/pages/workspace/home/stay-in-touch';
import {
    type DialogStep,
    StepDialog,
} from '@busypeople/app/pages/workspace/home/step-dialogs';
import { useGreeting } from '@busypeople/app/pages/workspace/home/use-greeting';
import type {
    IOnboarding,
    OnboardingStep,
} from '@busypeople/app/pages/workspace/home/use-onboarding';
import { WhereToStartCard } from '@busypeople/app/pages/workspace/home/where-to-start';
import { isDefaultChannel } from '@busypeople/lib/chats/list';
import { shortcutModifier } from '@busypeople/lib/keyboard/platform';
import { Button } from '@busypeople/ui/components/button';
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import useChats from '@busypeople/ui/hooks/chats/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkHours from '@busypeople/ui/hooks/work-hours/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { DEVICE_ZONE } from '@busypeople/ui/lib/time-zone';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, EyeOff } from 'lucide-react';

/**
 * The steps in the order shown: the work first (projects, the team), then
 * the profile and this device, the optional ones last.
 */
const ORDER: OnboardingStep[] = [
    'projects',
    'hello',
    'profile',
    'time_zone',
    'encryption',
    'palette',
    'calls',
    'calendar_app',
];

/** Nice to have, not needed to work. */
const OPTIONAL = new Set<OnboardingStep>(['calendar_app', 'calls']);

/** A time zone as people read it: `America/New York`. */
function zoneName(zone: string): string {
    return zone.replaceAll('_', ' ');
}

interface IWelcomeProps {
    onboarding: IOnboarding;
    onDismiss: () => void;
    /** A step the app checks itself, done (the calls one). */
    onDone: (step: OnboardingStep) => void;
    /** Reads the checklist again (a step done in a popup). */
    onRefresh: () => void;
    onSkip: (step: OnboardingStep) => void;
    onUnskip: (step: OnboardingStep) => void;
}

/**
 * Home for a member new to the workspace: a welcome, the steps to get set
 * up (each done from its button or skipped), the team, and their day.
 * Once every step is done or skipped, or they hide it, Home is their day.
 */
export function Welcome({
    onboarding,
    onDismiss,
    onDone,
    onRefresh,
    onSkip,
    onUnskip,
}: IWelcomeProps) {
    const { __, __n, __p } = useI18N();
    const { workspace } = useWorkspace();
    const { chats } = useChats();
    const { today } = useGreeting();
    // Without a time zone of their own: the device's here, the
    // workspace's for the server and the others.
    const workHours = useWorkHours();
    useCompactPage({
        actions: [
            {
                className: cn('bg-transparent', 'text-foreground'),
                icon: EyeOff,
                label: __('Hide setup'),
                onClick: onDismiss,
            },
        ],
        description: today,
        title: __('Welcome to %s', workspace?.name ?? ''),
    });
    const [openStep, setOpenStep] = React.useState<DialogStep | null>(null);
    const palette = usePalette();
    // ⌘K, or Ctrl+K.
    const paletteKeys = `${shortcutModifier(
        typeof navigator === 'undefined'
            ? ''
            : navigator.platform || navigator.userAgent,
    )}K`;
    const [showDone, setShowDone] = React.useState(false);
    const [connecting, setConnecting] = React.useState<IConnectTarget | null>(
        null,
    );

    // Where to say hello: the workspace's default channel (#general, maybe
    // renamed), else the first public channel, else the channels to browse.
    const channels = [...chats.values()].filter(
        (c) => c.kind === 'channel' && c.visibility === 'public',
    );
    const general =
        channels.find(isDefaultChannel) ??
        channels.find((c) => /general|général/i.test(c.name ?? '')) ??
        channels[0];

    const labels: Record<
        OnboardingStep,
        { action: string; again: string; hint: string; title: string }
    > = {
        calendar_app: {
            action: __('Connect'),
            again: __('Connect another'),
            hint: __('Your events on your phone or computer, in two minutes.'),
            title: __('Add your calendar to your phone'),
        },
        calls: {
            action: __p('onboarding', 'Check'),
            again: __('Check again'),
            hint: __('See and hear how you come across in calls.'),
            title: __('Set up your camera and microphone'),
        },
        encryption: {
            action: __('Set up'),
            again: __p('onboarding', 'Manage'),
            hint: __('Needed to read direct messages and private groups.'),
            title: __('Turn on encryption on this device'),
        },
        hello: {
            action: __('Say hello'),
            again: __('Open the chat'),
            hint: general
                ? __('Introduce yourself in %s.', `#${general.name ?? ''}`)
                : __('Introduce yourself to the team.'),
            title: __('Say hello'),
        },
        palette: {
            action: __('Try it'),
            again: __('Try it'),
            hint: __(
                'Press %s, or the field atop each menu: go anywhere, find anything, act.',
                paletteKeys,
            ),
            title: __('Find anything with %s', paletteKeys),
        },
        profile: {
            action: __('Edit'),
            again: __p('onboarding', 'Change'),
            hint: __('So the team knows who you are.'),
            title: __('Set your name'),
        },
        projects: {
            action: __('Browse projects'),
            again: __('Browse projects'),
            hint: __('Join the projects you work on.'),
            title: __('Join your projects'),
        },
        time_zone: {
            action: __('Choose'),
            again: __p('onboarding', 'Change'),
            hint: !workHours.ready
                ? __('Dates and times show in it, and others see your time.')
                : DEVICE_ZONE === workHours.hours.time_zone
                  ? __(
                        'For now, the workspace’s: %s.',
                        zoneName(workHours.hours.time_zone),
                    )
                  : __(
                        'For now, %s on this device, and the workspace’s (%s) for the others.',
                        zoneName(DEVICE_ZONE),
                        zoneName(workHours.hours.time_zone),
                    ),
            title: __('Choose your time zone'),
        },
    };
    // Steps this version knows how to show, in its order.
    const steps = onboarding.steps
        .filter((s): s is typeof s & { key: OnboardingStep } => s.key in labels)
        .sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
    const done = steps.filter((s) => s.status !== 'todo').length;
    const total = steps.length || 1;
    // Those done or skipped, folded: what's left stands out.
    const shown = showDone ? steps : steps.filter((s) => s.status === 'todo');

    return (
        <div className={cn('flex', 'flex-col', 'gap-6')}>
            <WhereToStartCard />
            <div className={cn('gap-4', 'grid', 'lg:grid-cols-[1.4fr_1fr]')}>
                <Card className={cn('gap-3')}>
                    <CardHeader>
                        <CardTitle className={cn('text-base')}>
                            {__('Get set up')}
                        </CardTitle>
                        <CardDescription>
                            {__('%d of %d done', done, total)}
                        </CardDescription>
                        <CardAction>
                            <span className={cn('sr-only')}>
                                {__('%d of %d done', done, total)}
                            </span>
                        </CardAction>
                    </CardHeader>
                    <CardContent className={cn('flex', 'flex-col', 'gap-3')}>
                        <div
                            aria-hidden
                            className={cn(
                                'bg-muted',
                                'h-1.5',
                                'overflow-hidden',
                                'rounded-full',
                            )}
                        >
                            <div
                                className={cn(
                                    'bg-primary',
                                    'h-full',
                                    'transition-[width]',
                                )}
                                style={{ width: `${(done / total) * 100}%` }}
                            />
                        </div>
                        <ol className={cn('flex', 'flex-col')}>
                            {shown.map(({ key, status }) => {
                                const l = labels[key];
                                const finished = status !== 'todo';
                                // Done: the same place, to change it.
                                const again = status === 'done';
                                const actionLabel = again ? l.again : l.action;
                                const variant = again ? 'ghost' : 'outline';
                                // In a popup, without leaving Home.
                                const act = (
                                    <Button
                                        size="sm"
                                        variant={variant}
                                        onClick={() =>
                                            key === 'calendar_app'
                                                ? setConnecting({
                                                      tab: 'caldav',
                                                  })
                                                : key === 'palette'
                                                  ? (palette.open(),
                                                    onDone('palette'))
                                                  : setOpenStep(key)
                                        }
                                    >
                                        {actionLabel}
                                    </Button>
                                );
                                return (
                                    <li
                                        className={cn(
                                            'border-b',
                                            'flex',
                                            'flex-wrap',
                                            'gap-3',
                                            'items-center',
                                            'last:border-b-0',
                                            'py-2.5',
                                        )}
                                        data-status={status}
                                        key={key}
                                    >
                                        <span
                                            aria-hidden
                                            className={cn(
                                                'border',
                                                'flex',
                                                'items-center',
                                                'justify-center',
                                                'rounded-full',
                                                'shrink-0',
                                                'size-5',

                                                status === 'done' && [
                                                    'bg-primary',
                                                    'border-primary',
                                                    'text-primary-foreground',
                                                ],
                                            )}
                                        >
                                            {status === 'done' && (
                                                <Check
                                                    className={cn('size-3')}
                                                />
                                            )}
                                        </span>
                                        <span
                                            className={cn(
                                                'flex',
                                                'flex-1',
                                                'flex-col',
                                                'min-w-40',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'font-medium',
                                                    'text-sm',
                                                    finished && [
                                                        'line-through',
                                                        'text-muted-foreground',
                                                    ],
                                                )}
                                            >
                                                {l.title}
                                                {OPTIONAL.has(key) && (
                                                    <span
                                                        className={cn(
                                                            // Not struck through with the title.
                                                            'font-normal',
                                                            'inline-block',
                                                            'ml-2',
                                                            'text-muted-foreground',
                                                            'text-xs',
                                                        )}
                                                    >
                                                        {__p(
                                                            'onboarding',
                                                            'Optional',
                                                        )}
                                                    </span>
                                                )}
                                            </span>
                                            <span
                                                className={cn(
                                                    'text-muted-foreground',
                                                    'text-xs',
                                                )}
                                            >
                                                {status === 'skipped'
                                                    ? __('Skipped')
                                                    : status === 'done'
                                                      ? __('Done')
                                                      : l.hint}
                                            </span>
                                        </span>
                                        {again && act}
                                        {status === 'skipped' && (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => onUnskip(key)}
                                            >
                                                {__p('onboarding', 'Undo')}
                                            </Button>
                                        )}
                                        {!finished && (
                                            <span
                                                className={cn('flex', 'gap-1')}
                                            >
                                                {act}
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => onSkip(key)}
                                                >
                                                    {__('Skip')}
                                                </Button>
                                            </span>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                        {done > 0 && (
                            <Button
                                className={cn('self-start')}
                                size="sm"
                                variant="ghost"
                                onClick={() => setShowDone((v) => !v)}
                            >
                                {showDone
                                    ? __('Hide the steps done')
                                    : __n(
                                          'Show the %d step done',
                                          'Show the %d steps done',
                                          done,
                                          done,
                                      )}
                            </Button>
                        )}
                    </CardContent>
                </Card>
                <MeetTeamCard />
            </div>
            <div className={cn('gap-4', 'grid', 'lg:grid-cols-2')}>
                <CalendarStartCard />
                <StayInTouchCard />
            </div>
            <ConnectDialog
                target={connecting}
                onOpenChange={(open) => {
                    if (open) return;
                    setConnecting(null);
                    onRefresh();
                }}
            />
            <StepDialog
                channels={
                    general
                        ? [general, ...channels.filter((c) => c !== general)]
                        : []
                }
                step={openStep}
                onClose={() => {
                    setOpenStep(null);
                    onRefresh();
                }}
                onDone={onDone}
            />
        </div>
    );
}
