import { RouterLink } from '@busypeople/app/layouts/router-link';
import { GUESTS_ENABLED_KEY } from '@busypeople/lib/guests/settings';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** For admins: the workspace setting turning guest access on. */
export function GuestsSettingLink() {
    const { __ } = useI18N();
    return (
        <RouterLink
            className={cn('font-medium', 'underline', 'underline-offset-4')}
            href={`/workspace/settings?key=${encodeURIComponent(GUESTS_ENABLED_KEY)}`}
        >
            {__('Open the setting')}
        </RouterLink>
    );
}
