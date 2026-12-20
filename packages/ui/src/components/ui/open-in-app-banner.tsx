import { Button } from '@busypeople/ui/components/button';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { ExternalLink, X } from 'lucide-react';

interface IOpenInAppBannerProps {
    /**
     * Opens the page in the app, and from then on always ("Always open in
     * the app"). Absent: only "Open in the app", the choice already made
     * (a phone's browser opens the app on a tap only).
     */
    onAlways?: () => void;
    /** Hides the offer ("Not now"). */
    onNotNow: () => void;
    /** Opens the page in the app ("Open in the app"). */
    onOpen: () => void;
}

/**
 * Atop a workspace's page opened in a browser, the BusyPeople app being
 * installed on this device: offers to open the page there. Wraps on a
 * narrow screen.
 */
function OpenInAppBanner({
    onAlways,
    onNotNow,
    onOpen,
}: IOpenInAppBannerProps) {
    const { __ } = useI18N();
    return (
        <div
            aria-label={__('Open in the BusyPeople app')}
            className={cn(
                'bg-muted/60',
                'border-b',
                'flex',
                'flex-wrap',
                'gap-x-4',
                'gap-y-2',
                'items-center',
                'px-4',
                'py-2',
                'text-sm',
            )}
            data-slot="open-in-app-banner"
            role="region"
        >
            <span className={cn('flex', 'flex-1', 'gap-2', 'items-center')}>
                <ExternalLink
                    aria-hidden
                    className={cn(
                        'shrink-0',
                        'size-4',
                        'text-muted-foreground',
                    )}
                />
                <span className={cn('min-w-48')}>
                    {__('Open this page in the BusyPeople app?')}
                </span>
            </span>
            <span className={cn('flex', 'flex-wrap', 'gap-2', 'items-center')}>
                <Button size="sm" onClick={onOpen}>
                    {__('Open in the app')}
                </Button>
                {onAlways ? (
                    <>
                        <Button size="sm" variant="outline" onClick={onAlways}>
                            {__('Always open in the app')}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={onNotNow}>
                            {__('Not now')}
                        </Button>
                    </>
                ) : (
                    <Button
                        aria-label={__('Not now')}
                        size="icon"
                        title={__('Not now')}
                        variant="ghost"
                        onClick={onNotNow}
                    >
                        <X className={cn('size-4')} />
                    </Button>
                )}
            </span>
        </div>
    );
}

export { type IOpenInAppBannerProps, OpenInAppBanner };
