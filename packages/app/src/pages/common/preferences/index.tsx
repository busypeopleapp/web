import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import useKnowsApp from '@busypeople/app/open-in-app/use-knows-app';
import { EraseMyDataSection } from '@busypeople/app/pages/common/erase-my-data/section';
import { ExportMyDataSection } from '@busypeople/app/pages/common/exports/section';
import { AppLinksSection } from '@busypeople/app/pages/common/preferences/app-links';
import { AppearanceSection } from '@busypeople/app/pages/common/preferences/appearance';
import { DeviceNotificationsSection } from '@busypeople/app/pages/common/preferences/device-notifications';
import { NotificationEmailsSection } from '@busypeople/app/pages/common/preferences/emails';
import { IdentitySection } from '@busypeople/app/pages/common/preferences/identity';
import { MoreSettingsSection } from '@busypeople/app/pages/common/preferences/more';
import { PictureSection } from '@busypeople/app/pages/common/preferences/picture';
import { PositionSection } from '@busypeople/app/pages/common/preferences/position';
import { RegionSection } from '@busypeople/app/pages/common/preferences/region';
import { PreferencesSummary } from '@busypeople/app/pages/common/preferences/summary';
import usePlatform from '@busypeople/app/platform/use';
import { OnThisPage } from '@busypeople/ui/components/on-this-page';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import usePublicSettings from '@busypeople/ui/hooks/public-settings/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The user's preferences: one column of sections on the left, and on wide
 * screens "On this page" beside it, marking the one being read.
 */
const Preferences = () => {
    const { __, __p } = useI18N();
    const { workspace } = useWorkspace();
    const { mailingEnabled } = usePublicSettings();
    // In a workspace only (not the instance admin), where emails are sent.
    const emails = !!workspace && mailingEnabled;
    // The browser asks its permission here; the desktop app has its own
    // (the system's settings). Where notifications come: a workspace.
    const { kind } = usePlatform();
    const device =
        !!workspace && kind === 'web' && typeof Notification !== 'undefined';

    // The app installed on this device, as this browser knows.
    const app = useKnowsApp();
    useCompactPage({
        description: __('How BusyPeople looks, speaks and reaches you.'),
        title: __('Preferences'),
    });

    const sections = [
        { id: 'summary', label: __p('preferences-section', 'Summary') },
        // Names and position belong to a workspace.
        ...(workspace
            ? [
                  { id: 'picture', label: __('Your picture') },
                  { id: 'identity', label: __('Your name') },
                  { id: 'position', label: __('Your position') },
              ]
            : []),
        { id: 'appearance', label: __('Appearance') },
        { id: 'region', label: __('Language and region') },
        ...(device
            ? [{ id: 'device-notifications', label: __('Notifications') }]
            : []),
        ...(emails ? [{ id: 'emails', label: __('Notification emails') }] : []),
        ...(app ? [{ id: 'app-links', label: __('BusyPeople app') }] : []),
        { id: 'more', label: __('More settings') },
        // Their data in the workspace: last, apart.
        ...(workspace
            ? [
                  { id: 'export', label: __('Export my data') },
                  {
                      id: 'danger',
                      label: __p('preferences-section', 'Danger zone'),
                  },
              ]
            : []),
    ];

    return (
        <div className={cn('flex', 'gap-12', 'w-full')} data-slot="preferences">
            <div
                className={cn(
                    'flex',
                    'flex-1',
                    'flex-col',
                    'gap-12',
                    'max-w-2xl',
                    'min-w-0',
                    // Room to bring the last sections to the top.
                    'pb-[30vh]',
                )}
            >
                <PreferencesSummary id="summary" />
                {workspace && <PictureSection />}
                {workspace && <IdentitySection />}
                {workspace && <PositionSection />}
                <AppearanceSection />
                <RegionSection />
                {device && <DeviceNotificationsSection />}
                {emails && <NotificationEmailsSection />}
                {app && <AppLinksSection />}
                <MoreSettingsSection />
                {workspace && <ExportMyDataSection id="export" />}
                {workspace && <EraseMyDataSection id="danger" />}
            </div>
            <aside
                className={cn(
                    'h-fit',
                    'hidden',
                    'self-start',
                    'shrink-0',
                    'sticky',
                    'top-6',
                    'w-48',
                    'xl:block',
                )}
            >
                <OnThisPage items={sections} />
            </aside>
        </div>
    );
};

export default Preferences;
