import { Label } from '@busypeople/ui/components/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import type { CallDeviceKind } from '@busypeople/ui/hooks/calls/context';
import type {
    IMediaDevice,
    IMediaDevices,
} from '@busypeople/ui/hooks/calls/use-media-devices';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** The "System default" option's value (a select needs one). */
const DEFAULT = 'default';

/** One device to pick: the default, or one by name. */
function DeviceSelect({
    id,
    label,
    list,
    onChange,
    unnamed,
    value,
}: {
    id: string;
    label: string;
    list: IMediaDevice[];
    onChange: (id?: string) => void;
    unnamed: (n: number) => string;
    value?: string;
}) {
    const { __ } = useI18N();
    return (
        <div className={cn('flex', 'flex-col', 'gap-1.5', 'min-w-0')}>
            <Label htmlFor={id}>{label}</Label>
            <Select
                value={value ?? DEFAULT}
                onValueChange={(v) => onChange(v === DEFAULT ? undefined : v)}
            >
                <SelectTrigger className={cn('w-full')} id={id}>
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={DEFAULT}>
                        {__('System default')}
                    </SelectItem>
                    {list.map((d, n) => (
                        <SelectItem key={d.id} value={d.id}>
                            {d.label || unnamed(n + 1)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}

interface ICallDeviceFieldsProps {
    devices: IMediaDevices;
    onDevice: (kind: CallDeviceKind, id?: string) => void;
    selected: Partial<Record<CallDeviceKind, string>>;
    /** The camera too. */
    video: boolean;
}

/**
 * Which microphone, camera and speaker (where the browser can pick it):
 * the system's default or one by name.
 */
export function CallDeviceFields({
    devices,
    onDevice,
    selected,
    video,
}: ICallDeviceFieldsProps) {
    const { __ } = useI18N();
    return (
        <>
            <DeviceSelect
                id="call-device-microphone"
                label={__('Microphone')}
                list={devices.microphones}
                unnamed={(n) => __('Microphone %d', n)}
                value={selected.microphone}
                onChange={(id) => onDevice('microphone', id)}
            />
            {video && (
                <DeviceSelect
                    id="call-device-camera"
                    label={__('Camera')}
                    list={devices.cameras}
                    unnamed={(n) => __('Camera %d', n)}
                    value={selected.camera}
                    onChange={(id) => onDevice('camera', id)}
                />
            )}
            {devices.speakers.length > 0 && (
                <DeviceSelect
                    id="call-device-speaker"
                    label={__('Speaker')}
                    list={devices.speakers}
                    unnamed={(n) => __('Speaker %d', n)}
                    value={selected.speaker}
                    onChange={(id) => onDevice('speaker', id)}
                />
            )}
        </>
    );
}
