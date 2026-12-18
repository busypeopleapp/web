import type { IBuiltinBackgroundItem } from '@busypeople/ui/components/call-backgrounds';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { BUILTIN_BACKGROUNDS } from '@busypeople/ui/lib/call-backgrounds';

/** The app's call backgrounds, with their names as shown. */
export function useBuiltinBackgrounds(): IBuiltinBackgroundItem[] {
    const { __ } = useI18N();
    const labels: Record<string, string> = {
        'bright-room': __('Bright room'),
        jungle: __('Jungle'),
        'office-shelves': __('Office shelves'),
        'pixel-room': __('Pixel bedroom'),
        'warm-bokeh': __('Warm lights'),
    };
    return BUILTIN_BACKGROUNDS.map((b) => ({
        ...b,
        label: labels[b.id] ?? b.id,
    }));
}
