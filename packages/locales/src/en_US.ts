import messages from '@busypeople/locales/generated/en_US';
import type { ILocale } from '@busypeople/locales/types/locale';

import { enUS } from 'date-fns/locale';

const locale: ILocale = {
    code: 'en_US',
    country: 'US',
    dateFnsLocale: enUS,
    durationUnits: {
        d: 'days',
        day: 'days',
        days: 'days',
        h: 'hours',
        hour: 'hours',
        hours: 'hours',
        hr: 'hours',
        hrs: 'hours',
        m: 'minutes',
        millisecond: 'milliseconds',
        milliseconds: 'milliseconds',
        min: 'minutes',
        mins: 'minutes',
        minute: 'minutes',
        minutes: 'minutes',
        ms: 'milliseconds',
        s: 'seconds',
        sec: 'seconds',
        second: 'seconds',
        seconds: 'seconds',
        secs: 'seconds',
    },
    flag: '🇺🇸',
    language: 'en',
    localizedName: 'English (United States)',
    luxonCode: 'en-US',
    messages,
    name: 'English (United States)',
    pluralDefinition: 'n!=1',
    pluralForms: 2,
};

export default locale;
