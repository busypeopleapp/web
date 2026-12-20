import { useState } from 'react';

import type { Setting } from '@busypeople/app/pages/admin/settings/display';
import {
    formatNanoseconds,
    parseDuration,
} from '@busypeople/lib/time/duration';
import { SettingsSettingOutputTypeEnum } from '@busypeople/server/client/api';
import { Input } from '@busypeople/ui/components/input';
import { Label } from '@busypeople/ui/components/label';
import { Switch } from '@busypeople/ui/components/switch';
import { Textarea } from '@busypeople/ui/components/textarea';
import { ValueChoice } from '@busypeople/ui/components/value-choice';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const T = SettingsSettingOutputTypeEnum;

/** The setting telling workspace admins how to reach the instance's. */
const ADMIN_CONTACT = 'common.admin_contact';
/** Its length, at most: the server refuses more. */
const ADMIN_CONTACT_MAX = 500;
/** The keys of the SaaS selling the instance: PEM blocks, one per line. */
const SAAS_PUBLIC_KEYS = 'saas.public_keys';

const numericTypes: Set<string> = new Set([
    T.Uint8,
    T.Uint16,
    T.Uint32,
    T.Uint64,
    T.Int8,
    T.Int16,
    T.Int32,
    T.Int64,
    T.Float32,
    T.Float64,
]);

interface ISettingValueProps {
    editing?: boolean;
    onChange?: (value: string) => void;
    setting: Setting;
}

function DurationInput({
    locale,
    onChange,
    value,
}: {
    locale: ReturnType<typeof useI18N>['locale'];
    onChange?: (value: string) => void;
    value: string;
}) {
    const [text, setText] = useState(() =>
        formatNanoseconds(value, locale, 'long', 'days'),
    );

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        setText(raw);
        const parsed = parseDuration(raw, locale);
        if (parsed) {
            const ms = BigInt(Math.round(parsed.as('milliseconds')));
            const ns = ms * 1_000_000n;
            onChange?.(ns.toString());
        }
    };

    return (
        <Input
            maxUnit="days"
            type="duration"
            value={text}
            onChange={handleChange}
        />
    );
}

function SettingValue({ editing, onChange, setting }: ISettingValueProps) {
    const disabled = !editing;
    const { __, locale } = useI18N();
    const checked = setting.value === 'true';

    if (setting.type === T.Bool) {
        return (
            <Label
                className={cn(
                    disabled && 'opacity-50',
                    disabled && 'cursor-not-allowed',
                )}
            >
                <Switch
                    checked={checked}
                    disabled={disabled}
                    onCheckedChange={(v) => onChange?.(String(v))}
                />
                {checked ? __('On') : __('Off')}
            </Label>
        );
    }

    // The values the server allows: one of them, by its label.
    if (setting.values?.length) {
        return (
            <ValueChoice
                disabled={disabled}
                options={setting.values}
                value={setting.value}
                onValueChange={(v) => onChange?.(v)}
            />
        );
    }

    if (numericTypes.has(setting.type)) {
        return (
            <Input
                disabled={disabled}
                max={setting.max ?? undefined}
                min={setting.min ?? undefined}
                type="number"
                value={setting.value}
                onChange={(e) => onChange?.(e.target.value)}
            />
        );
    }

    if (setting.type === T.Duration) {
        if (disabled) {
            return (
                <Input
                    disabled
                    type="text"
                    value={formatNanoseconds(
                        setting.value,
                        locale,
                        'long',
                        'days',
                    )}
                />
            );
        }
        return (
            <DurationInput
                locale={locale}
                value={setting.value}
                onChange={onChange}
            />
        );
    }

    if (setting.type === T.Time) {
        return (
            <Input
                disabled={disabled}
                type="datetime-local"
                value={setting.value}
                onChange={(e) => onChange?.(e.target.value)}
            />
        );
    }

    // Free text on several lines: how to reach the instance's admins.
    if (setting.key === ADMIN_CONTACT) {
        return (
            <Textarea
                disabled={disabled}
                maxLength={ADMIN_CONTACT_MAX}
                rows={4}
                value={setting.value}
                onChange={(e) => onChange?.(e.target.value)}
            />
        );
    }

    // Public keys, often PEM blocks of several lines, and any value the
    // server says spans lines (a private key): kept as typed.
    if (setting.key === SAAS_PUBLIC_KEYS || setting.multiline) {
        return (
            <Textarea
                autoCapitalize="off"
                autoComplete="off"
                className={cn('font-mono', 'text-xs', 'whitespace-pre')}
                disabled={disabled}
                rows={10}
                spellCheck={false}
                value={setting.value}
                wrap="off"
                onChange={(e) => onChange?.(e.target.value)}
            />
        );
    }

    return (
        <Input
            disabled={disabled}
            type="text"
            value={setting.value}
            onChange={(e) => onChange?.(e.target.value)}
        />
    );
}

export default SettingValue;
