import * as React from 'react';

import { displayName } from '@busypeople/lib/members/names';
import {
    type IMoveConflict,
    moveConflicts,
} from '@busypeople/lib/projects/groups';
import type {
    ProjectsMovedCategoryOutput,
    ProjectsMovedMemberOutput,
    ProjectsMoveOutput,
} from '@busypeople/server/client/api';
import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@busypeople/ui/components/alert-dialog';
import { Badge } from '@busypeople/ui/components/badge';
import { Button } from '@busypeople/ui/components/button';
import { ProjectStatusesChange } from '@busypeople/ui/components/project-statuses-change';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A move about to be made: the groups' names, null for no group. */
interface IProjectMove {
    /** The project's group now. */
    from: null | string;
    /** Where it goes: null takes it out of its group. */
    to: null | string;
}

/** The people of one change, under its title. */
function MovedPeople({
    adminBadge,
    people,
    title,
}: {
    /** Show "Admin" by those who are, for the members joining or leaving. */
    adminBadge: boolean;
    people: ProjectsMovedMemberOutput[];
    title: string;
}) {
    const { __ } = useI18N();
    if (people.length === 0) return null;
    return (
        <section className={cn('flex', 'flex-col', 'gap-1')}>
            <h3 className={cn('font-medium', 'text-foreground', 'text-sm')}>
                {title}
            </h3>
            <ul className={cn('flex', 'flex-col', 'gap-1')}>
                {people.map((person) => (
                    <li
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-2',
                            'items-center',
                            'text-sm',
                        )}
                        key={person.user_id}
                    >
                        <span className={cn('text-foreground')}>
                            {displayName(person) || person.email}
                        </span>
                        <span
                            className={cn('text-muted-foreground', 'text-xs')}
                        >
                            {person.email}
                        </span>
                        {adminBadge && person.is_admin && (
                            <Badge variant="secondary">{__('Admin')}</Badge>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** The label categories that follow the project: matched or copied. */
function MovedCategories({
    categories,
    to,
}: {
    categories: ProjectsMovedCategoryOutput[];
    /** The target group's name; null: out of its group. */
    to: null | string;
}) {
    const { __, __n } = useI18N();
    if (categories.length === 0) return null;
    return (
        <section
            className={cn('flex', 'flex-col', 'gap-1')}
            data-slot="project-move-labels"
        >
            <h3 className={cn('font-medium', 'text-foreground', 'text-sm')}>
                {__('Labels')}
            </h3>
            <ul className={cn('flex', 'flex-col', 'gap-1')}>
                {categories.map((category) => (
                    <li
                        className={cn(
                            'flex',
                            'flex-wrap',
                            'gap-x-2',
                            'items-baseline',
                        )}
                        key={category.id}
                    >
                        <span className={cn('font-mono', 'text-foreground')}>
                            {category.name}
                        </span>
                        <span>
                            {category.action === 'matched'
                                ? __(
                                      'matched to the category of the same name in %s',
                                      to ?? '',
                                  )
                                : __('copied into the project')}
                        </span>
                        <span className={cn('text-xs')}>
                            {__n(
                                '%d task',
                                '%d tasks',
                                category.tasks,
                                category.tasks,
                            )}
                            {', '}
                            {__n(
                                '%d board',
                                '%d boards',
                                category.boards,
                                category.boards,
                            )}
                        </span>
                    </li>
                ))}
            </ul>
            <p>
                {__(
                    'Tasks, board filters and label history follow the matched or copied categories.',
                )}
            </p>
        </section>
    );
}

/** The label conflicts stopping the move, each with how to fix it. */
function MoveConflicts({ conflicts }: { conflicts: IMoveConflict[] }) {
    const { __ } = useI18N();
    const texts: Record<string, { fix: string; title: string }> = {
        category_name_used: {
            fix: __('Rename the project’s category, or merge it into another.'),
            title: __('The group already has categories with these names:'),
        },
        short_name_used: {
            fix: __(
                'Change the short name of the project’s category, or rename or merge it.',
            ),
            title: __('The group already uses the short names of:'),
        },
        single_value: {
            fix: __('Let the group’s category take several values.'),
            title: __(
                'Tasks carry several values of these categories, but the group’s category takes one:',
            ),
        },
        value_missing: {
            fix: __('Add the missing values to the group’s category.'),
            title: __('The group’s categories lack these values:'),
        },
    };
    return (
        <Alert data-slot="project-move-conflicts" variant="destructive">
            <AlertDescription>
                <p className={cn('font-medium')}>
                    {__('The project’s labels conflict with the group’s:')}
                </p>
                <ul className={cn('flex', 'flex-col', 'gap-2', 'mt-2')}>
                    {conflicts.map((conflict) => {
                        const text = texts[conflict.code] ?? {
                            fix: '',
                            title: __('Conflicting labels:'),
                        };
                        return (
                            <li key={conflict.code}>
                                <p>{text.title}</p>
                                <p className={cn('font-mono')}>
                                    {conflict.names.join(', ')}
                                </p>
                                {text.fix && <p>{text.fix}</p>}
                            </li>
                        );
                    })}
                </ul>
                <p className={cn('mt-2')}>{__('Then check the move again.')}</p>
            </AlertDescription>
        </Alert>
    );
}

/**
 * Confirms moving a project into another group, or out of its group. It
 * first previews the move (the server's dry run): who joins and leaves the
 * project, who becomes or stops being an admin, and whether the caller
 * loses their access or admin right, and the label categories it uses
 * (matched to the target group's, or copied into the project), and its
 * task statuses (copied, or replaced by the target's). Label
 * conflicts stop the move: listed with their fix, until checked again.
 * Stays open while moving; a failure is said here.
 */
function ProjectMoveDialog({
    loadPreview,
    move,
    onConfirm,
    onOpenChange,
}: {
    /** The dry run of this move, called on opening. */
    loadPreview: () => Promise<ProjectsMoveOutput>;
    /** The move; null: closed. */
    move: IProjectMove | null;
    onConfirm: () => Promise<void>;
    onOpenChange: (open: boolean) => void;
}) {
    const { __ } = useI18N();
    const [preview, setPreview] = React.useState<
        'failed' | 'loading' | ProjectsMoveOutput
    >('loading');
    // Conflicts the move itself found, after the preview (a race).
    const [found, setFound] = React.useState<IMoveConflict[] | null>(null);
    const [busy, setBusy] = React.useState(false);
    const [failed, setFailed] = React.useState(false);

    // A new move, or checked again: its preview, read again.
    const [round, setRound] = React.useState(0);
    const loadRef = React.useRef(loadPreview);
    loadRef.current = loadPreview;
    const to = move?.to;
    const open = move !== null;
    React.useEffect(() => {
        if (!open) return;
        let cancelled = false;
        setPreview('loading');
        setFound(null);
        setFailed(false);
        loadRef
            .current()
            .then((res) => {
                if (!cancelled) setPreview(res);
            })
            .catch(() => {
                if (!cancelled) setPreview('failed');
            });
        return () => {
            cancelled = true;
        };
    }, [open, /* effect dep */ round, /* effect dep */ to]);

    const confirm = async () => {
        setBusy(true);
        setFailed(false);
        try {
            await onConfirm();
            onOpenChange(false);
        } catch (err) {
            // Conflicts since the preview: shown as the preview's.
            const conflicts = moveConflicts(err);
            if (conflicts) {
                setFound(conflicts);
            } else {
                setFailed(true);
            }
        } finally {
            setBusy(false);
        }
    };

    const ready = typeof preview === 'object' ? preview : null;
    const conflicts: IMoveConflict[] = found ?? ready?.conflicts ?? [];
    const nobody =
        ready !== null &&
        ready.members_gained.length === 0 &&
        ready.members_lost.length === 0 &&
        ready.admins_gained.length === 0 &&
        ready.admins_lost.length === 0;

    return (
        <AlertDialog
            open={open}
            onOpenChange={(next) => {
                if (busy) return;
                onOpenChange(next);
            }}
        >
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {move?.to
                            ? __('Move the project into “%s”?', move.to)
                            : __(
                                  'Take the project out of “%s”?',
                                  move?.from ?? '',
                              )}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {__(
                            'The project’s own members stay: only those its groups give change.',
                        )}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div
                    className={cn(
                        'flex',
                        'flex-col',
                        'gap-3',
                        'max-h-[50vh]',
                        'overflow-y-auto',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                    data-slot="project-move-preview"
                >
                    {preview === 'loading' && (
                        <p>{__('Checking what the move changes…')}</p>
                    )}
                    {preview === 'failed' && (
                        <p className={cn('text-destructive')} role="alert">
                            {__(
                                'What the move changes could not be checked. Try again.',
                            )}
                        </p>
                    )}
                    {ready && (
                        <>
                            {conflicts.length > 0 && (
                                <MoveConflicts conflicts={conflicts} />
                            )}
                            {ready.self_loses_access ? (
                                <Alert variant="destructive">
                                    <AlertDescription>
                                        {__(
                                            'You will no longer be a member of this project.',
                                        )}
                                    </AlertDescription>
                                </Alert>
                            ) : (
                                ready.self_loses_admin && (
                                    <Alert variant="destructive">
                                        <AlertDescription>
                                            {__(
                                                'You will no longer be an admin of this project.',
                                            )}
                                        </AlertDescription>
                                    </Alert>
                                )
                            )}
                            {nobody && (
                                <p>
                                    {__('Nobody joins or leaves the project.')}
                                </p>
                            )}
                            <MovedPeople
                                adminBadge
                                people={ready.members_gained}
                                title={__('Joining the project')}
                            />
                            <MovedPeople
                                adminBadge
                                people={ready.members_lost}
                                title={__('Leaving the project')}
                            />
                            <MovedPeople
                                adminBadge={false}
                                people={ready.admins_gained}
                                title={__('Becoming admins')}
                            />
                            <MovedPeople
                                adminBadge={false}
                                people={ready.admins_lost}
                                title={__('No longer admins')}
                            />
                            {ready.members_lost.length > 0 && (
                                <p>
                                    {__(
                                        'The boards those leaving own in this project are released: their private boards are deleted, their shared boards lose their owner.',
                                    )}
                                </p>
                            )}
                            <MovedCategories
                                categories={ready.categories ?? []}
                                to={move?.to ?? null}
                            />
                            {ready.statuses && (
                                <ProjectStatusesChange
                                    change={ready.statuses}
                                />
                            )}
                        </>
                    )}
                </div>
                {failed && (
                    <p
                        className={cn('text-destructive', 'text-sm')}
                        role="alert"
                    >
                        {__('The project could not be moved. Try again.')}
                    </p>
                )}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>
                        {__('Cancel')}
                    </AlertDialogCancel>
                    {conflicts.length > 0 && (
                        <Button
                            disabled={busy}
                            type="button"
                            variant="outline"
                            onClick={() => setRound((r) => r + 1)}
                        >
                            {__('Check again')}
                        </Button>
                    )}
                    <Button
                        disabled={busy || !ready || conflicts.length > 0}
                        type="button"
                        onClick={() => void confirm()}
                    >
                        {move?.to ? __('Move the project') : __('Take it out')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export { type IProjectMove, ProjectMoveDialog };
