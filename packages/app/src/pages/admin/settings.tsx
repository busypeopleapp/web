import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { SettingsCodeView } from '@busypeople/app/pages/admin/settings/code-view';
import type { Setting } from '@busypeople/app/pages/admin/settings/display';
import { SettingsListView } from '@busypeople/app/pages/admin/settings/list-view';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useAPIQueryAll from '@busypeople/ui/hooks/api/use-query-all';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import { cn } from '@busypeople/ui/lib/utils';

import { FileCode, List } from 'lucide-react';

const PATH = '/instance/settings';

/** Categories the public settings tell the app about (PDF exports). */
const PUBLIC_CATEGORIES = new Set(['gotenberg']);

/**
 * The instance settings, in two views switched from the header: a list with
 * an inspector (`?key=` the one selected), or a configuration file to edit
 * at once (`?view=code`).
 */
const Settings = () => {
    const { __, __p } = useI18N();
    const { settings: api } = useAPI();
    const [params, setParams] = useSearchParams();
    const code = params.get('view') === 'code';
    const selected = params.get('key');

    const { data: categoriesData } = useAPIQuery(
        () => api.settingsCategoriesGet(),
        [api],
        '@busypeople/app/pages/admin/settings:categories',
    );
    const categories = useMemo(
        () =>
            [...(categoriesData?.list ?? [])].sort((a, b) =>
                a.title.localeCompare(b.title),
            ),
        [categoriesData?.list],
    );

    // Read again after the code view applies changes.
    const [round, setRound] = useState(0);
    const { error, items, loading } = useAPIQueryAll(
        (range) => api.settingsGet(range),
        [api, /* effect dep */ round],
        '@busypeople/app/pages/admin/settings:settings',
    );
    // Kept while read again, so nothing flickers; a saved one replaced at
    // once.
    const [settings, setSettings] = useState<Setting[] | null>(null);
    useEffect(() => {
        if (!loading && !error) setSettings(items);
    }, [error, items, loading]);
    // What the whole app reads of them (PDF exports on or off…): read
    // again once a setting of theirs changes.
    const { refresh } = usePublicSettings();
    const saved = (setting: Setting) => {
        setSettings(
            (list) =>
                list?.map((s) => (s.key === setting.key ? setting : s)) ?? null,
        );
        if (PUBLIC_CATEGORIES.has(setting.category)) refresh();
    };

    const keyParam = selected ? `&key=${encodeURIComponent(selected)}` : '';
    useCompactPage({
        description: __('Configure this server for every workspace.'),
        title: __('Settings'),
        views: [
            {
                active: !code,
                href: `${PATH}${selected ? `?key=${encodeURIComponent(selected)}` : ''}`,
                icon: List,
                label: __p('settings-view', 'List'),
            },
            {
                active: code,
                href: `${PATH}?view=code${keyParam}`,
                icon: FileCode,
                label: __p('settings-view', 'Code'),
            },
        ],
    });

    if (error && !settings) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{__('Error')}</AlertTitle>
                <AlertDescription>
                    {__('An error occurred while loading settings.')}
                </AlertDescription>
            </Alert>
        );
    }

    if (!settings) {
        return (
            <div
                className={cn(
                    'flex-1',
                    'gap-4',
                    'grid',
                    'lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]',
                    'xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]',
                )}
            >
                <Skeleton className={cn('h-96', 'rounded-xl')} />
                <Skeleton className={cn('h-96', 'rounded-xl')} />
            </div>
        );
    }

    return code ? (
        <SettingsCodeView
            categories={categories}
            settings={settings}
            onApplied={() => {
                setRound((r) => r + 1);
                // Any of them may have changed.
                refresh();
            }}
        />
    ) : (
        <SettingsListView
            categories={categories}
            selected={selected}
            settings={settings}
            onSaved={saved}
            onSelect={(key) =>
                setParams(
                    (p) => {
                        p.set('key', key);
                        return p;
                    },
                    { replace: true },
                )
            }
        />
    );
};

export default Settings;
