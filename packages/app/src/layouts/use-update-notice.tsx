import * as React from 'react';

import usePlatform from '@busypeople/app/platform/use';
import { UpdateAvailableButton } from '@busypeople/ui/components/update-available';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useIsMobile } from '@busypeople/ui/hooks/use-mobile';
import useUpdateAvailable from '@busypeople/ui/hooks/version/use-update-available';

import { toast } from 'sonner';

/**
 * Tells that a new version is deployed: a button in the rail, by the
 * settings; on a phone, which has no rail, a toast that stays until it is
 * closed or used. Returns the rail button, or null.
 */
export function useUpdateNotice(): React.ReactNode {
    const { __ } = useI18N();
    const { reload, version } = usePlatform();
    const available = useUpdateAvailable(version);
    const isMobile = useIsMobile();
    // The toast's text, in the language of the moment it shows.
    const text = React.useRef({ message: '', reload: '' });
    React.useEffect(() => {
        text.current = {
            message: __('A new version of BusyPeople is available.'),
            reload: __('Reload'),
        };
    });

    React.useEffect(() => {
        if (!available || !isMobile) return;
        const id = toast(text.current.message, {
            action: {
                label: text.current.reload,
                onClick: () => reload(),
            },
            duration: Infinity,
            id: 'update-available',
        });
        return () => {
            toast.dismiss(id);
        };
    }, [available, isMobile, reload]);

    return available && !isMobile ? (
        <UpdateAvailableButton onReload={reload} />
    ) : null;
}
