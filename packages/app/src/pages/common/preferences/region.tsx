import * as React from 'react';

import {
    PreferencesHint,
    PreferencesItem,
    PreferencesSection,
} from '@busypeople/app/pages/common/preferences/section';
import { ZoneClock } from '@busypeople/app/pages/common/preferences/zone-clock';
import { describeError } from '@busypeople/lib/error/describe';
import { getServiceError } from '@busypeople/lib/error/service.error';
import { zUsersPatchMeInput } from '@busypeople/server/zod/zod.gen';
import { Button } from '@busypeople/ui/components/button';
import { FieldError } from '@busypeople/ui/components/field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@busypeople/ui/components/select';
import { TimeZonePicker } from '@busypeople/ui/components/time-zone-picker';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAuth from '@busypeople/ui/hooks/auth/use';
import { useSetUserLocale } from '@busypeople/ui/hooks/auth/use-locale-sync';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { DEVICE_ZONE, effectiveZone } from '@busypeople/ui/lib/time-zone';
import { cn } from '@busypeople/ui/lib/utils';

import { toast } from 'sonner';

/**
 * The user's language and time zone, saved on the server as soon as
 * picked (`PATCH /users/me`), so they follow them on every device. The
 * time zone is their own, or none to follow the device's. Other tabs
 * follow through the `user.updated` frame.
 */
export function RegionSection() {
    const { __, locale, locales } = useI18N();
    const setUserLocale = useSetUserLocale();
    const { users: api } = useAPI();
    const { updateUser, user } = useAuth();
    const { getLogger } = useLogger();
    const [saving, setSaving] = React.useState(false);
    const [error, setError] = React.useState<string | undefined>(undefined);
    const zone = effectiveZone(user?.time_zone);
    const device = DEVICE_ZONE.replaceAll('_', ' ');
    // Their own zone, not this device's: one click to follow it instead.
    const elsewhere = !!user?.time_zone && user.time_zone !== DEVICE_ZONE;

    const saveZone = (timeZone: null | string) => {
        const checked = zUsersPatchMeInput.shape.time_zone.safeParse(timeZone);
        if (!checked.success) {
            setError(checked.error.issues[0]?.message);
            return;
        }
        setError(undefined);
        setSaving(true);
        api.usersMePatch({ time_zone: timeZone })
            .then((res) => {
                updateUser({ time_zone: res.data.time_zone ?? null });
                toast.success(__('Time zone saved.'));
            })
            .catch((err: unknown) => {
                getLogger(
                    '@busypeople/app/pages/common/preferences:region',
                ).debug('failed to save the time zone', describeError(err));
                const service = getServiceError(err);
                const message =
                    service?.fields?.time_zone?.[0] ??
                    __('The time zone could not be saved.');
                setError(message);
                toast.error(message);
            })
            .finally(() => setSaving(false));
    };

    return (
        <PreferencesSection
            description={__(
                'Used on all your devices, and in what BusyPeople sends you.',
            )}
            id="region"
            title={__('Language and region')}
        >
            <div>
                <PreferencesItem title={__('Language')}>
                    <Select value={locale.code} onValueChange={setUserLocale}>
                        <SelectTrigger
                            aria-label={__('Language')}
                            className={cn('w-full')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {locales.map((l) => (
                                <SelectItem key={l.code} value={l.code}>
                                    {l.flag} {l.localizedName}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <PreferencesHint>
                        {__(
                            'Also the language of your emails and calendar links.',
                        )}
                    </PreferencesHint>
                </PreferencesItem>
                <PreferencesItem
                    aside={
                        <span
                            className={cn('text-muted-foreground', 'text-sm')}
                        >
                            {__('Now there:')} <ZoneClock zone={zone} />
                        </span>
                    }
                    title={__('Time zone')}
                >
                    <TimeZonePicker
                        clearLabel={__('This device’s time zone (%s)', device)}
                        disabled={saving}
                        invalid={!!error}
                        value={user?.time_zone ?? null}
                        onValueChange={saveZone}
                    />
                    {error && <FieldError>{error}</FieldError>}
                    {elsewhere ? (
                        <div
                            className={cn(
                                'bg-muted',
                                'flex',
                                'flex-wrap',
                                'gap-x-3',
                                'gap-y-1',
                                'items-center',
                                'px-3',
                                'py-2',
                                'rounded-md',
                                'text-sm',
                            )}
                            data-slot="device-zone-hint"
                        >
                            <span>
                                {__('This device is set to %s.', device)}
                            </span>
                            <Button
                                className={cn('h-auto', 'p-0')}
                                disabled={saving}
                                size="sm"
                                variant="link"
                                onClick={() => saveZone(null)}
                            >
                                {__('Follow this device')}
                            </Button>
                        </div>
                    ) : (
                        <PreferencesHint>
                            {__(
                                'Dates and times are shown in this time zone. Leave it on your device’s to follow it when you travel.',
                            )}
                        </PreferencesHint>
                    )}
                </PreferencesItem>
            </div>
        </PreferencesSection>
    );
}
