import { formatBytes } from '@busypeople/lib/numbers/format';

import { Duration } from 'luxon';

/** How a quota counts: things, bytes, or seconds. */
export type QuotaUnit = 'bytes' | 'count' | 'seconds';

/** From this share of a quota on, it's shown as close to its limit. */
const QUOTA_WARNING = 0.8;

/**
 * A quota amount in words: bytes as KB, MB or GB, seconds as hours and
 * minutes (in the locale's language), counts as numbers (its digits).
 */
export function formatQuota(
    unit: QuotaUnit,
    amount: number,
    locale: string,
): string {
    if (unit === 'bytes') return formatBytes(amount);
    if (unit === 'seconds') {
        const minutes = Math.round(amount / 60);
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        // Spelled in the locale's language (Intl), e.g. "13 hr, 13 min".
        return Duration.fromObject(
            hours ? (rest ? { hours, minutes: rest } : { hours }) : { minutes },
            { locale },
        ).toHuman({ unitDisplay: 'short' });
    }
    return amount.toLocaleString(locale);
}

/** How full a quota is: under, close to (or at) its limit, or past it. */
export function quotaLevel(
    used: null | number,
    limit: null | number,
): 'full' | 'near' | 'ok' {
    if (used === null || limit === null) return 'ok';
    if (used >= limit) return 'full';
    return limit > 0 && used / limit >= QUOTA_WARNING ? 'near' : 'ok';
}

/** Whether a whole number is within a setting's bounds (each optional). */
export function intWithin(
    value: string,
    min?: null | number,
    max?: null | number,
): boolean {
    if (!/^-?\d+$/.test(value.trim())) return false;
    const n = Number(value);
    return (min == null || n >= min) && (max == null || n <= max);
}

/** A value the server allows for a setting, and its label if any. */
interface ISettingValue {
    label?: string;
    value: string;
}

/** What a workspace setting is edited with, from what the server says of it. */
export type SettingControl =
    'domains' | 'input' | 'switch' | 'timezone' | 'values';

/**
 * The control of a workspace setting: a switch for a boolean, a choice
 * among the values the server allows, the domains or time zone editor for
 * its format, else a plain field.
 */
export function settingControl(setting: {
    format?: string;
    kind: string;
    values?: ISettingValue[];
}): SettingControl {
    if (setting.kind === 'bool') return 'switch';
    if (setting.values?.length) return 'values';
    if (setting.format === 'domains') return 'domains';
    if (setting.format === 'timezone') return 'timezone';
    return 'input';
}

/** A value by its label among those allowed, else as it is. */
export function valueLabel(
    values: ISettingValue[] | undefined,
    value: string,
): string {
    return values?.find((v) => v.value === value)?.label ?? value;
}
