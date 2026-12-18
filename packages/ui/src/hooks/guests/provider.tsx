import React from 'react';

import { GuestsClient } from '@busypeople/lib/guests/client';
import { createLoggedAxios } from '@busypeople/lib/http/logged-axios';
import GuestsContext from '@busypeople/ui/hooks/guests/context';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import useTransport from '@busypeople/ui/hooks/transport/use';

interface IGuestsProviderProps {
    /** What the client is (see `CLIENT_HEADER`). */
    client?: string;
    serverURL: string;
}

/**
 * The API of the pages for people outside the workspace, with an HTTP
 * client of its own: a member's session in this browser is neither sent
 * nor ended by what happens here.
 */
export default function GuestsProvider({
    children,
    client,
    serverURL,
}: React.PropsWithChildren<IGuestsProviderProps>) {
    const { getLogger } = useLogger();
    const { adapter } = useTransport();
    const { locale } = useI18N();
    // Read at each request: another language loads nothing again.
    const localeRef = React.useRef(locale.code);
    React.useEffect(() => {
        localeRef.current = locale.code;
    }, [locale.code]);

    const value = React.useMemo(() => {
        const http = createLoggedAxios(
            getLogger('@busypeople/ui/hooks/guests:http'),
            adapter,
        );
        return new GuestsClient({
            client,
            http,
            locale: () => localeRef.current,
            serverURL,
        });
    }, [adapter, client, getLogger, serverURL]);

    return (
        <GuestsContext.Provider value={value}>
            {children}
        </GuestsContext.Provider>
    );
}
