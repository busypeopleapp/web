import defaultValue from '@busypeople/locales/en_US';

import messages from '@busypeople/locales/generated/fr_FR';
import type { ILocale } from '@busypeople/locales/types/locale';

import { fr } from 'date-fns/locale';

const locale: ILocale = {
    ...defaultValue,
    code: 'fr_FR',
    country: 'FR',
    dateFnsLocale: fr,
    durationUnits: {
        ...defaultValue.durationUnits,
        heure: 'hours',
        heures: 'hours',
        jour: 'days',
        jours: 'days',
        milliseconde: 'milliseconds',
        millisecondes: 'milliseconds',
        seconde: 'seconds',
        secondes: 'seconds',
    },
    flag: '🇫🇷',
    language: 'fr',
    localizedName: 'Français',
    luxonCode: 'fr-FR',
    messages,
    name: 'French',
    pluralDefinition: 'n>1',
};

export default locale;
