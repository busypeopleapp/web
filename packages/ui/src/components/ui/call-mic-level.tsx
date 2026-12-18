import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Mic } from 'lucide-react';

/**
 * How loud the microphone is, live: a bar that moves as the user speaks,
 * to check it works.
 */
export function CallMicLevel({ stream }: { stream: MediaStream | null }) {
    const { __ } = useI18N();
    const [level, setLevel] = React.useState(0);
    // The microphone now: another device is another track.
    const track = stream?.getAudioTracks()[0];

    React.useEffect(() => {
        if (!track || typeof AudioContext === 'undefined') {
            setLevel(0);
            return;
        }
        const context = new AudioContext();
        const source = context.createMediaStreamSource(
            new MediaStream([track]),
        );
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        let frame = 0;
        const read = () => {
            analyser.getFloatTimeDomainData(samples);
            let sum = 0;
            for (const s of samples) sum += s * s;
            // Speech is quiet in raw terms: scaled up, then capped.
            setLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4));
            frame = requestAnimationFrame(read);
        };
        read();
        return () => {
            cancelAnimationFrame(frame);
            source.disconnect();
            void context.close();
        };
    }, [track]);

    return (
        <div className={cn('flex', 'gap-2', 'items-center')}>
            <Mic
                className={cn('shrink-0', 'size-4', 'text-muted-foreground')}
            />
            <div
                aria-label={__('Microphone level')}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={Math.round(level * 100)}
                className={cn(
                    'bg-muted',
                    'flex-1',
                    'h-2',
                    'overflow-hidden',
                    'rounded-full',
                )}
                role="meter"
            >
                <div
                    className={cn(
                        'bg-primary',
                        'duration-75',
                        'h-full',
                        'transition-[width]',
                    )}
                    style={{ width: `${Math.round(level * 100)}%` }}
                />
            </div>
        </div>
    );
}
