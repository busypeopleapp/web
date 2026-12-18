import * as React from 'react';

import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import { CallDeviceFields } from '@busypeople/ui/components/call-device-fields';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Label } from '@busypeople/ui/components/label';
import type { CallDeviceKind } from '@busypeople/ui/hooks/calls/context';
import type { IMediaDevices } from '@busypeople/ui/hooks/calls/use-media-devices';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { VideoOff } from 'lucide-react';

interface ICallSetupDialogProps {
    /** The background picker (video calls where effects run). */
    backgrounds?: React.ReactNode;
    devices: IMediaDevices;
    /** The preview: the camera as it will be sent, and the microphone. */
    local: MediaStream | null;
    onCancel: () => void;
    onDevice: (kind: CallDeviceKind, id?: string) => void;
    /** Starts or answers the call; `remember`: without asking next time. */
    onJoin: (remember: boolean) => void;
    open: boolean;
    /** Why the camera or microphone isn't there, said as such. */
    problem: null | string;
    selected: Partial<Record<CallDeviceKind, string>>;
    video: boolean;
}

/**
 * Before a call: the camera as others will see it, which microphone,
 * camera and speaker, the background, and whether to remember the choices
 * (then calls start at once).
 */
export function CallSetupDialog({
    backgrounds,
    devices,
    local,
    onCancel,
    onDevice,
    onJoin,
    open,
    problem,
    selected,
    video,
}: ICallSetupDialogProps) {
    const { __ } = useI18N();
    const [remember, setRemember] = React.useState(true);
    // The camera sent now: another device or effect is another track.
    const track = local?.getVideoTracks()[0];
    // Set as the video appears: the dialog's content mounts after it
    // opens, so an effect would find no element yet.
    const preview = React.useCallback(
        (video: HTMLVideoElement | null) => {
            if (video)
                video.srcObject = track ? new MediaStream([track]) : null;
        },
        [track],
    );

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
            <DialogContent
                className={cn(
                    'grid-cols-[minmax(0,1fr)]',
                    'max-h-[calc(100dvh-2rem)]',
                    'overflow-y-auto',
                    'sm:max-w-2xl',
                )}
                data-slot="call-setup-dialog"
            >
                <DialogHeader>
                    <DialogTitle>{__('Before joining')}</DialogTitle>
                    <DialogDescription>
                        {__('Check your devices and how you appear.')}
                    </DialogDescription>
                </DialogHeader>
                <div
                    className={cn(
                        'gap-4',
                        'grid',
                        'min-w-0',
                        video && backgrounds ? 'md:grid-cols-2' : null,
                    )}
                >
                    <div className={cn('flex', 'flex-col', 'gap-3', 'min-w-0')}>
                        {video && (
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
                                        className={cn(
                                            'size-8',
                                            'text-white/60',
                                        )}
                                    />
                                )}
                            </div>
                        )}
                        {problem && (
                            <Alert>
                                <AlertDescription className={cn('text-xs')}>
                                    {problem}
                                </AlertDescription>
                            </Alert>
                        )}
                        <CallDeviceFields
                            devices={devices}
                            selected={selected}
                            video={video}
                            onDevice={onDevice}
                        />
                    </div>
                    {video && backgrounds && (
                        <div className={cn('min-w-0')}>{backgrounds}</div>
                    )}
                </div>
                <DialogFooter
                    className={cn(
                        'gap-3',
                        'sm:items-center',
                        'sm:justify-between',
                    )}
                >
                    <div className={cn('flex', 'gap-2', 'items-center')}>
                        <Checkbox
                            checked={remember}
                            id="call-setup-remember"
                            onCheckedChange={(v) => setRemember(v === true)}
                        />
                        <Label htmlFor="call-setup-remember">
                            {__('Remember my choices for next calls')}
                        </Label>
                    </div>
                    <div className={cn('flex', 'gap-2', 'justify-end')}>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onCancel}
                        >
                            {__('Cancel')}
                        </Button>
                        <Button type="button" onClick={() => onJoin(remember)}>
                            {__('Join')}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
