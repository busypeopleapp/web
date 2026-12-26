import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { projectsByName } from '@busypeople/lib/projects/groups';
import { zChatsPostCallBotInput } from '@busypeople/server/zod/zod.gen';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Form,
    FormField,
    FormRootError,
    FormSelect,
    FormSubmit,
} from '@busypeople/ui/components/form';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import { ProjectPicker } from '@busypeople/ui/components/project-picker';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import type { IBotInvitation } from '@busypeople/ui/hooks/calls/context';
import { useCallBotFailure } from '@busypeople/ui/hooks/calls/use-call-bot-actions';
import useCallableBots from '@busypeople/ui/hooks/calls/use-callable-bots';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useMemberDisplayName } from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { Bot } from 'lucide-react';
import * as z from 'zod';

const LOGGER = '@busypeople/ui/components/invite-bot';

// An empty project: none.
const schema = z.object({
    bot: zChatsPostCallBotInput.shape.bot,
    project: z.union([z.literal(''), z.uuid()]),
});
type InviteBotValues = z.infer<typeof schema>;

interface IInviteBotProps {
    /** Invites it (`name`, as said); a rejection is said on the form. */
    onInvite: (name: string, invitation: IBotInvitation) => Promise<void>;
}

/**
 * "Invite a bot", in a call, for those who may: one of the workspace's bots
 * that can join calls, and the project the call is about if any.
 */
function InviteBot({ onInvite }: IInviteBotProps) {
    const { __ } = useI18N();
    const [open, setOpen] = React.useState(false);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button type="button" variant="outline">
                    <Bot />
                    {__('Invite a bot')}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                aria-label={__('Invite a bot')}
                className={cn(
                    'flex',
                    'flex-col',
                    'gap-3',
                    'max-h-[min(70vh,36rem)]',
                    'overflow-y-auto',
                    'w-80',
                )}
                collisionPadding={16}
                data-slot="invite-bot"
                side="top"
            >
                <InviteForm
                    onInvite={async (name, invitation) => {
                        await onInvite(name, invitation);
                        setOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

function InviteForm({ onInvite }: IInviteBotProps) {
    const { __, __p, locale } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id;
    const nameOf = useMemberDisplayName();
    const failure = useCallBotFailure();
    const { bots, failed } = useCallableBots();
    const { data } = useAPIQuery(
        () =>
            workspaceId
                ? api.projectsMyGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, workspaceId],
        LOGGER,
    );
    const projects = projectsByName(
        (data?.list ?? []).filter((p) => !p.archived_at),
        locale.luxonCode,
    );
    const form = useForm<InviteBotValues>({
        defaultValues: { bot: '', project: '' },
        resolver: zodResolver(schema),
    });
    // The only one there is: picked already.
    const only = bots?.length === 1 ? bots[0]!.user_id : null;
    React.useEffect(() => {
        if (only && !form.getValues('bot')) form.setValue('bot', only);
    }, [form, only]);
    const picked = useWatch({ control: form.control, name: 'bot' });
    const summary = bots?.find((b) => b.user_id === picked)?.bot?.summary;

    const onSubmit = async ({ bot, project }: InviteBotValues) => {
        const member = bots?.find((b) => b.user_id === bot);
        try {
            await onInvite(member ? nameOf(member) : '', {
                bot,
                project: project || null,
            });
        } catch (err) {
            form.setError('root', { message: failure(err) });
        }
    };

    if (failed) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {__('The bots could not be loaded.')}
                </AlertDescription>
            </Alert>
        );
    }
    if (!bots) return <Skeleton className={cn('h-24', 'w-full')} />;
    if (!bots.length) {
        return (
            <p className={cn('text-sm')}>
                {__(
                    'No bot of this workspace can join calls. A workspace admin can add an integration that does.',
                )}
            </p>
        );
    }
    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-3')}
            form={form}
            onSubmit={onSubmit}
        >
            <p className={cn('text-muted-foreground', 'text-xs')}>
                {__(
                    'Everyone in the call is told, and asked: it gets the audio only of those who accept.',
                )}
            </p>
            <FormRootError />
            <FormSelect
                control={form.control}
                controlClassName={cn('w-full')}
                description={summary || undefined}
                label={__p('member-kind', 'Bot')}
                name="bot"
                options={bots.map((b) => ({
                    label: nameOf(b),
                    value: b.user_id,
                }))}
                placeholder={__('Pick a bot…')}
                required
            />
            {projects.length > 0 && (
                <FormField
                    control={form.control}
                    description={__(
                        'The bot is told which project the call is about, if it sees it.',
                    )}
                    label={__('Project (optional)')}
                    name="project"
                >
                    {({ field, id, invalid }) => (
                        <ProjectPicker
                            id={id}
                            invalid={invalid}
                            projects={[
                                { id: '', name: __('No project') },
                                ...projects,
                            ]}
                            value={field.value}
                            onValueChange={field.onChange}
                        />
                    )}
                </FormField>
            )}
            <div>
                <FormSubmit size="sm">{__p('call-bot', 'Invite')}</FormSubmit>
            </div>
        </Form>
    );
}

export { InviteBot };
