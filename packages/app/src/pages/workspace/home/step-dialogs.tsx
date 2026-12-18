import * as React from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';

import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { CallSettings } from '@busypeople/app/pages/common/call-settings';
import { EncryptionSetup } from '@busypeople/app/pages/common/encryption/setup';
import { IdentitySection } from '@busypeople/app/pages/common/preferences/identity';
import { RegionSection } from '@busypeople/app/pages/common/preferences/region';
import {
    helloSchema,
    type HelloValues,
} from '@busypeople/app/pages/workspace/home/hello-schema';
import type { OnboardingStep } from '@busypeople/app/pages/workspace/home/use-onboarding';
import { projectPath } from '@busypeople/app/pages/workspace/projects/project-tab';
import { newMessageId } from '@busypeople/lib/chats/timeline';
import { describeError } from '@busypeople/lib/error/describe';
import { setServiceErrors } from '@busypeople/lib/form/set-service-errors';
import type { ChatsChatOutput } from '@busypeople/server/client/api';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Form,
    FormRootError,
    FormSelect,
    FormSubmit,
    FormTextarea,
} from '@busypeople/ui/components/form';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAuth from '@busypeople/ui/hooks/auth/use';
import useE2EE from '@busypeople/ui/hooks/e2ee/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import {
    useMember,
    useMemberDisplayName,
} from '@busypeople/ui/hooks/members/use-member';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { DEVICE_ZONE } from '@busypeople/ui/lib/time-zone';
import { cn } from '@busypeople/ui/lib/utils';

import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';

/** The steps done in a popup here (the calendar app has its own). */
export type DialogStep = Exclude<OnboardingStep, 'calendar_app' | 'palette'>;

/** The workspace's projects, those the user is in marked; admins join. */
function ProjectsStep() {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    // The server lets only admins add members (themselves too).
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const workspaceId = workspace?.id ?? '';
    const [round, setRound] = React.useState(0);
    const [joining, setJoining] = React.useState<null | string>(null);
    const { data } = useAPIQuery(
        async () => {
            if (!workspaceId) return { data: null };
            const [all, mine] = await Promise.all([
                api.projectsGet(workspaceId, 'items=0-49', undefined, 'hide'),
                api.projectsMyGet(workspaceId),
            ]);
            const ids = new Set(mine.data.list.map((p) => p.id));
            return {
                data: all.data.list.map((p) => ({
                    joined: ids.has(p.id),
                    project: p,
                })),
            };
        },
        [api, /* effect dep */ round, workspaceId],
        '@busypeople/app/pages/workspace/home:projects-step',
    );

    const join = (id: string, name: string) => {
        if (!user) return;
        setJoining(id);
        api.projectsIdMembersUserIdPut(workspaceId, id, user.id)
            .then(() => {
                toast.success(__('You joined %s.', name));
                setRound((r) => r + 1);
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/home:projects-step',
                ).debug('failed to join', describeError(err));
                toast.error(__('You could not join %s.', name));
            })
            .finally(() => setJoining(null));
    };

    if (!data) return <Skeleton className={cn('h-32', 'w-full')} />;
    if (!data.length) {
        return (
            <p className={cn('text-muted-foreground', 'text-sm')}>
                {__('The workspace has no project yet.')}
            </p>
        );
    }
    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            {!isAdmin && (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__(
                        'A project’s admins add its members: ask them to add you to the ones you work on.',
                    )}
                </p>
            )}
            <ul
                className={cn(
                    'border',
                    'divide-y',
                    'max-h-80',
                    'overflow-y-auto',
                    'rounded-lg',
                )}
            >
                {data.map(({ joined, project }) => (
                    <li
                        className={cn(
                            'flex',
                            'gap-3',
                            'items-center',
                            'px-3',
                            'py-2',
                            'text-sm',
                        )}
                        key={project.id}
                    >
                        <span className={cn('flex-1', 'min-w-0', 'truncate')}>
                            {project.name}
                        </span>
                        {joined ? (
                            <Button asChild size="sm" variant="ghost">
                                <Link to={projectPath(project.slug)}>
                                    {__('Open')}
                                </Link>
                            </Button>
                        ) : isAdmin ? (
                            <Button
                                disabled={joining === project.id}
                                size="sm"
                                variant="outline"
                                onClick={() => join(project.id, project.name)}
                            >
                                {__('Join the project')}
                            </Button>
                        ) : (
                            <span
                                className={cn(
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__('Not in it')}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}

/**
 * The time zone, from the settings; "Save" keeps the one shown even when
 * nothing was changed (this device's, until another is picked), so the
 * step is done.
 */
function TimeZoneStep({ onSaved }: { onSaved: () => void }) {
    const { __ } = useI18N();
    const { users: api } = useAPI();
    const { updateUser, user } = useAuth();
    const { getLogger } = useLogger();
    const [saving, setSaving] = React.useState(false);
    const save = () => {
        setSaving(true);
        api.usersMePatch({ time_zone: user?.time_zone ?? DEVICE_ZONE })
            .then((res) => {
                updateUser({ time_zone: res.data.time_zone ?? null });
                toast.success(__('Time zone saved.'));
                onSaved();
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/workspace/home:time-zone',
                ).debug('failed to save the time zone', describeError(err));
                toast.error(__('The time zone could not be saved.'));
            })
            .finally(() => setSaving(false));
    };
    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            <RegionSection />
            <DialogFooter>
                <Button disabled={saving} onClick={save}>
                    {__('Save')}
                </Button>
            </DialogFooter>
        </div>
    );
}

/**
 * Says hello in a public channel the user is in (#general first): the
 * message is theirs to change, sent from here.
 */
function HelloStep({
    channels,
    onSent,
}: {
    channels: ChatsChatOutput[];
    onSent: () => void;
}) {
    const { __, __p } = useI18N();
    const { chats: api, workspaces } = useAPI();
    const { workspace } = useWorkspace();
    const { user } = useAuth();
    const { getLogger } = useLogger();
    const displayName = useMemberDisplayName();
    const workspaceId = workspace?.id ?? '';
    const { member } = useMember(workspaces, workspaceId, user?.id ?? '');
    const form = useForm<HelloValues>({
        defaultValues: { body: '', chat: channels[0]?.id ?? '' },
        resolver: zodResolver(helloSchema),
    });
    // Once the name is known: a first message to start from.
    const filled = React.useRef(false);
    React.useEffect(() => {
        if (!member || filled.current) return;
        filled.current = true;
        form.setValue(
            'body',
            // A wave first, whatever the language.
            `👋 ${__(
                'Hi everyone! I’m %s, glad to be here.',
                member.first_name || displayName(member),
            )}`,
        );
    }, [__, displayName, form, member]);

    const send = async (values: HelloValues) => {
        const chat = channels.find((c) => c.id === values.chat);
        try {
            if (chat && !chat.membership) {
                await api.chatsIdJoinPost(workspaceId, values.chat);
            }
            await api.chatsIdMessagesPost(workspaceId, values.chat, {
                body: values.body,
                id: newMessageId(),
            });
            toast.success(__('Your message was sent.'));
            onSent();
        } catch (err) {
            getLogger('@busypeople/app/pages/workspace/home:hello').debug(
                'failed to say hello',
                describeError(err),
            );
            if (!setServiceErrors(form, err)) {
                form.setError('root', {
                    message: __('Your message could not be sent.'),
                });
            }
        }
    };

    if (!channels.length) {
        return (
            <div className={cn('flex', 'flex-col', 'gap-3')}>
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('You aren’t in a public channel yet.')}
                </p>
                <Button asChild className={cn('self-start')} variant="outline">
                    <Link to="/chats/directory">
                        {__('Browse the channels')}
                    </Link>
                </Button>
            </div>
        );
    }
    return (
        <Form
            className={cn('flex', 'flex-col', 'gap-4')}
            form={form}
            onSubmit={send}
        >
            <FormRootError />
            <FormSelect
                control={form.control}
                label={__p('hello-form', 'Channel')}
                name="chat"
                options={channels.map((c) => ({
                    label: `#${c.name ?? ''}`,
                    value: c.id,
                }))}
            />
            <FormTextarea
                control={form.control}
                label={__p('hello-form', 'Message')}
                name="body"
                required
                rows={4}
            />
            <DialogFooter>
                <FormSubmit>{__('Send')}</FormSubmit>
            </DialogFooter>
        </Form>
    );
}

/**
 * A "Get set up" step done in a popup, without leaving Home: the user's
 * name, their time zone, encryption on this device, their projects, a
 * hello in a channel. `onClose` once closed (the checklist reads again).
 */
export function StepDialog({
    channels,
    onClose,
    onDone,
    step,
}: {
    /** Public channels to say hello in, #general first. */
    channels: ChatsChatOutput[];
    onClose: () => void;
    /** A step the app checks itself, done (the calls one). */
    onDone: (step: OnboardingStep) => void;
    step: DialogStep | null;
}) {
    const { __ } = useI18N();
    const { status } = useE2EE();
    const titles: Record<DialogStep, string> = {
        calls: __('Set up your camera and microphone'),
        encryption: __('Turn on encryption on this device'),
        hello: __('Say hello'),
        profile: __('Set your name'),
        projects: __('Join your projects'),
        time_zone: __('Choose your time zone'),
    };
    const descriptions: Record<DialogStep, string> = {
        calls: __(
            'Pick them, look at yourself and check the level as you speak, play a test sound, and choose a background if you like. Your choices are kept on this device.',
        ),
        encryption: __('Needed to read direct messages and private groups.'),
        hello: __('Introduce yourself to the team.'),
        profile: __('So the team knows who you are.'),
        projects: __('The projects you work on.'),
        time_zone: __('Dates and times show in it, and others see your time.'),
    };

    return (
        <Dialog open={!!step} onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className={cn('max-h-[90vh]', 'overflow-y-auto', 'sm:max-w-xl')}
            >
                {step && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{titles[step]}</DialogTitle>
                            <DialogDescription>
                                {descriptions[step]}
                            </DialogDescription>
                        </DialogHeader>
                        {/* The settings' own sections, their heading
                            hidden: the popup's title says it. */}
                        <div
                            className={cn(
                                '[&_[data-slot=preferences-section]>div:first-child]:sr-only',
                            )}
                        >
                            {step === 'profile' && <IdentitySection />}
                            {step === 'time_zone' && (
                                <TimeZoneStep onSaved={onClose} />
                            )}
                            {step === 'encryption' && (
                                <div
                                    className={cn('flex', 'flex-col', 'gap-3')}
                                >
                                    <EncryptionSetup />
                                    {status === 'ready' && (
                                        <Button
                                            asChild
                                            className={cn('self-start')}
                                            variant="outline"
                                        >
                                            <Link to="/preferences/encryption">
                                                {__('Manage your devices')}
                                            </Link>
                                        </Button>
                                    )}
                                </div>
                            )}
                            {step === 'calls' && (
                                <div
                                    className={cn('flex', 'flex-col', 'gap-4')}
                                >
                                    <CallSettings devicesOnly />
                                    <DialogFooter>
                                        <Button
                                            onClick={() => {
                                                onDone('calls');
                                                onClose();
                                            }}
                                        >
                                            {__('It works')}
                                        </Button>
                                    </DialogFooter>
                                </div>
                            )}
                            {step === 'projects' && <ProjectsStep />}
                            {step === 'hello' && (
                                <HelloStep
                                    channels={channels}
                                    onSent={onClose}
                                />
                            )}
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
