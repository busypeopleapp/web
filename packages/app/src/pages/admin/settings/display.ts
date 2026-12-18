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

/** Decodes a revealed sensitive value (base64, UTF-8). */
export function decodeSensitive(raw: string): string {
    return new TextDecoder().decode(
        Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
    );
}
