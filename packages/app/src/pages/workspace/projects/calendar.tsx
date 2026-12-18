import { CalendarBoard } from '@busypeople/app/pages/workspace/calendar/calendar-board';
import { useCurrentProject } from '@busypeople/app/pages/workspace/projects/project-context';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import useCalendars from '@busypeople/ui/hooks/calendars/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/**
 * Calendar tab of the project page: its milestones, task due dates and
 * sprints (those the project turned on), read-only, each opening its page.
 */
const ProjectCalendar = () => {
    const { __ } = useI18N();
    const { projectId, slug } = useCurrentProject();
    const { enabled } = useCalendars();
    if (!enabled) {
        return (
            <Alert>
                <AlertDescription>
                    {__('Calendars are turned off in this workspace.')}
                </AlertDescription>
            </Alert>
        );
    }
    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'h-[calc(100dvh-16rem)]',
                'min-h-128',
            )}
        >
            <CalendarBoard
                calendars={[]}
                projects={[{ id: projectId, slug }]}
            />
        </div>
    );
};

export default ProjectCalendar;
