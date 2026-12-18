import type { ICallVolumes } from '@busypeople/lib/chats/call-setup';
import { Label } from '@busypeople/ui/components/label';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Bell, Phone } from 'lucide-react';

interface ICallVolumeFieldsProps {
    onChange: (kind: keyof ICallVolumes, volume: number) => void;
    volumes: ICallVolumes;
}

/**
 * The two volumes: calls (the others, in audio and video calls) and
 * notifications (call sounds and the ringtone).
 */
export function CallVolumeFields({
    onChange,
    volumes,
}: ICallVolumeFieldsProps) {
    const { __ } = useI18N();
    const fields = [
        {
            icon: Phone,
            id: 'call-volume-calls',
            kind: 'calls' as const,
            label: __('Calls volume'),
        },
        {
            icon: Bell,
            id: 'call-volume-notifications',
            kind: 'notifications' as const,
            label: __('Notifications volume'),
        },
    ];
    return (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            {fields.map((f) => (
                <div className={cn('flex', 'flex-col', 'gap-1.5')} key={f.kind}>
                    <Label
                        className={cn('flex', 'gap-2', 'items-center')}
                        htmlFor={f.id}
                    >
                        <f.icon
                            className={cn('size-4', 'text-muted-foreground')}
                        />
                        <span className={cn('flex-1')}>{f.label}</span>
                        <span
                            className={cn(
                                'tabular-nums',
                                'text-muted-foreground',
                                'text-xs',
                            )}
                        >
                            {Math.round(volumes[f.kind] * 100)} %
                        </span>
                    </Label>
                    <input
                        className={cn('accent-primary', 'w-full')}
                        id={f.id}
                        max={100}
                        min={0}
                        step={5}
                        type="range"
                        value={Math.round(volumes[f.kind] * 100)}
                        onChange={(e) =>
                            onChange(f.kind, Number(e.target.value) / 100)
                        }
                    />
                </div>
            ))}
        </div>
    );
}
