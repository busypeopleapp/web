import { useCompactPage } from '@busypeople/app/layouts/use-compact-page';
import { CallSettings } from '@busypeople/app/pages/common/call-settings';
import { MoreSettingsSection } from '@busypeople/app/pages/common/preferences/more';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * The user's call settings on this device (see `CallSettings`), then their
 * other settings pages.
 */
const CallSettingsPage = () => {
    const { __ } = useI18N();
    useCompactPage({
        description: __(
            'Your microphone, camera, speaker and how you appear in calls, on this device.',
        ),
        title: __('Calls'),
    });
    return (
        <div className={cn('flex', 'flex-col', 'gap-10')}>
            <CallSettings />
            <MoreSettingsSection />
        </div>
    );
};

export default CallSettingsPage;
