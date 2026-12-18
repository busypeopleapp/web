import React from 'react';

import { createZodErrorMap } from '@busypeople/lib/form/zod-error-map';
import Gettext from '@busypeople/lib/i18n/gettext';
import guessLocale from '@busypeople/lib/i18n/guess';
import locales from '@busypeople/locales/list';
import { ILocale } from '@busypeople/locales/types/locale';
import I18NContext from '@busypeople/ui/hooks/i18n/context';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useStorage from '@busypeople/ui/hooks/storage/use';

import * as z from 'zod';

const storeKey = 'locale';

export default function I18NProvider(props: React.PropsWithChildren) {
    const defaultLocale = guessLocale(locales);
    const store = useStorage();
    const { getLogger } = useLogger();

    const [code, setCode] = React.useState(
        store.getOrDefault(storeKey, defaultLocale.code),
    );

    const [locale, setLocale] = React.useState<ILocale>(defaultLocale);
    const [gettext, setGettext] = React.useState(new Gettext(defaultLocale));

    // On locale code update, change locale and gettext
    React.useEffect(() => {
        const logger = getLogger('@busypeople/ui/hooks/i18n:useEffect');
        const loc = guessLocale(locales, code);

        if (loc.code !== code) {
            logger.debug(`guessed ${loc.code} from value ${code}`);
            setCode(loc.code);
            return;
        }
        store.set(storeKey, loc.code, null);
        logger.debug('changing locale', { locale: loc.code });
        setLocale(loc);
        setGettext(new Gettext(loc));
    }, [code, getLogger, store]);

    // Validation messages of every Zod schema (forms) in the current locale.
    React.useEffect(() => {
        z.config({
            localeError: createZodErrorMap(gettext),
        });
    }, [gettext]);

    return (
        <I18NContext.Provider
            value={{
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
                locale,
                locales,
                ngettext: gettext.GetN.bind(gettext),
                npgettext: gettext.GetCN.bind(gettext),
                pgettext: gettext.GetC.bind(gettext),
                setLocale: (code) => {
                    const loc = guessLocale(locales, code);
                    setCode(loc.code);
                    store.set(storeKey, loc.code, null);
                },
            }}
        >
            {props.children}
        </I18NContext.Provider>
    );
}
