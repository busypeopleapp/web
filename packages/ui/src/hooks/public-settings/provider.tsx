import React from 'react';

import useAPI from '@busypeople/ui/hooks/api/use';
import useLogger from '@busypeople/ui/hooks/logger/use';
import PublicSettingsContext from '@busypeople/ui/hooks/public-settings/context';

/**
 * Fetches public settings from the API and provides them via {@link PublicSettingsContext}.
 *
 * Must be rendered inside {@link APIProvider}.
 */
export default function PublicSettingsProvider(props: React.PropsWithChildren) {
    const { settings: api } = useAPI();
    const { getLogger } = useLogger();
    const [settings, setSettings] = React.useState<
        IPublicSettingsContextValue['settings']
    >([]);
    const [ready, setReady] = React.useState(false);
    const [realtimeEnabled, setRealtimeEnabled] = React.useState(true);
    const [mailingEnabled, setMailingEnabled] = React.useState(false);
    const [pdfEnabled, setPDFEnabled] = React.useState(false);
    // Read again on demand (an admin saved a setting).
    const [round, setRound] = React.useState(0);
    const refresh = React.useCallback(() => setRound((r) => r + 1), []);

    React.useEffect(() => {
        const logger = getLogger(
            '@busypeople/ui/hooks/public-settings:useEffect',
        );
        logger.trace('fetching public settings');
        api.settingsPublicGet()
            .then((res) => {
                logger.trace('public settings loaded', {
                    count: res.data.list.length,
                });
                setSettings(res.data.list);
                setRealtimeEnabled(res.data.realtime_enabled);
                setMailingEnabled(res.data.mailing_enabled);
                setPDFEnabled(res.data.pdf_enabled);
            })
            .catch((err: Error) => {
                // The HTTP layer already warned: keep the defaults.
                logger.debug('public settings unavailable, using defaults', {
                    message: err.message,
                });
            })
            .finally(() => {
                setReady(true);
            });
    }, [api, getLogger, /* effect dep */ round]);

    const settingsMap = React.useMemo(() => {
        const map = new Map<string, string>();
        for (const s of settings) {
            map.set(s.key, s.value);
        }
        return map;
    }, [settings]);

    const value = React.useMemo<IPublicSettingsContextValue>(
        () => ({
            get: (key: string) => settingsMap.get(key),
            mailingEnabled,
            pdfEnabled,
            ready,
            realtimeEnabled,
            refresh,
            settings,
        }),
        [
            mailingEnabled,
            pdfEnabled,
            ready,
            realtimeEnabled,
            refresh,
            settings,
            settingsMap,
        ],
    );

    return (
        <PublicSettingsContext.Provider value={value}>
            {props.children}
        </PublicSettingsContext.Provider>
    );
}

type IPublicSettingsContextValue = React.ContextType<
    typeof PublicSettingsContext
>;
