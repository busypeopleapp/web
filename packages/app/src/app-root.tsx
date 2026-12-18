import { App } from '@busypeople/app/App';
import type { IPlatform } from '@busypeople/app/platform/context';
import PlatformProvider from '@busypeople/app/platform/provider';
import {
    BusypeopleProvider,
    type IBusypeopleProviderProps,
} from '@busypeople/ui/hooks';
import TransportContext, {
    type ITransport,
} from '@busypeople/ui/hooks/transport/context';

interface IAppRootProps extends Omit<
    IBusypeopleProviderProps,
    'appDomain' | 'host'
> {
    /** What runs the app, and which workspace is open in it. */
    platform: IPlatform;
    /**
     * How the server is reached, the same object on every render; the
     * browser's requests and sockets by default.
     */
    transport?: ITransport;
}

/** The browser's own requests and sockets. */
const BROWSER_TRANSPORT: ITransport = {};

/**
 * The whole app for members and admins, for an entry point to render: its
 * providers, then the pages. The platform says which workspace to open.
 */
export function AppRoot({
    platform,
    transport = BROWSER_TRANSPORT,
    ...props
}: IAppRootProps) {
    return (
        <PlatformProvider platform={platform}>
            <TransportContext.Provider value={transport}>
                <BusypeopleProvider
                    {...props}
                    appDomain={platform.appDomain}
                    host={platform.host}
                >
                    <App />
                </BusypeopleProvider>
            </TransportContext.Provider>
        </PlatformProvider>
    );
}
