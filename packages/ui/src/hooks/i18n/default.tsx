import Gettext from '@busypeople/lib/i18n/gettext';
import defaultLocale from '@busypeople/locales/en_US';
import type { I18NContextValue } from '@busypeople/ui/hooks/i18n/context';

const gettext = new Gettext(defaultLocale);

export default {
    __: gettext._.bind(gettext),
    __d: gettext.GetD.bind(gettext),
    __dn: gettext.GetDN.bind(gettext),
    __dnp: gettext.GetDCN.bind(gettext),
    __dp: gettext.GetDC.bind(gettext),
    __n: gettext.GetN.bind(gettext),
    __np: gettext.GetCN.bind(gettext),
    __p: gettext.GetC.bind(gettext),
    dgettext: gettext.GetD.bind(gettext),
    dngettext: gettext.GetDN.bind(gettext),
    dnpgettext: gettext.GetDCN.bind(gettext),
    dpgettext: gettext.GetDC.bind(gettext),
    gettext: gettext._.bind(gettext),
    locale: defaultLocale,
    locales: [defaultLocale],
    ngettext: gettext.GetN.bind(gettext),
    npgettext: gettext.GetCN.bind(gettext),
    pgettext: gettext.GetC.bind(gettext),
    setLocale: (_: string) => null,
} as I18NContextValue;
