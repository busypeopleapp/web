import * as React from 'react';
import { useLocation, useNavigate } from 'react-router';

import { type IGuestLink, parseGuestLink } from '@busypeople/lib/guests/link';
import { linkLocale } from '@busypeople/lib/i18n/link-locale';
import useI18N from '@busypeople/ui/hooks/i18n/use';

/**
 * What the link of a guest's page carries: its token and answer, from the
 * fragment. The page is shown in the recipient's language (`?locale=`),
 * which then leaves the address; the fragment stays, for a reload to work.
 */
export function useGuestLink(): IGuestLink {
    const { locales, setLocale } = useI18N();
    const { hash, pathname, search } = useLocation();
    const navigate = useNavigate();

    React.useEffect(() => {
        const params = new URLSearchParams(search);
        const asked = params.get('locale');
        if (asked === null) return;
        const code = linkLocale(asked, locales);
        if (code) setLocale(code);
        params.delete('locale');
        // With the fragment: changing only the query drops it.
        void navigate(
            { hash, pathname, search: params.toString() },
            { replace: true },
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    return React.useMemo(() => parseGuestLink(hash), [hash]);
}
