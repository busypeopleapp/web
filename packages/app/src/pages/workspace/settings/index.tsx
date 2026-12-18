import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { useIsWorkspaceAdmin } from '@busypeople/app/layouts/use-workspace-admin';
import { WorkspaceIdentityInspector } from '@busypeople/app/pages/workspace/settings/identity';
import {
    IDENTITY_KEYS,
    type WorkspaceIdentityField,
} from '@busypeople/app/pages/workspace/settings/identity-keys';
import { WorkspaceSettingInspector } from '@busypeople/app/pages/workspace/settings/inspector';
import { PlanCard } from '@busypeople/app/pages/workspace/settings/plan-card';
import {
    DEFAULT_LOCALE,
    SIGN_IN_METHOD_PREFIX,
    SIGN_IN_METHODS_GROUP,
    signInProviderOf,
} from '@busypeople/app/pages/workspace/settings/setting-keys';
import { parseDomains } from '@busypeople/lib/domains/list';
import type {
    WorkspacesWorkspaceSettingsOutput,
    WorkspacesWorkspaceSettingOutput,
} from '@busypeople/server/client/api';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import { Checkbox } from '@busypeople/ui/components/checkbox';
import { Highlight } from '@busypeople/ui/components/highlight';
import { Input } from '@busypeople/ui/components/input';
import { InstanceContact } from '@busypeople/ui/components/instance-contact';
import { Label } from '@busypeople/ui/components/label';
import { MasterDetail } from '@busypeople/ui/components/master-detail';
import { ProviderLogo } from '@busypeople/ui/components/provider-logo';
import { ScrollArea } from '@busypeople/ui/components/scroll-area';
import { Skeleton } from '@busypeople/ui/components/skeleton';
import useAPI from '@busypeople/ui/hooks/api/use';
import useAPIQuery from '@busypeople/ui/hooks/api/use-query';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspaceSettings from '@busypeople/ui/hooks/workspace-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Lock, MousePointerClick, Search } from 'lucide-react';

type Setting = WorkspacesWorkspaceSettingOutput;

/** The workspace's name or description, as a row above its settings. */
interface IIdentityRow {
    field: WorkspaceIdentityField;
    key: string;
    title: string;
    value: string;
}

/** The setting whose category gets the name and description rows. */
const IDENTITY_CATEGORY_OF = 'workspace.time_zone';

/**
 * The workspace's settings, for its admins: its plan (features, quotas),
 * then its settings by category, the server's order and titles, in a list
 * with the one picked in an inspector beside it (`?key=`). A setting the
 * plan leaves out is locked. The workspace's name and description come
 * first in its own category.
 */
const WorkspaceSettings = () => {
    const { __, __n, locales } = useI18N();
    const { workspaces: api } = useAPI();
    const { updateWorkspace, workspace } = useWorkspace();
    const { reload } = useWorkspaceSettings();
    // The server's rule: an admin by membership.
    const isAdmin = useIsWorkspaceAdmin({ instanceAdmins: false });
    const [params, setParams] = useSearchParams();
    const selected = params.get('key');
    const [search, setSearch] = useState('');
    const [modifiedOnly, setModifiedOnly] = useState(false);
    // Opened from a link to one: shown, even narrow.
    const [popup, setPopup] = useState(() => !!params.get('key'));
    const list = useRef<HTMLDivElement>(null);
    const workspaceId = workspace?.id ?? '';

    const { data, error } = useAPIQuery(
        () => api.workspacesSettingsGet(workspaceId),
        [api, workspaceId],
        '@busypeople/app/pages/workspace/settings:settings',
    );
    // Saved here: shown at once, as the server returned them.
    const [saved, setSaved] =
        useState<null | WorkspacesWorkspaceSettingsOutput>(null);
    const settings = saved ?? data;
    // The plan: for admins only (others get 403).
    const [planRound, setPlanRound] = useState(0);
    const { data: plan } = useAPIQuery(
        () =>
            isAdmin
                ? api.workspacesPlanGet(workspaceId)
                : Promise.resolve({ data: null }),
        [api, isAdmin, workspaceId, /* effect dep */ planRound],
        '@busypeople/app/pages/workspace/settings:plan',
    );

    useCompactPage({
        description: __(
            'What this workspace can use, and how it behaves for its members.',
        ),
        title: __('Workspace settings'),
    });

    const select = (key: string) =>
        setParams(
            (p) => {
                p.set('key', key);
                return p;
            },
            { replace: true },
        );

    // The name and description: not settings, never "modified".
    const identity = useMemo<IIdentityRow[]>(
        () => [
            {
                field: 'name',
                key: IDENTITY_KEYS.name,
                title: __('Name'),
                value: workspace?.name ?? '',
            },
            {
                field: 'description',
                key: IDENTITY_KEYS.description,
                title: __('Description'),
                value: workspace?.description ?? '',
            },
        ],
        [__, workspace?.description, workspace?.name],
    );

    // By category, in the server's order; then by title. The name and
    // description first in the workspace's category.
    const groups = useMemo(() => {
        if (!settings) return [];
        const words = search.trim().toLowerCase();
        const matches = (...texts: string[]) =>
            !words || texts.some((t) => t.toLowerCase().includes(words));
        const shown = settings.list.filter(
            (s) =>
                (!modifiedOnly || s.customized) &&
                matches(s.title, s.key, s.description ?? ''),
        );
        const identityCategory =
            settings.list.find((s) => s.key === IDENTITY_CATEGORY_OF)
                ?.category ?? settings.categories[0]?.key;
        const identityShown = modifiedOnly
            ? []
            : identity.filter((r) => matches(r.title, r.value));
        // The sign-in methods: a group of their own, after their category.
        const isMethod = (s: Setting) =>
            s.key.startsWith(SIGN_IN_METHOD_PREFIX);
        return settings.categories
            .flatMap((category) => {
                const items = shown.filter((s) => s.category === category.key);
                const methods = items.filter(isMethod);
                const group = {
                    category,
                    identity:
                        category.key === identityCategory ? identityShown : [],
                    items: items.filter((s) => !isMethod(s)),
                };
                if (!methods.length) return [group];
                return [
                    group,
                    {
                        category: {
                            description: __(
                                'How members sign in to the workspace.',
                            ),
                            key: SIGN_IN_METHODS_GROUP,
                            title: __('Sign-in methods'),
                        },
                        identity: [],
                        items: methods,
                    },
                ];
            })
            .filter((g) => g.identity.length + g.items.length > 0);
    }, [__, identity, modifiedOnly, search, settings]);
    const keys = groups.flatMap((g) => [
        ...g.identity.map((r) => r.key),
        ...g.items.map((s) => s.key),
    ]);
    const current = settings?.list.find((s) => s.key === selected);
    const currentIdentity = identity.find((r) => r.key === selected);

    // The selection stays in view when moved with the keyboard.
    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ selected]);
    const move = (step: number) => {
        if (!keys.length) return;
        const index = keys.indexOf(selected ?? '');
        const next =
            index < 0
                ? 0
                : Math.max(0, Math.min(keys.length - 1, index + step));
        select(keys[next]);
    };

    const display = (s: Setting) => {
        if (s.kind === 'bool') return s.value === 'true' ? __('On') : __('Off');
        if (s.value === '') return null;
        if (s.format === 'domains') return parseDomains(s.value).join(', ');
        // A language by its name, not its code.
        if (s.key === DEFAULT_LOCALE) {
            const l = locales.find((x) => x.code === s.value);
            if (l) return `${l.flag} ${l.localizedName}`;
        }
        return s.value;
    };
    const featureTitle = (s: Setting) =>
        s.feature
            ? (plan?.features.find((f) => f.key === s.feature)?.title ??
              s.feature)
            : undefined;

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
        return <Skeleton className={cn('h-96', 'rounded-xl')} />;
    }

    return (
        <div className={cn('flex', 'flex-1', 'flex-col', 'gap-4', 'min-h-0')}>
            {!isAdmin && (
                <Alert>
                    <AlertDescription>
                        {__('Only workspace admins can change these settings.')}
                    </AlertDescription>
                </Alert>
            )}
            {plan && <PlanCard plan={plan} />}
            {/* Who to ask for what the plan or this page can't change. */}
            {isAdmin && <InstanceContact />}
            <MasterDetail
                detail={({ close }) =>
                    currentIdentity ? (
                        <WorkspaceIdentityInspector
                            category={
                                groups.find((g) => g.identity.length > 0)
                                    ?.category.title
                            }
                            editable={isAdmin}
                            field={currentIdentity.field}
                            highlight={search}
                            key={`${currentIdentity.key}|${currentIdentity.value}`}
                            onSaved={(next) => {
                                updateWorkspace?.(next);
                                close();
                            }}
                        />
                    ) : (
                        current && (
                            <WorkspaceSettingInspector
                                category={
                                    current.key.startsWith(
                                        SIGN_IN_METHOD_PREFIX,
                                    )
                                        ? __('Sign-in methods')
                                        : settings.categories.find(
                                              (c) => c.key === current.category,
                                          )?.title
                                }
                                editable={isAdmin}
                                featureTitle={featureTitle(current)}
                                highlight={search}
                                key={`${current.key}|${current.value}|${current.updated_at ?? ''}`}
                                setting={current}
                                onSaved={(next) => {
                                    setSaved(next);
                                    // The app follows (chats, calendars…),
                                    // the plan's use too.
                                    reload();
                                    setPlanRound((r) => r + 1);
                                    close();
                                }}
                            />
                        )
                    )
                }
                detailLabel={
                    currentIdentity?.title ?? current?.title ?? __('Settings')
                }
                empty={
                    <div
                        className={cn(
                            'flex',
                            'flex-col',
                            'gap-2',
                            'items-center',
                            'justify-center',
                            'min-h-48',
                            'p-6',
                            'text-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        <MousePointerClick className={cn('size-5')} />
                        {__('Pick a setting to see and change it.')}
                    </div>
                }
                list={({ open }) => (
                    <div
                        className={cn(
                            '@container',
                            'bg-card',
                            'border',
                            'flex',
                            'flex-col',
                            'min-h-96',
                            'overflow-hidden',
                            'rounded-xl',
                        )}
                    >
                        <div
                            className={cn(
                                'border-b',
                                'flex',
                                'flex-wrap',
                                'gap-3',
                                'items-center',
                                'p-3',
                            )}
                        >
                            <div
                                className={cn('flex-1', 'min-w-48', 'relative')}
                            >
                                <Search
                                    aria-hidden
                                    className={cn(
                                        '-translate-y-1/2',
                                        'absolute',
                                        'left-2.5',
                                        'size-4',
                                        'text-muted-foreground',
                                        'top-1/2',
                                    )}
                                />
                                <Input
                                    aria-label={__('Search settings')}
                                    className={cn('pl-8')}
                                    placeholder={__(
                                        'Search by name, key or description…',
                                    )}
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </div>
                            <Label
                                className={cn(
                                    'cursor-pointer',
                                    'font-normal',
                                    'text-sm',
                                )}
                            >
                                <Checkbox
                                    checked={modifiedOnly}
                                    onCheckedChange={(v) =>
                                        setModifiedOnly(v === true)
                                    }
                                />
                                {__('Modified only')}
                            </Label>
                            <span
                                className={cn(
                                    'ml-auto',
                                    'tabular-nums',
                                    'text-muted-foreground',
                                    'text-xs',
                                )}
                            >
                                {__n(
                                    '%d setting',
                                    '%d settings',
                                    keys.length,
                                    keys.length,
                                )}
                            </span>
                        </div>
                        <ScrollArea className={cn('flex-1', 'min-h-0')}>
                            <div
                                aria-activedescendant={
                                    current || currentIdentity
                                        ? `workspace-setting-${selected}`
                                        : undefined
                                }
                                aria-label={__('Settings')}
                                className={cn('outline-none', 'pb-2')}
                                ref={list}
                                role="listbox"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                    if (
                                        e.key === 'ArrowDown' ||
                                        e.key === 'ArrowUp'
                                    ) {
                                        e.preventDefault();
                                        move(e.key === 'ArrowDown' ? 1 : -1);
                                    } else if (
                                        e.key === 'Enter' &&
                                        (current || currentIdentity)
                                    ) {
                                        e.preventDefault();
                                        open();
                                    }
                                }}
                            >
                                {groups.map(({ category, identity, items }) => (
                                    <div
                                        aria-label={category.title}
                                        key={category.key}
                                        role="group"
                                    >
                                        <div
                                            className={cn(
                                                'font-mono',
                                                'pb-1',
                                                'pt-3',
                                                'px-4',
                                                'text-[10.5px]',
                                                'text-muted-foreground',
                                                'tracking-widest',
                                                'uppercase',
                                            )}
                                            title={category.description}
                                        >
                                            {category.title}
                                        </div>
                                        {identity.map((r) => (
                                            <div
                                                aria-selected={
                                                    r.key === selected
                                                }
                                                className={cn(
                                                    '@4xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_1rem]',
                                                    '@md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_1rem]',
                                                    'aria-selected:bg-accent',
                                                    'aria-selected:border-foreground',
                                                    'border-l-2',
                                                    'border-transparent',
                                                    'cursor-pointer',
                                                    'gap-3',
                                                    'grid',
                                                    'grid-cols-[minmax(0,1fr)_1rem]',
                                                    'hover:bg-accent/60',
                                                    'items-center',
                                                    'px-4',
                                                    'py-1.5',
                                                    'text-sm',
                                                )}
                                                data-slot="workspace-identity-row"
                                                id={`workspace-setting-${r.key}`}
                                                key={r.key}
                                                role="option"
                                                onClick={() => {
                                                    select(r.key);
                                                    list.current?.focus();
                                                    open();
                                                }}
                                            >
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        'truncate',
                                                    )}
                                                >
                                                    <Highlight
                                                        query={search}
                                                        text={r.title}
                                                    />
                                                </span>
                                                <span
                                                    className={cn(
                                                        '@md:block',
                                                        'hidden',
                                                        'text-muted-foreground',
                                                        'truncate',
                                                    )}
                                                    title={r.value}
                                                >
                                                    {r.value ? (
                                                        <Highlight
                                                            query={search}
                                                            text={r.value}
                                                        />
                                                    ) : (
                                                        <span
                                                            className={cn(
                                                                'italic',
                                                            )}
                                                        >
                                                            {__('Empty')}
                                                        </span>
                                                    )}
                                                </span>
                                                <span />
                                            </div>
                                        ))}
                                        {items.map((s) => {
                                            const value = display(s);
                                            const logo = signInProviderOf(
                                                s.key,
                                            );
                                            return (
                                                <div
                                                    aria-selected={
                                                        s.key === selected
                                                    }
                                                    className={cn(
                                                        '@4xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,10rem)_1rem]',
                                                        '@md:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_1rem]',
                                                        'aria-selected:bg-accent',
                                                        'aria-selected:border-foreground',
                                                        'border-l-2',
                                                        'border-transparent',
                                                        'cursor-pointer',
                                                        'gap-3',
                                                        'grid',
                                                        'grid-cols-[minmax(0,1fr)_1rem]',
                                                        'hover:bg-accent/60',
                                                        'items-center',
                                                        'px-4',
                                                        'py-1.5',
                                                        'text-sm',

                                                        !s.available &&
                                                            'text-muted-foreground',
                                                    )}
                                                    data-slot="workspace-setting-row"
                                                    id={`workspace-setting-${s.key}`}
                                                    key={s.key}
                                                    role="option"
                                                    onClick={() => {
                                                        select(s.key);
                                                        list.current?.focus();
                                                        open();
                                                    }}
                                                >
                                                    <span
                                                        className={cn(
                                                            'font-medium',
                                                            'truncate',
                                                        )}
                                                        title={s.title}
                                                    >
                                                        {logo && (
                                                            <ProviderLogo
                                                                className={cn(
                                                                    'align-[-0.125em]',
                                                                    'inline',
                                                                    'mr-1.5',
                                                                    'size-3.5',
                                                                )}
                                                                provider={logo}
                                                            />
                                                        )}
                                                        <Highlight
                                                            query={search}
                                                            text={s.title}
                                                        />
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            '@4xl:block',
                                                            'hidden',
                                                            'text-muted-foreground',
                                                            'truncate',
                                                        )}
                                                        title={s.description}
                                                    >
                                                        <Highlight
                                                            query={search}
                                                            text={
                                                                s.description ??
                                                                ''
                                                            }
                                                        />
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            '@md:block',
                                                            'font-mono',
                                                            'hidden',
                                                            'text-right',
                                                            'text-xs',
                                                            'truncate',

                                                            value === null &&
                                                                'italic',
                                                            !s.customized &&
                                                                'text-muted-foreground',
                                                        )}
                                                    >
                                                        {value ?? __('Empty')}
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'flex',
                                                            'justify-center',
                                                        )}
                                                    >
                                                        {!s.available ? (
                                                            <Lock
                                                                aria-label={
                                                                    s.unavailable_reason ===
                                                                    'instance'
                                                                        ? __(
                                                                              'Turned off on this instance',
                                                                          )
                                                                        : __(
                                                                              'Not in your plan',
                                                                          )
                                                                }
                                                                className={cn(
                                                                    'size-3.5',
                                                                )}
                                                            />
                                                        ) : (
                                                            s.customized && (
                                                                <span
                                                                    aria-label={__(
                                                                        'Modified',
                                                                    )}
                                                                    className={cn(
                                                                        'bg-primary',
                                                                        'rounded-full',
                                                                        'size-1.5',
                                                                    )}
                                                                />
                                                            )
                                                        )}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ))}
                                {!groups.length && (
                                    <p
                                        className={cn(
                                            'p-6',
                                            'text-center',
                                            'text-muted-foreground',
                                            'text-sm',
                                        )}
                                    >
                                        {__('No settings match.')}
                                    </p>
                                )}
                            </div>
                        </ScrollArea>
                    </div>
                )}
                popup={popup}
                onPopupChange={setPopup}
            />
        </div>
    );
};

export default WorkspaceSettings;
