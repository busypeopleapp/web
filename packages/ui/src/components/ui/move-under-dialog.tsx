import { useEffect, useState } from 'react';

import { Alert, AlertDescription } from '@busypeople/ui/components/alert';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { Input } from '@busypeople/ui/components/input';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import useLeavesWarning, {
    type ITaskLeaves,
} from '@busypeople/ui/hooks/projects/use-leaves-warning';
import { cn } from '@busypeople/ui/lib/utils';

import { TriangleAlert, X } from 'lucide-react';

/** A task the moved one can go under. */
export interface IParentCandidate {
    id: string;
    name: string;
    number: number;
}

interface IMoveUnderDialogProps {
    /** What the task leaves once a subtask: subtasks have neither. */
    leaves?: ITaskLeaves;
    /** Moves it; resolves true once moved (the dialog then closes). */
    onMove: (parent: IParentCandidate) => Promise<boolean>;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    /**
     * The tasks it can go under, for a number or a name (empty: the
     * latest ones). Only valid parents: top-level, not archived, not the
     * task itself.
     */
    search: (query: string) => Promise<IParentCandidate[]>;
    /** The task moved. */
    task: { name: string; number: number };
}

/** Wait after typing before searching. */
const SEARCH_DELAY_MS = 250;

/**
 * "Move under a task…": picks the task it becomes a subtask of, warns
 * about the milestone and sprint it leaves, then moves it.
 */
export function MoveUnderDialog({
    leaves,
    onMove,
    onOpenChange,
    open,
    search,
    task,
}: IMoveUnderDialogProps) {
    const { __ } = useI18N();
    const [text, setText] = useState('');
    const [found, setFound] = useState<IParentCandidate[]>([]);
    const [searched, setSearched] = useState(false);
    const [picked, setPicked] = useState<IParentCandidate | null>(null);
    const [moving, setMoving] = useState(false);

    // Each opening starts afresh.
    useEffect(() => {
        if (!open) return;
        setText('');
        setPicked(null);
    }, [open]);

    useEffect(() => {
        if (!open || picked) return;
        let cancelled = false;
        const timer = setTimeout(
            () => {
                search(text.trim())
                    .then((list) => {
                        if (cancelled) return;
                        setFound(list);
                        setSearched(true);
                    })
                    .catch(() => {
                        if (cancelled) return;
                        setFound([]);
                        setSearched(true);
                    });
            },
            text ? SEARCH_DELAY_MS : 0,
        );
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [open, picked, search, text]);

    const move = async () => {
        if (!picked) return;
        setMoving(true);
        try {
            if (await onMove(picked)) onOpenChange(false);
        } finally {
            setMoving(false);
        }
    };

    const leavesWarning = useLeavesWarning();
    const warning = leavesWarning(task.number, leaves);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn('sm:max-w-md')}
                data-slot="move-under-dialog"
            >
                <DialogHeader>
                    <DialogTitle>
                        {__('Move #%d under a task', task.number)}
                    </DialogTitle>
                    <DialogDescription>
                        {__(
                            '%s becomes a subtask of the task you pick.',
                            task.name,
                        )}
                    </DialogDescription>
                </DialogHeader>
                {picked ? (
                    <div
                        className={cn(
                            'border',
                            'flex',
                            'gap-2',
                            'items-center',
                            'px-3',
                            'py-2',
                            'rounded-md',
                            'text-sm',
                        )}
                    >
                        <span
                            className={cn(
                                'tabular-nums',
                                'text-muted-foreground',
                            )}
                        >
                            {`#${picked.number}`}
                        </span>
                        <span className={cn('flex-1', 'truncate')}>
                            {picked.name}
                        </span>
                        <button
                            aria-label={__('Pick another task')}
                            className={cn(
                                'hover:bg-muted',
                                'p-1',
                                'rounded-sm',
                                'text-muted-foreground',
                            )}
                            disabled={moving}
                            title={__('Pick another task')}
                            type="button"
                            onClick={() => setPicked(null)}
                        >
                            <X className={cn('size-4')} />
                        </button>
                    </div>
                ) : (
                    <div className={cn('flex', 'flex-col', 'gap-1')}>
                        <Input
                            aria-label={__('Task number or name…')}
                            autoComplete="off"
                            placeholder={__('Task number or name…')}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                        {found.length > 0 ? (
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
                                {found.map((t) => (
                                    <li key={t.id}>
                                        <button
                                            aria-selected={false}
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
                                            onClick={() => setPicked(t)}
                                        >
                                            <span
                                                className={cn(
                                                    'tabular-nums',
                                                    'text-muted-foreground',
                                                )}
                                            >
                                                {`#${t.number}`}
                                            </span>
                                            <span
                                                className={cn(
                                                    'flex-1',
                                                    'truncate',
                                                )}
                                            >
                                                {t.name}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            searched && (
                                <p
                                    className={cn(
                                        'px-1',
                                        'text-muted-foreground',
                                        'text-sm',
                                    )}
                                >
                                    {__('No task it can go under.')}
                                </p>
                            )
                        )}
                    </div>
                )}
                {warning && (
                    <Alert>
                        <TriangleAlert className={cn('size-4')} />
                        <AlertDescription>{warning}</AlertDescription>
                    </Alert>
                )}
                <DialogFooter>
                    <Button
                        disabled={moving}
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                    >
                        {__('Cancel')}
                    </Button>
                    <Button
                        disabled={!picked || moving}
                        onClick={() => void move()}
                    >
                        {picked
                            ? __('Move under #%d', picked.number)
                            : __('Move')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
