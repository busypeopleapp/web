import type { IRuleMessages } from '@busypeople/app/pages/admin/settings/schema';
import { formatNanoseconds } from '@busypeople/lib/time/duration';
import {
    type SettingsSettingOutput,
    SettingsSettingOutputTypeEnum,
} from '@busypeople/server/client/api';
import useI18N from '@busypeople/ui/hooks/i18n/use';

const T = SettingsSettingOutputTypeEnum;

/** A setting, as the settings pages read it. */
export type Setting = SettingsSettingOutput;

/**
 * How a setting's value reads in a list: durations in words, switches as
 * On and Off, sensitive values hidden; null when empty.
 */
export function useSettingDisplay() {
    const { __, locale } = useI18N();
    return (setting: Setting, value = setting.value): null | string => {
        if (value === '') return null;
        if (setting.sensitive) return '••••••••';
        if (setting.type === T.Bool) {
            return value === 'true' ? __('On') : __('Off');
        }
        if (setting.type === T.Duration) {
            return formatNanoseconds(value, locale, 'long', 'days');
        }
        return value;
    };
}

/**
 * A setting's bounds in words: its durations short ("1 s", "1 h"), its
 * numbers as they are. `messages`: what a value out of them is told;
 * `help`: a duration's range, under its field ("1 s – 1 h").
 */
export function useSettingBounds(setting: Setting): {
    help: null | string;
    messages: IRuleMessages;
} {
    const { __, locale } = useI18N();
    const shown = (bound: string) =>
        setting.type === T.Duration
            ? formatNanoseconds(bound, locale, 'short', 'days')
            : bound;
    const min = setting.min ?? null;
    const max = setting.max ?? null;
    const messages: IRuleMessages = {
        range: (low, high) =>
            low !== null && high !== null
                ? __('A value from %s to %s.', shown(low), shown(high))
                : low !== null
                  ? __('A value of at least %s.', shown(low))
                  : __('A value of at most %s.', shown(high ?? '')),
        values: () => __('Pick one of the values offered.'),
    };
    let help: null | string = null;
    if (setting.type === T.Duration && (min !== null || max !== null)) {
        help =
            min !== null && max !== null
                ? `${shown(min)} – ${shown(max)}`
                : min !== null
                  ? __('At least %s', shown(min))
                  : __('At most %s', shown(max ?? ''));
    }
    return { help, messages };
}

/** Decodes a revealed sensitive value (base64, UTF-8). */
export function decodeSensitive(raw: string): string {
    return new TextDecoder().decode(
        Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
    );
}
