import { useMemo } from 'react';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { MoreSettingsSection } from '@busypeople/app/pages/common/preferences/more';
import usePlatform from '@busypeople/app/platform/use';
import { isNotFoundError } from '@busypeople/lib/error/service.error';
import {
    type ILicenceSource,
    LicenceList,
} from '@busypeople/ui/components/licence-list';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

const LOGGER = '@busypeople/app/pages/common/licences';

/**
 * The third-party packages BusyPeople is made with, and their licences: the
 * app's, from its platform (`IPlatform.licences`), and the server's, in one
 * list.
 */
const LicencesPage = () => {
    const { __, __p } = useI18N();
    const { kind, licences: load } = usePlatform();
    const { licences: api } = useAPI();
    useCompactPage({
        description: __(
            'The open source packages BusyPeople is made with, and their licenses.',
        ),
        title: __p('navigation-settings', 'Licenses'),
    });
    const app = useAPIQuery(
        async () => ({ data: load ? await load() : [] }),
        [load],
        `${LOGGER}:app`,
    );
    const server = useAPIQuery(
        () => api.licencesGet(),
        [api],
        `${LOGGER}:server`,
    );
    const sources = useMemo(() => {
        const list: ILicenceSource[] = [];
        if (load) {
            list.push({
                failed: !!app.error,
                licences: app.data,
                origin: kind,
            });
        }
        // A server too old to list its own: left out.
        if (!isNotFoundError(server.error)) {
            list.push({
                failed: !!server.error,
                licences: server.data?.licences ?? null,
                origin: 'server',
            });
        }
        return list;
    }, [app.data, app.error, kind, load, server.data, server.error]);
    return (
        <div className={cn('flex', 'flex-col', 'gap-10')}>
            <LicenceList sources={sources} />
            <MoreSettingsSection />
        </div>
    );
};

export default LicencesPage;
