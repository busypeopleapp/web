import type { ICallSounds } from '@busypeople/lib/chats/call-setup';
import { Button } from '@busypeople/ui/components/button';
import { Label } from '@busypeople/ui/components/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import {
    CALL_SOUNDS,
    type CallSoundKind,
} from '@busypeople/ui/lib/call-sounds';
import { cn } from '@busypeople/ui/lib/utils';

import { Play } from 'lucide-react';

interface ICallSoundFieldsProps {
    onChange: (kind: CallSoundKind, id: string) => void;
    /** Plays a sound, to hear it before keeping it. */
    onPlay: (kind: CallSoundKind, id: string) => void;
    sounds: ICallSounds;
}

/**
 * The sounds of calls to pick: when someone joins, leaves, and when the
 * call ends; each can be played to hear it.
 */
export function CallSoundFields({
    onChange,
    onPlay,
    sounds,
}: ICallSoundFieldsProps) {
    const { __ } = useI18N();
    const names: Record<string, string> = {
        E1: __('Three steps down'),
        E2: __('Hang up'),
        E3: __('Soft chord'),
        E4: __('Slide down'),
        E5: __('Marimba close'),
        E6: __('Bell'),
        J1: __('Two notes up'),
        J2: __('Bubble'),
        J3: __('Chime trio'),
        J4: __('Marimba'),
        J5: __('Glass'),
        J6: __('Pop'),
        L1: __('Two notes down'),
        L2: __('Bubble down'),
        L3: __('Chime trio down'),
        L4: __('Marimba down'),
        L5: __('Glass down'),
        L6: __('Tick'),
        S1: __('Three steps up'),
        S2: __('Rise'),
        S3: __('Bright bell'),
        S4: __('Marimba open'),
        S5: __('Connect'),
        S6: __('Sparkle'),
    };
    const fields: { kind: CallSoundKind; label: string }[] = [
        { kind: 'start', label: __('You start or join a call') },
        { kind: 'join', label: __('Someone joins') },
        { kind: 'leave', label: __('Someone leaves') },
        { kind: 'end', label: __('The call ends') },
    ];
    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            {fields.map((f) => (
                <div className={cn('flex', 'flex-col', 'gap-1.5')} key={f.kind}>
                    <Label htmlFor={`call-sound-${f.kind}`}>{f.label}</Label>
                    <div className={cn('flex', 'gap-2')}>
                        <Select
                            value={sounds[f.kind]}
                            onValueChange={(id) => {
                                onChange(f.kind, id);
                                onPlay(f.kind, id);
                            }}
                        >
                            <SelectTrigger
                                className={cn('flex-1', 'min-w-0')}
                                id={`call-sound-${f.kind}`}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {CALL_SOUNDS[f.kind].map((s, i) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        {i === 0
                                            ? __(
                                                  '%s (default)',
                                                  names[s.id] ?? s.id,
                                              )
                                            : (names[s.id] ?? s.id)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            aria-label={__('Listen to “%s”', f.label)}
                            size="icon"
                            title={__('Listen to “%s”', f.label)}
                            type="button"
                            variant="outline"
                            onClick={() => onPlay(f.kind, sounds[f.kind])}
                        >
                            <Play />
                        </Button>
                    </div>
                </div>
            ))}
        </div>
    );
}
