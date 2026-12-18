import { useEffect, useState } from 'react';

import { listProjectTasks } from '@busypeople/lib/projects/list-tasks';
import { Input } from '@busypeople/ui/components/input';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import useAPI from '@busypeople/ui/hooks/api/use';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import { cn } from '@busypeople/ui/lib/utils';

import { X } from 'lucide-react';

/** A task found. */
interface IFoundTask {
    id: string;
    name: string;
    number: number;
    project: string;
}

interface ITaskPickerProps {
    /** A task not offered (the one the picker is about). */
    exclude?: string;
    /** The input's id, for a label's `htmlFor`. */
    id?: string;
    invalid?: boolean;
    onChange: (taskId: null | string) => void;
    /** The task picked (its id); null: none yet. */
    value: null | string;
}

/** Wait after typing before searching. */
const SEARCH_DELAY_MS = 250;
/** Tasks listed. */
const SHOWN = 8;
/** Projects searched by name, and tasks read from each. */
const PROJECTS_SEARCHED = 10;
const PER_PROJECT = 5;

/**
 * Picks a task of the user's projects: by its number (`1234`, `#1234`) or
 * by its name; the task picked shown as a chip, to change.
 */
export function TaskPicker({
    exclude,
    id,
    invalid,
    onChange,
    value,
}: ITaskPickerProps) {
    const { __ } = useI18N();
    const { projects: api } = useAPI();
    const { workspace } = useWorkspace();
    const workspaceId = workspace?.id ?? '';
    const [text, setText] = useState('');
    const [found, setFound] = useState<IFoundTask[]>([]);
    const [projectNames, setProjectNames] = useState<Map<string, string>>(
        () => new Map(),
    );

    useEffect(() => {
        const query = text.trim();
        if (!query || !workspaceId) {
            setFound([]);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            const number = /^#?(\d+)$/.exec(query)?.[1];
            try {
                if (number) {
                    const res = await api
                        .projectsTasksByNumberNumberGet(
                            workspaceId,
                            Number(number),
                        )
                        .catch(() => null);
                    if (!cancelled) setFound(res ? [res.data] : []);
                    return;
                }
                if (query.length < 2) {
                    setFound([]);
                    return;
                }
                const projects = (
                    await api.projectsMyGet(workspaceId)
                ).data.list
                    .filter((p) => !p.archived_at)
                    .slice(0, PROJECTS_SEARCHED);
                const lists = await Promise.all(
                    projects.map((p) =>
                        listProjectTasks(api, workspaceId, p.id, {
                            completed: true,
                            name: query,
                            range: `items=0-${PER_PROJECT - 1}`,
                        }).catch(() => null),
                    ),
                );
                if (cancelled) return;
                setProjectNames(new Map(projects.map((p) => [p.id, p.name])));
                setFound(
                    lists
                        .flatMap((res) => res?.data.list ?? [])
                        .slice(0, SHOWN),
                );
            } catch {
                if (!cancelled) setFound([]);
            }
        }, SEARCH_DELAY_MS);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [api, text, workspaceId]);

    const shown = exclude ? found.filter((t) => t.id !== exclude) : found;

    if (value) {
        return (
            <div
                className={cn('flex', 'gap-2', 'items-center')}
                data-slot="task-picker"
            >
                <ReferenceChip
                    className={cn('text-sm')}
                    id={value}
                    kind="task"
                />
                <button
                    aria-label={__('Pick another task')}
                    className={cn(
                        'hover:bg-muted',
                        'p-1',
                        'rounded-sm',
                        'text-muted-foreground',
                    )}
                    title={__('Pick another task')}
                    type="button"
                    onClick={() => onChange(null)}
                >
                    <X className={cn('size-4')} />
                </button>
            </div>
        );
    }
    return (
        <div
            className={cn('flex', 'flex-col', 'gap-1')}
            data-slot="task-picker"
        >
            <Input
                aria-invalid={invalid}
                autoComplete="off"
                id={id}
                placeholder={__('Task number or name…')}
                value={text}
                onChange={(e) => setText(e.target.value)}
            />
            {shown.length > 0 && (
                <ul
                    aria-label={__('Tasks found')}
                    className={cn(
                        'border',
                        'flex',
                        'flex-col',
                        'max-h-56',
                        'overflow-y-auto',
                        'p-1',
                        'rounded-md',
                    )}
                    role="listbox"
                >
                    {shown.map((task) => (
                        <li key={task.id}>
                            <button
                                className={cn(
                                    'flex',
                                    'gap-2',
                                    'hover:bg-accent',
                                    'items-baseline',
                                    'px-2',
                                    'py-1.5',
                                    'rounded-sm',
                                    'text-left',
                                    'text-sm',
                                    'w-full',
                                )}
                                role="option"
                                type="button"
                                onClick={() => {
                                    onChange(task.id);
                                    setText('');
                                }}
                            >
                                <span
                                    className={cn(
                                        'tabular-nums',
                                        'text-muted-foreground',
                                    )}
                                >
                                    #{task.number}
                                </span>
                                <span className={cn('flex-1', 'truncate')}>
                                    {task.name}
                                </span>
                                {projectNames.get(task.project) && (
                                    <span
                                        className={cn(
                                            'shrink-0',
                                            'text-muted-foreground',
                                            'text-xs',
                                        )}
                                    >
                                        {projectNames.get(task.project)}
                                    </span>
                                )}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
