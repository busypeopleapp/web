import * as React from 'react';
import { useForm } from 'react-hook-form';

import {
    pollOptionSchema,
    type PollOptionValues,
} from '@busypeople/lib/chats/poll';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import { DateTime } from '@busypeople/lib/time/types';
import type { ChatsMessageOutput as Message } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormInput,
    FormRootError,
    FormSubmit,
} from '@busypeople/ui/components/form';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    useMemberName,
    useMembers,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Lock, Plus, Undo2 } from 'lucide-react';

interface IChatPollProps {
    /** The user may add an option (its author allows, it isn't full). */
    canAddOption?: boolean;
    /** The user may close it early (its author, admins). */
    canClose: boolean;
    /** The user may vote (a member who can write). */
    canVote: boolean;
    /** The poll message; its body is the question, shown above. */
    message: Message;
    /** Adds an option (not voting for it); rejects on failure. */
    onAddOption?: (text: string) => Promise<void>;
    /** Closes it early; rejects on failure. */
    onClose: () => Promise<void>;
    /** Votes (replacing the user's votes), or takes them back with none. */
    onVote: (options: number[]) => Promise<void>;
}

/** Adds an option to a poll: a new one, not one it has already. */
function AddOption({
    existing,
    onAdd,
}: {
    existing: string[];
    onAdd: (text: string) => Promise<void>;
}) {
    const { __ } = useI18N();
    const schema = React.useMemo(
        () =>
            pollOptionSchema(existing, {
                duplicate: __('This option is already there.'),
            }),
        [__, existing],
    );
    const form = useForm<PollOptionValues>({
        defaultValues: { text: '' },
        resolver: zodResolver(schema),
    });

    const onSubmit = async (values: PollOptionValues) => {
        try {
            await onAdd(values.text);
            form.reset({ text: '' });
        } catch (err) {
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('The option could not be added.'),
                });
            }
        }
    };

    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-1')}
            form={form}
            onSubmit={onSubmit}
        >
            <FormRootError />
            <div className={cn('flex', 'gap-2', 'items-end')}>
                <FormInput
                    className={cn('flex-1')}
                    control={form.control}
                    label={__('Another option')}
                    name="text"
                    required
                />
                <FormSubmit size="sm" variant="outline">
                    <Plus />
                    {__('Add')}
                </FormSubmit>
            </div>
        </Form>
    );
}

/**
 * A poll's options with their votes as bars and counts, who voted (unless
 * anonymous) and the user's own votes ticked. One choice votes on click;
 * several are ticked, then sent. Votes can be taken back, and the poll
 * closed early by its author and admins. A closed poll shows its results.
 * When its author allows, those who answer add options (without voting).
 */
function ChatPoll({
    canAddOption: addable,
    canClose: closable,
    canVote: votable,
    message,
    onAddOption,
    onClose,
    onVote,
}: IChatPollProps) {
    const { __, __n, locale } = useI18N();
    // A read-only workspace: its results only, no vote, option nor closing.
    const { readOnly } = useWorkspaceState();
    const canAddOption = addable && !readOnly;
    const canClose = closable && !readOnly;
    const canVote = votable && !readOnly;
    const memberName = useMemberName();
    const { workspaces: api } = useAPI();
    const { workspace } = useWorkspace();
    const poll = message.poll;
    const mine = React.useMemo(() => poll?.my_votes ?? [], [poll?.my_votes]);
    const [ticked, setTicked] = React.useState<number[]>(mine);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);
    const voters = useMembers(
        api,
        workspace?.id,
        poll?.options.flatMap((o) => o.voters ?? []) ?? [],
    );

    // The user's votes changed elsewhere (another device): start from them.
    React.useEffect(() => setTicked(mine), [mine]);

    if (!poll) return null;
    const open = !poll.closed && canVote;
    const total = poll.options.reduce((sum, o) => sum + o.votes, 0);
    const voted = mine.length > 0;

    const run = (action: () => Promise<void>, fallback: string) => {
        setBusy(true);
        setError(null);
        action()
            .catch((err: unknown) =>
                setError(getServiceError(err)?.message ?? fallback),
            )
            .finally(() => setBusy(false));
    };
    const vote = (options: number[]) =>
        run(() => onVote(options), __('The vote could not be saved.'));

    const pick = (index: number) => {
        if (!open || busy) return;
        if (!poll.multiple) {
            vote([index]);
            return;
        }
        setTicked((list) =>
            list.includes(index)
                ? list.filter((i) => i !== index)
                : [...list, index].sort((a, b) => a - b),
        );
    };

    const closes = poll.closes_at
        ? DateTime.fromISO(poll.closes_at)
              .setLocale(locale?.luxonCode ?? 'en-US')
              .toLocaleString(DateTime.DATETIME_MED)
        : null;
    const changed =
        ticked.length !== mine.length || ticked.some((i) => !mine.includes(i));

    return (
        <div
            className={cn(
                'border',
                'flex',
                'flex-col',
                'gap-2',
                'max-w-md',
                'mt-1',
                'p-3',
                'rounded-md',
            )}
            data-slot="chat-poll"
        >
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {[
                    poll.multiple ? __('Several choices') : __('One choice'),
                    poll.anonymous ? __('Anonymous') : null,
                    poll.open_options ? __('Open to new options') : null,
                    poll.closed
                        ? __('Closed')
                        : closes
                          ? __('Closes %s', closes)
                          : null,
                    __n('%d vote', '%d votes', total, total),
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
            <ul className={cn('flex', 'flex-col', 'gap-1')} role="list">
                {poll.options.map((option, index) => {
                    const share = total ? (option.votes / total) * 100 : 0;
                    const chosen = mine.includes(index);
                    const on = poll.multiple ? ticked.includes(index) : chosen;
                    const names = (option.voters ?? [])
                        .map((v) => memberName(voters[v]))
                        .join(', ');
                    return (
                        <li key={index}>
                            <button
                                aria-pressed={open ? on : undefined}
                                className={cn(
                                    'border',
                                    'flex',
                                    'flex-col',
                                    'gap-0.5',
                                    'overflow-hidden',
                                    'px-2',
                                    'py-1.5',
                                    'relative',
                                    'rounded-md',
                                    'text-left',
                                    'text-sm',
                                    'w-full',

                                    open && 'cursor-pointer',
                                    open && 'hover:border-foreground/40',
                                    on && 'border-primary',
                                )}
                                disabled={!open || busy}
                                title={names || undefined}
                                type="button"
                                onClick={() => pick(index)}
                            >
                                <span
                                    aria-hidden
                                    className={cn(
                                        'absolute',
                                        'bg-primary/10',
                                        'inset-y-0',
                                        'left-0',
                                    )}
                                    style={{ width: `${share}%` }}
                                />
                                <span
                                    className={cn(
                                        'flex',
                                        'gap-2',
                                        'items-center',
                                        'relative',
                                    )}
                                >
                                    {chosen && (
                                        <Check
                                            aria-label={__('Your vote')}
                                            className={cn(
                                                'size-3.5',
                                                'text-primary',
                                            )}
                                        />
                                    )}
                                    <span className={cn('flex-1')}>
                                        {option.text}
                                    </span>
                                    <span
                                        className={cn(
                                            'tabular-nums',
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {option.votes}
                                    </span>
                                </span>
                                {names && !poll.anonymous && (
                                    <span
                                        className={cn(
                                            'relative',
                                            'text-muted-foreground',
                                            'text-xs',
                                            'truncate',
                                        )}
                                    >
                                        {names}
                                    </span>
                                )}
                            </button>
                        </li>
                    );
                })}
            </ul>
            {canAddOption && onAddOption && !poll.closed && (
                <AddOption
                    existing={poll.options.map((o) => o.text)}
                    onAdd={onAddOption}
                />
            )}
            {error && (
                <p className={cn('text-destructive', 'text-xs')} role="alert">
                    {error}
                </p>
            )}
            {(open || (canClose && !poll.closed)) && (
                <div className={cn('flex', 'flex-wrap', 'gap-2')}>
                    {open && poll.multiple && (
                        <Button
                            disabled={busy || !changed || ticked.length === 0}
                            size="xs"
                            onClick={() => vote(ticked)}
                        >
                            {voted ? __('Change my vote') : __('Vote')}
                        </Button>
                    )}
                    {open && voted && (
                        <Button
                            disabled={busy}
                            size="xs"
                            variant="ghost"
                            onClick={() => vote([])}
                        >
                            <Undo2 />
                            {__('Take back my vote')}
                        </Button>
                    )}
                    {canClose && !poll.closed && (
                        <Button
                            confirmOnClick={{
                                message: __(
                                    'No one will be able to vote anymore.',
                                ),
                                title: __('Close this poll?'),
                            }}
                            disabled={busy}
                            size="xs"
                            variant="ghost"
                            onClick={() =>
                                run(
                                    onClose,
                                    __('The poll could not be closed.'),
                                )
                            }
                        >
                            <Lock />
                            {__('Close the poll')}
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

export { ChatPoll };
