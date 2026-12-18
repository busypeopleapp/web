import * as React from 'react';

import { CalDavPanel } from '@busypeople/app/pages/workspace/calendar/caldav-panel';
import {
    type IFeedTarget,
    IcsFeedPanel,
} from '@busypeople/app/pages/workspace/calendar/ics-feed-panel';
import {
    Alert,
    AlertDescription,
    AlertTitle,
} from '@busypeople/ui/components/alert';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from '@busypeople/ui/components/tabs';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Eye } from 'lucide-react';

/** The dialog's tabs: an account for all calendars, or one by link. */
export type ConnectTab = 'caldav' | 'link';

/** What the dialog opens on. */
export interface IConnectTarget {
    /** The calendar to add by link; none: the CalDAV account only. */
    calendar?: IFeedTarget;
    tab: ConnectTab;
}

/**
 * Connects a calendar app: as a CalDAV account (all the member's calendars,
 * synced) or, for one calendar, by its `.ics` link (Google Calendar,
 * Outlook…).
 */
export function ConnectDialog({
    onOpenChange,
    target,
}: {
    onOpenChange: (open: boolean) => void;
    target: IConnectTarget | null;
}) {
    const { __ } = useI18N();
    const [tab, setTab] = React.useState<ConnectTab>('caldav');
    // Each opening starts on the tab asked for.
    const opened = target?.tab;
    React.useEffect(() => {
        if (opened) setTab(opened);
    }, [opened]);
    const calendar = target?.calendar;

    return (
        <Dialog open={!!target} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('max-h-[90vh]', 'overflow-y-auto', 'sm:max-w-lg')}
            >
                <DialogHeader>
                    <DialogTitle>{__('Connect a calendar app')}</DialogTitle>
                    {calendar && (
                        <DialogDescription>{calendar.name}</DialogDescription>
                    )}
                </DialogHeader>
                <Alert>
                    <Eye aria-hidden />
                    <AlertTitle>{__('Read-only')}</AlertTitle>
                    <AlertDescription>
                        {__(
                            'The app shows your events but can’t change them: edit them in BusyPeople.',
                        )}
                    </AlertDescription>
                </Alert>
                {calendar ? (
                    <Tabs
                        value={tab}
                        onValueChange={(v) => setTab(v as ConnectTab)}
                    >
                        <TabsList>
                            <TabsTrigger value="caldav">
                                {__('CalDAV account')}
                            </TabsTrigger>
                            <TabsTrigger value="link">
                                {__('Add by link')}
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent className={cn('pt-2')} value="caldav">
                            <CalDavPanel onLinkTab={() => setTab('link')} />
                        </TabsContent>
                        <TabsContent className={cn('pt-2')} value="link">
                            <IcsFeedPanel
                                key={`${calendar.kind}:${calendar.id}`}
                                target={calendar}
                            />
                        </TabsContent>
                    </Tabs>
                ) : (
                    target && <CalDavPanel />
                )}
            </DialogContent>
        </Dialog>
    );
}
