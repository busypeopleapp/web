import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

import { linkLocale } from '@busypeople/lib/i18n/link-locale';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * A page opened from a mail link (`?locale=fr_FR`, the recipient's
 * language): shown in it, before the browser's or a stored choice, and
 * kept as the choice of the sign-in page until the account's own language
 * is loaded. The parameter then leaves the address. An unknown one is
 * ignored.
 */
export function useLinkLocale() {
    const { locales, setLocale } = useI18N();
    const [params, setParams] = useSearchParams();
    const asked = params.get('locale');
    useEffect(() => {
        if (asked === null) return;
        const code = linkLocale(asked, locales);
        if (code) setLocale(code);
        setParams(
            (p) => {
                p.delete('locale');
                return p;
            },
            { replace: true },
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [asked]);
}
