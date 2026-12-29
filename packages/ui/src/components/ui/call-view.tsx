import * as React from 'react';

import { callBots, type ICallBot } from '@busypeople/lib/chats/call-bots';
import { callGuests } from '@busypeople/lib/chats/calls';
import { screenKey } from '@busypeople/lib/chats/sfu';
import { Button } from '@busypeople/ui/components/button';
import {
    CallBackgrounds,
    type IBuiltinBackgroundItem,
    type ICustomBackgrounds,
} from '@busypeople/ui/components/call-backgrounds';
import { CallBots } from '@busypeople/ui/components/call-bots';
import { CallDevicesMenu } from '@busypeople/ui/components/call-devices-menu';
import { CallPanel } from '@busypeople/ui/components/call-panel';
import { CallSetupDialog } from '@busypeople/ui/components/call-setup-dialog';
import { CallVolumeFields } from '@busypeople/ui/components/call-volume-fields';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import type { ICallSessionValue } from '@busypeople/ui/hooks/calls/context';
import useDeviceProblemText from '@busypeople/ui/hooks/calls/use-device-problem-text';
import useMediaDevices from '@busypeople/ui/hooks/calls/use-media-devices';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { callOthers } from '@busypeople/ui/lib/call-people';
import { cn } from '@busypeople/ui/lib/utils';

import { ImageIcon, Volume2 } from 'lucide-react';

interface ICallViewProps {
    /** Someone's avatar, for a tile without camera. */
    avatarOf: (user: string) => React.ReactNode;
    /**
     * The backgrounds offered; `refresh` is called when they are about to
     * show.
     */
    backgrounds: {
        builtins: IBuiltinBackgroundItem[];
        custom?: ICustomBackgrounds;
        refresh?: () => void;
    };
    calls: ICallSessionValue;
    /** More controls of the call, after its own. */
    controls?: React.ReactNode;
    /** A private chat's call: not end-to-end encrypted, and said so. */
    encryptedChat?: boolean;
    /** Over the app, or the page itself (see `CallPanel`). */
    layout?: 'floating' | 'page';
    /** The user, as the call's participants name them. */
    me?: string;
    /** Someone's name, from their id in the call. */
    nameOf: (user: string) => string;
    /** Ends it for everyone; absent when the user may not. */
    onEnd?: () => void;
    /**
     * Invites a bot that didn't join again; absent when the user may not.
     */
    onInviteBot?: (bot: ICallBot) => void;
    /** Removes a bot, or its invitation; absent when the user may not. */
    onRemoveBot?: (bot: ICallBot) => void;
    /** The call's chat, beside the video; absent: none. */
    side?: React.ReactNode;
    /** Messages in the call's chat. */
    sideCount?: number;
    /** What the call is about (its chat's name, opening it). */
    title: React.ReactNode;
}

/**
 * The call the user is in and the choices before it (devices and
 * background), from a call session. Who the others are is its user's to
 * say: members and guests know them differently.
 */
export function CallView({
    avatarOf,
    backgrounds,
    calls,
    controls,
    encryptedChat = false,
    layout,
    me,
    nameOf,
    onEnd,
    onInviteBot,
    onRemoveBot,
    side,
    sideCount,
    title,
}: ICallViewProps) {
    const { __ } = useI18N();
    const { active, setup } = calls;
    const others = active ? callOthers(active, me) : [];
    const guests = active ? callGuests(active.call) : null;
    // Screens being shared (one per call), each a tile of its own.
    const screens = active
        ? active.remote.filter((r) => r.screen && !r.muted.screen)
        : [];

    // Devices and backgrounds: in the setup before a call, and in it.
    const devices = useMediaDevices(!!(setup?.local ?? active?.local));
    const { builtins, custom, refresh: refreshBackgrounds } = backgrounds;
    const settingUp = !!setup;
    React.useEffect(() => {
        if (settingUp) refreshBackgrounds?.();
    }, [refreshBackgrounds, settingUp]);
    const pickDevice = (
        kind: 'camera' | 'microphone' | 'speaker',
        id?: string,
    ) => void calls.setDevice(kind, id).catch(() => undefined);
    const picker = (
        selected: Parameters<typeof calls.setBackground>[0],
        failed: boolean,
        centered: boolean,
    ) => (
        <CallBackgrounds
            builtins={builtins}
            centered={centered}
            custom={custom}
            failed={failed}
            selected={selected}
            onCentered={(on) => void calls.setCentered(on)}
            onSelect={(b) => void calls.setBackground(b)}
        />
    );
    const deviceProblemText = useDeviceProblemText();

    return (
        <>
            <CallSetupDialog
                backgrounds={
                    setup && calls.backgroundsSupported
                        ? picker(
                              setup.choices.background,
                              setup.backgroundFailed,
                              setup.choices.centered,
                          )
                        : undefined
                }
                devices={devices}
                local={setup?.local ?? null}
                open={!!setup}
                problem={setup ? deviceProblemText(setup.deviceProblems) : null}
                selected={{
                    camera: setup?.choices.camera,
                    microphone: setup?.choices.microphone,
                    speaker: setup?.choices.speaker,
                }}
                video={setup?.kind === 'video'}
                onCancel={calls.cancelSetup}
                onDevice={pickDevice}
                onJoin={calls.confirmSetup}
            />
            {active && (
                <CallPanel
                    bots={
                        <CallBots
                            bots={callBots(active.call)}
                            consents={active.consents}
                            left={active.botLeft}
                            me={me}
                            nameOf={nameOf}
                            onAnswer={calls.answerBot}
                            onClearLeft={calls.clearBotLeft}
                            onInviteAgain={onInviteBot}
                            onRemove={onRemoveBot}
                        />
                    }
                    camera={active.camera}
                    chat={title}
                    controls={
                        <>
                            <CallDevicesMenu
                                devices={devices}
                                selected={active.devices}
                                video={active.kind === 'video'}
                                onSelect={pickDevice}
                            />
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        aria-label={__('Volume')}
                                        size="icon"
                                        title={__('Volume')}
                                        type="button"
                                        variant="outline"
                                    >
                                        <Volume2 />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent
                                    className={cn('w-72')}
                                    side="top"
                                >
                                    <CallVolumeFields
                                        volumes={calls.volumes}
                                        onChange={calls.setVolume}
                                    />
                                </PopoverContent>
                            </Popover>
                            {active.kind === 'video' &&
                                calls.backgroundsSupported && (
                                    <Popover
                                        onOpenChange={(open) =>
                                            open && refreshBackgrounds?.()
                                        }
                                    >
                                        <PopoverTrigger asChild>
                                            <Button
                                                aria-label={__('Background')}
                                                size="icon"
                                                title={__('Background')}
                                                type="button"
                                                variant="outline"
                                            >
                                                <ImageIcon />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent
                                            className={cn(
                                                'max-h-[min(70vh,36rem)]',
                                                'overflow-y-auto',
                                                'w-80',
                                            )}
                                            side="top"
                                        >
                                            {picker(
                                                active.background,
                                                active.backgroundFailed,
                                                active.centered,
                                            )}
                                        </PopoverContent>
                                    </Popover>
                                )}
                            {controls}
                        </>
                    }
                    deviceProblems={active.deviceProblems}
                    encryptedChat={encryptedChat}
                    featured={active.featured}
                    layout={layout}
                    local={active.local}
                    microphone={active.microphone}
                    note={
                        active.screenTakenBy
                            ? __(
                                  '%s is now sharing their screen.',
                                  nameOf(active.screenTakenBy),
                              )
                            : null
                    }
                    people={[
                        ...screens.map((r) => ({
                            avatar: null,
                            key: screenKey(r.key),
                            name: __('%s’s screen', nameOf(r.user)),
                            screen: true,
                            speaking: false,
                            stream: r.screen ?? undefined,
                            video: true,
                        })),
                        ...others.map((o) => ({
                            avatar: avatarOf(o.user),
                            external: guests?.has(o.user),
                            key: o.key,
                            name: nameOf(o.user),
                            speaking: o.level >= 20,
                            stream: o.stream,
                            video: o.video,
                        })),
                    ]}
                    problem={active.problem}
                    reconnecting={active.reconnecting}
                    selfAvatar={me ? avatarOf(me) : null}
                    sharing={!!active.screen}
                    side={side}
                    sideCount={sideCount}
                    speaker={active.devices.speaker}
                    startedAt={active.call.started_at}
                    video={active.kind === 'video'}
                    volume={calls.volumes.calls}
                    onEnd={onEnd}
                    onLeave={() => void calls.leave()}
                    onPin={calls.pin}
                    onToggleCamera={calls.toggleCamera}
                    onToggleMicrophone={calls.toggleMicrophone}
                    onToggleScreen={
                        calls.screenSharing
                            ? () => void calls.toggleScreen()
                            : undefined
                    }
                />
            )}
        </>
    );
}
