import * as React from 'react';

import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { Phone, PhoneOff, Video } from 'lucide-react';

interface IIncomingCallProps {
    /**
     * Why it can't be answered right now (working hours): only Decline is
     * offered, and this said.
     */
    answerBlocked?: string;
    /** Who calls, as shown (an avatar and a name). */
    caller: React.ReactNode;
    /** Where: the chat's name. */
    chatName: string;
    onAnswer: (kind: 'audio' | 'video') => void;
    onDecline: () => void;
    /** Closed without answering: stops ringing here only. */
    onDismiss: () => void;
    open: boolean;
    video: boolean;
    /**
     * The workspace the call is in, when the window shows several (the
     * desktop's): said above the chat's name, on one line. Absent: not
     * said.
     */
    workspaceName?: string;
}

interface IAction {
    icon: React.ReactNode;
    key: string;
    label: string;
    onClick: () => void;
    variant: 'default' | 'destructive' | 'outline';
}

/**
 * The actions on one row when they fit there, labels whole; stacked full
 * width otherwise (the first, the main one, on top). Whether they fit is
 * measured, so long translations stack instead of being cut.
 */
function CallActions({ actions }: { actions: IAction[] }) {
    const box = React.useRef<HTMLDivElement>(null);
    const measure = React.useRef<HTMLDivElement>(null);
    // Equal widths if they fit, else a row from each label's width, else
    // stacked.
    const [layout, setLayout] = React.useState<'equal' | 'row' | 'stack'>(
        'equal',
    );
    const labels = actions.map((a) => a.label).join('|');

    React.useLayoutEffect(() => {
        const update = () => {
            if (!box.current || !measure.current) return;
            // Equal widths: each needs the widest label's room.
            const widths = [...measure.current.children].map(
                (c) => (c as HTMLElement).offsetWidth,
            );
            const gap =
                parseFloat(getComputedStyle(measure.current).columnGap) || 0;
            const gaps = gap * Math.max(0, widths.length - 1);
            const room = box.current.clientWidth;
            const equal = Math.max(0, ...widths) * widths.length + gaps;
            const natural = widths.reduce((sum, w) => sum + w, 0) + gaps;
            setLayout(
                equal <= room ? 'equal' : natural <= room ? 'row' : 'stack',
            );
        };
        update();
        const observer = new ResizeObserver(update);
        if (box.current) observer.observe(box.current);
        return () => observer.disconnect();
        // The labels: measured again when they change (another language).
    }, [/* effect dep */ labels]);

    // On a row: the main action last (right); stacked: first (top).
    const row = [...actions].reverse();
    const render = (a: IAction, className: string) => (
        <Button
            className={cn(className)}
            key={a.key}
            type="button"
            variant={a.variant}
            onClick={a.onClick}
        >
            {a.icon}
            {a.label}
        </Button>
    );

    return (
        <div className={cn('min-w-0', 'relative')} ref={box}>
            {/* The row's natural width, to tell whether it fits. */}
            <div
                aria-hidden
                className={cn(
                    'absolute',
                    'flex',
                    'gap-2',
                    'h-0',
                    'invisible',
                    'overflow-hidden',
                    'pointer-events-none',
                    'w-max',
                    'whitespace-nowrap',
                )}
                ref={measure}
            >
                {row.map((a) => render(a, cn('whitespace-nowrap')))}
            </div>
            {layout === 'stack' ? (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    {actions.map((a) =>
                        render(
                            a,
                            cn(
                                'h-auto',
                                'min-h-9',
                                'w-full',
                                'whitespace-normal',
                            ),
                        ),
                    )}
                </div>
            ) : (
                <div className={cn('flex', 'gap-2')}>
                    {row.map((a) =>
                        render(
                            a,
                            layout === 'equal'
                                ? cn('flex-1', 'min-w-0', 'whitespace-nowrap')
                                : cn('flex-auto', 'whitespace-nowrap'),
                        ),
                    )}
                </div>
            )}
        </div>
    );
}

/** Someone calls: answer (with or without video), or decline. */
export function IncomingCall({
    answerBlocked: blocked,
    caller,
    chatName,
    onAnswer,
    onDecline,
    onDismiss,
    open,
    video,
    workspaceName,
}: IIncomingCallProps) {
    const { __ } = useI18N();
    // A read-only workspace: calls aren't joined, only declined.
    const { readOnly } = useWorkspaceState();
    const answerBlocked = readOnly
        ? __('This workspace is read-only.')
        : blocked;
    // The main action first.
    const answers: IAction[] = [
        ...(video
            ? [
                  {
                      icon: <Video />,
                      key: 'video',
                      label: __('Answer with video'),
                      onClick: () => onAnswer('video'),
                      variant: 'default' as const,
                  },
              ]
            : []),
        {
            icon: <Phone />,
            key: 'audio',
            label: __('Answer'),
            onClick: () => onAnswer('audio'),
            variant: video ? ('outline' as const) : ('default' as const),
        },
    ];
    const actions: IAction[] = [
        ...(answerBlocked ? [] : answers),
        {
            icon: <PhoneOff />,
            key: 'decline',
            label: __('Decline'),
            onClick: onDecline,
            variant: 'destructive',
        },
    ];

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onDismiss()}>
            <DialogContent
                className={cn(
                    'grid-cols-[minmax(0,1fr)]',
                    'max-w-[min(440px,calc(100vw-2rem))]',
                    'min-w-[min(320px,calc(100vw-2rem))]',
                    'sm:max-w-[min(440px,calc(100vw-2rem))]',
                    'w-[min(440px,calc(100vw-2rem))]',
                )}
            >
                <DialogHeader>
                    <DialogTitle>
                        {video
                            ? __('Incoming video call')
                            : __('Incoming call')}
                    </DialogTitle>
                    <DialogDescription className={cn('min-w-0')}>
                        {workspaceName && (
                            // One line, a long name cut, whole on hover;
                            // read as a sentence.
                            <span
                                className={cn(
                                    'block',
                                    'font-medium',
                                    'truncate',
                                )}
                                data-slot="incoming-call-workspace"
                                title={workspaceName}
                            >
                                <span className={cn('sr-only')}>
                                    {__('In the workspace %s', workspaceName)}
                                </span>
                                <span aria-hidden>{workspaceName}</span>
                            </span>
                        )}
                        <span className={cn('block', 'wrap-break-word')}>
                            {chatName}
                        </span>
                    </DialogDescription>
                </DialogHeader>
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'items-center',
                        'min-w-0',
                        'py-2',
                        'text-center',
                        'w-full',
                    )}
                    data-slot="incoming-call-caller"
                >
                    {caller}
                </div>
                {answerBlocked && (
                    <p
                        className={cn(
                            'text-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                        data-slot="incoming-call-blocked"
                    >
                        {answerBlocked}
                    </p>
                )}
                <CallActions actions={actions} />
            </DialogContent>
        </Dialog>
    );
}
