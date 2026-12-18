import { Button } from '@busypeople/ui/components/button';
import type { CallDeviceKind } from '@busypeople/ui/hooks/calls/context';
import type {
    IMediaDevice,
    IMediaDevices,
} from '@busypeople/ui/hooks/calls/use-media-devices';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Check, Settings2 } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

/** The value of the "System default" item. */
const DEFAULT = '';

interface ICallDevicesMenuProps {
    devices: IMediaDevices;
    onSelect: (kind: CallDeviceKind, id?: string) => void;
    /** The devices picked (none: the default). */
    selected: Partial<Record<CallDeviceKind, string>>;
    /** A video call: the cameras too. */
    video: boolean;
}

const itemClass = cn(
    'cursor-default',
    'flex',
    'focus:bg-accent',
    'focus:text-accent-foreground',
    'gap-2',
    'items-center',
    'outline-none',
    'pl-7',
    'pr-2',
    'py-1.5',
    'relative',
    'rounded-sm',
    'select-none',
    'text-sm',
);

/**
 * Which microphone, camera and speaker the call uses: the system's
 * default or a device by name, in a menu.
 */
export function CallDevicesMenu({
    devices,
    onSelect,
    selected,
    video,
}: ICallDevicesMenuProps) {
    const { __ } = useI18N();
    const sections: {
        kind: CallDeviceKind;
        list: IMediaDevice[];
        title: string;
        unnamed: (n: number) => string;
    }[] = [
        {
            kind: 'microphone',
            list: devices.microphones,
            title: __('Microphone'),
            unnamed: (n) => __('Microphone %d', n),
        },
        ...(video
            ? [
                  {
                      kind: 'camera' as const,
                      list: devices.cameras,
                      title: __('Camera'),
                      unnamed: (n: number) => __('Camera %d', n),
                  },
              ]
            : []),
        // Only where the browser can pick it.
        ...(devices.speakers.length
            ? [
                  {
                      kind: 'speaker' as const,
                      list: devices.speakers,
                      title: __('Speaker'),
                      unnamed: (n: number) => __('Speaker %d', n),
                  },
              ]
            : []),
    ];

    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <Button
                    aria-label={__('Devices')}
                    size="icon"
                    title={__('Devices')}
                    type="button"
                    variant="outline"
                >
                    <Settings2 />
                </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    className={cn(
                        'bg-popover',
                        'border',
                        'max-h-[min(28rem,var(--radix-dropdown-menu-content-available-height))]',
                        'max-w-[min(22rem,calc(100vw-2rem))]',
                        'min-w-56',
                        'overflow-y-auto',
                        'p-1',
                        'rounded-md',
                        'shadow-md',
                        'text-popover-foreground',
                        'z-50',
                    )}
                    data-slot="call-devices-menu"
                    side="top"
                    sideOffset={8}
                >
                    {sections.map((section, i) => (
                        <DropdownMenu.Group key={section.kind}>
                            {i > 0 && (
                                <DropdownMenu.Separator
                                    className={cn('bg-border', 'h-px', 'my-1')}
                                />
                            )}
                            <DropdownMenu.Label
                                className={cn(
                                    'font-medium',
                                    'px-2',
                                    'py-1',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {section.title}
                            </DropdownMenu.Label>
                            <DropdownMenu.RadioGroup
                                value={selected[section.kind] ?? DEFAULT}
                                onValueChange={(id) =>
                                    onSelect(section.kind, id || undefined)
                                }
                            >
                                {[
                                    {
                                        id: DEFAULT,
                                        label: __('System default'),
                                    },
                                    ...section.list.map((d, n) => ({
                                        id: d.id,
                                        label:
                                            d.label || section.unnamed(n + 1),
                                    })),
                                ].map((item) => (
                                    <DropdownMenu.RadioItem
                                        className={itemClass}
                                        key={item.id || 'default'}
                                        value={item.id}
                                    >
                                        <DropdownMenu.ItemIndicator
                                            className={cn('absolute', 'left-2')}
                                        >
                                            <Check className={cn('size-4')} />
                                        </DropdownMenu.ItemIndicator>
                                        <span className={cn('truncate')}>
                                            {item.label}
                                        </span>
                                    </DropdownMenu.RadioItem>
                                ))}
                            </DropdownMenu.RadioGroup>
                        </DropdownMenu.Group>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
