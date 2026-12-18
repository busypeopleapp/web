import * as React from 'react';

import { useBuiltinBackgrounds } from '@busypeople/app/pages/workspace/chats/call-backgrounds';
import { useCallBackgrounds } from '@busypeople/app/pages/workspace/chats/use-call-backgrounds';
import type {
    CallBackground,
    ICallSetup,
} from '@busypeople/lib/chats/call-setup';
import {
    deviceProblemOf,
    type IDeviceProblems,
    NO_DEVICE_PROBLEMS,
} from '@busypeople/lib/chats/media-problem';
import { describeError } from '@busypeople/lib/error/describe';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { CallBackgrounds } from '@busypeople/ui/components/call-backgrounds';
import { CallDeviceFields } from '@busypeople/ui/components/call-device-fields';
import { CallMicLevel } from '@busypeople/ui/components/call-mic-level';
import { CallSoundFields } from '@busypeople/ui/components/call-sound-fields';
import { CallVolumeFields } from '@busypeople/ui/components/call-volume-fields';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@busypeople/ui/components/card';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import type { CallDeviceKind } from '@busypeople/ui/hooks/calls/context';
import useCalls from '@busypeople/ui/hooks/calls/use';
import useCameraProcessing from '@busypeople/ui/hooks/calls/use-camera-processing';
import useDeviceProblemText from '@busypeople/ui/hooks/calls/use-device-problem-text';
import useMediaDevices from '@busypeople/ui/hooks/calls/use-media-devices';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { LocalMedia } from '@busypeople/ui/lib/call-local-media';
import {
    loadCallSetup,
    saveCallSetup,
} from '@busypeople/ui/lib/call-setup-storage';
import { playCallSound } from '@busypeople/ui/lib/call-sounds';
import { playTestSound } from '@busypeople/ui/lib/call-test-sound';
import { cn } from '@busypeople/ui/lib/utils';

import { Volume2, VideoOff } from 'lucide-react';

/**
 * The user's call choices on this device, to change and try at any time:
 * the camera as others see it (with its background, centered or not), the
 * microphone's level, a test sound on the speaker, and whether calls ask
 * first. Saved as they change; the camera and microphone are open only
 * while it's shown. `devicesOnly`: the camera, microphone and speaker, and
 * the background when the browser can apply one (Home's "Get set up").
 */
export function CallSettings({
    devicesOnly = false,
}: {
    devicesOnly?: boolean;
}) {
    const { __ } = useI18N();
    const { getLogger } = useLogger();
    const { active } = useCalls();
    const processing = useCameraProcessing();
    const applyProcessing = processing.apply;
    const builtins = useBuiltinBackgrounds();
    const backgrounds = useCallBackgrounds();
    const refreshBackgrounds = backgrounds.refresh;
    const [choices, setChoices] = React.useState<ICallSetup>(loadCallSetup);
    const choicesRef = React.useRef(choices);
    const media = React.useRef<LocalMedia | null>(null);
    // Left the page: a device started late is stopped.
    const closed = React.useRef(false);
    const [stream, setStream] = React.useState<MediaStream | null>(null);
    // Bumped when the stream's tracks change (another device or effect).
    const [tracks, setTracks] = React.useState(0);
    const [problems, setProblems] =
        React.useState<IDeviceProblems>(NO_DEVICE_PROBLEMS);
    const problem = useDeviceProblemText()(problems);
    const [failed, setFailed] = React.useState(false);
    const [testing, setTesting] = React.useState(false);
    const devices = useMediaDevices(!!stream);

    const change = (update: Partial<ICallSetup>) => {
        const next = { ...choicesRef.current, ...update };
        choicesRef.current = next;
        setChoices(next);
        saveCallSetup(next);
    };

    // The camera and microphone while on the page, with the choices.
    React.useEffect(() => {
        let cancelled = false;
        closed.current = false;
        const initial = choicesRef.current;
        void LocalMedia.open(true, {
            camera: initial.camera,
            microphone: initial.microphone,
        }).then(async ({ media: opened, problems: found }) => {
            if (cancelled) {
                opened?.stop();
                return;
            }
            media.current = opened;
            setProblems(found);
            if (!opened) return;
            opened.onTrack = () => setTracks((n) => n + 1);
            setStream(opened.stream);
            const ok = await applyProcessing(
                opened,
                initial.background,
                initial.centered,
            );
            if (!cancelled) setFailed(!ok);
        });
        return () => {
            cancelled = true;
            closed.current = true;
            media.current?.stop();
            media.current = null;
        };
        // Opened once: later changes go through the handlers.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    React.useEffect(() => refreshBackgrounds(), [refreshBackgrounds]);

    const pickDevice = (kind: CallDeviceKind, id?: string) => {
        change({ [kind]: id });
        if (kind === 'speaker') return;
        // Neither started at first: this one may now.
        const opened = media.current ?? LocalMedia.empty();
        const had = !!(
            kind === 'camera'
                ? opened.stream.getVideoTracks()
                : opened.stream.getAudioTracks()
        ).length;
        const switching =
            kind === 'camera' ? opened.setCamera(id) : opened.setMicrophone(id);
        void switching
            .then(() => {
                if (closed.current) {
                    opened.stop();
                    return;
                }
                if (!media.current) {
                    media.current = opened;
                    opened.onTrack = () => setTracks((n) => n + 1);
                    setStream(opened.stream);
                }
                setProblems((p) => ({ ...p, [kind]: null }));
                setTracks((n) => n + 1);
            })
            .catch((err: unknown) => {
                if (!had)
                    setProblems((p) => ({
                        ...p,
                        [kind]: deviceProblemOf(err),
                    }));
                getLogger('@busypeople/app/pages/common:calls').debug(
                    'could not switch a device',
                    describeError(err),
                );
            });
    };

    const process = async (background: CallBackground, centered: boolean) => {
        const ok = await applyProcessing(media.current, background, centered);
        setFailed(!ok);
        change(
            ok
                ? { background, centered }
                : { background: { kind: 'none' }, centered: false },
        );
    };

    // The camera as sent: another device or effect is another track.
    const track = stream?.getVideoTracks()[0];
    const preview = React.useCallback(
        (video: HTMLVideoElement | null) => {
            if (video)
                video.srcObject = track ? new MediaStream([track]) : null;
        },
        // `tracks`: the stream's tracks changed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [track, tracks],
    );

    return (
        <div className={cn('flex', 'flex-col', 'gap-4')}>
            {active && (
                <Alert>
                    <AlertDescription>
                        {__(
                            'You are in a call: changes here apply to your next calls. Use the call’s buttons to change this one.',
                        )}
                    </AlertDescription>
                </Alert>
            )}
            <div
                className={cn(
                    'gap-4',
                    'grid',
                    !devicesOnly && 'lg:grid-cols-2',
                )}
            >
                <Card>
                    <CardHeader>
                        <CardTitle>{__('Devices')}</CardTitle>
                        <CardDescription>
                            {__('Check how you appear and sound.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className={cn('flex', 'flex-col', 'gap-4')}>
                        <div
                            className={cn(
                                'aspect-video',
                                'bg-black',
                                'flex',
                                'items-center',
                                'justify-center',
                                'overflow-hidden',
                                'rounded-md',
                            )}
                        >
                            {track ? (
                                <video
                                    aria-label={__('Your camera')}
                                    autoPlay
                                    className={cn(
                                        '-scale-x-100',
                                        'h-full',
                                        'object-contain',
                                        'w-full',
                                    )}
                                    muted
                                    playsInline
                                    ref={preview}
                                />
                            ) : (
                                <VideoOff
                                    className={cn('size-8', 'text-white/60')}
                                />
                            )}
                        </div>
                        {problem && (
                            <Alert>
                                <AlertDescription>{problem}</AlertDescription>
                            </Alert>
                        )}
                        <CallMicLevel key={tracks} stream={stream} />
                        <CallDeviceFields
                            devices={devices}
                            selected={choices}
                            video
                            onDevice={pickDevice}
                        />
                        <Button
                            className={cn('self-start')}
                            disabled={testing}
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setTesting(true);
                                void playTestSound(choices.speaker).finally(
                                    () => setTesting(false),
                                );
                            }}
                        >
                            <Volume2 />
                            {__('Play a test sound')}
                        </Button>
                    </CardContent>
                </Card>
                <div className={cn('flex', 'flex-col', 'gap-4')}>
                    {processing.supported && (
                        <Card>
                            <CardHeader>
                                <CardTitle>{__('Background')}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <CallBackgrounds
                                    builtins={builtins}
                                    centered={choices.centered}
                                    custom={backgrounds.custom}
                                    failed={failed}
                                    selected={choices.background}
                                    onCentered={(on) =>
                                        void process(choices.background, on)
                                    }
                                    onSelect={(b) =>
                                        void process(b, choices.centered)
                                    }
                                />
                            </CardContent>
                        </Card>
                    )}
                    {/* The rest of the settings: on the Calls page. */}
                    {!devicesOnly && (
                        <>
                            <Card>
                                <CardHeader>
                                    <CardTitle>
                                        {__('Sounds and volume')}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent
                                    className={cn('flex', 'flex-col', 'gap-6')}
                                >
                                    <CallVolumeFields
                                        volumes={choices.volumes}
                                        onChange={(kind, volume) =>
                                            change({
                                                volumes: {
                                                    ...choicesRef.current
                                                        .volumes,
                                                    [kind]: volume,
                                                },
                                            })
                                        }
                                    />
                                    <CallSoundFields
                                        sounds={choices.sounds}
                                        onChange={(kind, id) =>
                                            change({
                                                sounds: {
                                                    ...choicesRef.current
                                                        .sounds,
                                                    [kind]: id,
                                                },
                                            })
                                        }
                                        onPlay={(kind, id) =>
                                            void playCallSound(
                                                kind,
                                                id,
                                                choicesRef.current.volumes
                                                    .notifications,
                                                choicesRef.current.speaker,
                                            )
                                        }
                                    />
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent
                                    className={cn(
                                        'flex',
                                        'gap-3',
                                        'items-center',
                                        'justify-between',
                                    )}
                                >
                                    <Label
                                        className={cn(
                                            'flex',
                                            'flex-col',
                                            'gap-1',
                                            'items-start',
                                        )}
                                        htmlFor="call-ask-first"
                                    >
                                        {__('Ask before each call')}
                                        <span
                                            className={cn(
                                                'font-normal',
                                                'text-muted-foreground',
                                                'text-sm',
                                            )}
                                        >
                                            {__(
                                                'Check your devices and background before joining.',
                                            )}
                                        </span>
                                    </Label>
                                    <Switch
                                        checked={!choices.remember}
                                        id="call-ask-first"
                                        onCheckedChange={(on) =>
                                            change({ remember: !on })
                                        }
                                    />
                                </CardContent>
                            </Card>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
