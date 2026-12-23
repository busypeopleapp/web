import { useEffect, useState } from 'react';

import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import { CaptionButton } from '@busypeople/ui/components/rich-text-editor-caption';
import { TodoTaskDialog } from '@busypeople/ui/components/rich-text-editor-task-dialog';
import { TodoLinkTaskDialog } from '@busypeople/ui/components/rich-text-editor-todo-link-dialog';
import { TodoRemoveTaskDialog } from '@busypeople/ui/components/rich-text-editor-todo-remove-dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useEditorEditable from '@busypeople/ui/hooks/use-editor-editable';
import {
    calloutEmojiFor,
    type CalloutVariant,
} from '@busypeople/ui/lib/rich-text-callout';
import { CODE_LANGUAGES } from '@busypeople/ui/lib/rich-text-languages';
import type { ITodoTaskDefaults } from '@busypeople/ui/lib/rich-text-task';
import { cn } from '@busypeople/ui/lib/utils';

import {
    NodeViewContent,
    type NodeViewProps,
    NodeViewWrapper,
} from '@tiptap/react';
import { Link2, ListPlus, Trash2 } from 'lucide-react';

/** Emojis offered for a callout; the first one: none. */
const CALLOUT_EMOJIS = ['', 'ℹ️', '💡', '⚠️', '🚨', '✅', '📝', '📌', '❓'];

/**
 * A callout: its emoji and its blocks in a coloured box. While editing,
 * small selects change its kind and its emoji.
 */
export function CalloutView({ editor, node, updateAttributes }: NodeViewProps) {
    const editable = useEditorEditable(editor);
    const { __, __p } = useI18N();
    const variant = node.attrs.variant as string;
    const emoji = (node.attrs.emoji as null | string) ?? '';
    const labels: Record<string, string> = {
        danger: __p('callout', 'Danger'),
        info: __p('callout', 'Information'),
        neutral: __p('callout', 'Neutral'),
        success: __p('callout', 'Success'),
        tip: __p('callout', 'Tip'),
        warning: __p('callout', 'Warning'),
    };

    return (
        <NodeViewWrapper
            className={cn('group/callout', 'relative')}
            data-callout=""
            data-slot="rich-text-editor-callout"
            data-variant={variant}
        >
            {emoji && (
                <span
                    aria-hidden
                    className={cn('select-none', 'shrink-0')}
                    contentEditable={false}
                    data-slot="rich-text-editor-callout-emoji"
                >
                    {emoji}
                </span>
            )}
            <NodeViewContent className={cn('flex-1', 'min-w-0')} />
            {editable && (
                <span
                    className={cn(
                        'absolute',
                        'flex',
                        'gap-1',
                        'group-focus-within/callout:opacity-100',
                        'group-hover/callout:opacity-100',
                        'opacity-0',
                        'right-1',
                        'top-1',
                    )}
                    contentEditable={false}
                >
                    <select
                        aria-label={__('Callout emoji')}
                        className={cn(
                            'bg-background',
                            'border',
                            'h-6',
                            'rounded-sm',
                            'text-xs',
                        )}
                        value={emoji}
                        onChange={(e) =>
                            updateAttributes({ emoji: e.target.value || null })
                        }
                    >
                        {CALLOUT_EMOJIS.map((e) => (
                            <option key={e || 'none'} value={e}>
                                {e || __('No emoji')}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label={__('Callout kind')}
                        className={cn(
                            'bg-background',
                            'border',
                            'h-6',
                            'rounded-sm',
                            'text-xs',
                        )}
                        value={variant}
                        onChange={(e) => {
                            const next = e.target.value as CalloutVariant;
                            // The emoji follows the kind, unless chosen.
                            updateAttributes({
                                emoji: calloutEmojiFor(
                                    (node.attrs.emoji as null | string) ?? null,
                                    variant as CalloutVariant,
                                    next,
                                ),
                                variant: next,
                            });
                        }}
                    >
                        {Object.entries(labels).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </span>
            )}
        </NodeViewWrapper>
    );
}

/**
 * A code block: a header with its language and a way back to text (while
 * editing), then the code. In the block, never over it.
 */
export function CodeBlockView({
    editor,
    getPos,
    node,
    updateAttributes,
}: NodeViewProps) {
    const editable = useEditorEditable(editor);
    const { __ } = useI18N();
    const language = (node.attrs.language as null | string) ?? 'plaintext';

    return (
        <NodeViewWrapper
            className={cn('relative')}
            data-language={language}
            data-slot="rich-text-editor-code-block"
        >
            {editable && (
                <div
                    className={cn(
                        'flex',
                        'gap-1',
                        'items-center',
                        'justify-end',
                        'pt-1.5',
                        'px-2',
                    )}
                    contentEditable={false}
                    data-slot="rich-text-editor-code-block-header"
                >
                    <select
                        aria-label={__('Code block language')}
                        className={cn(
                            'bg-transparent',
                            'cursor-pointer',
                            'h-6',
                            'outline-none',
                            'rounded-sm',
                            'text-xs',
                        )}
                        value={language}
                        onChange={(e) =>
                            updateAttributes({ language: e.target.value })
                        }
                    >
                        {CODE_LANGUAGES.map((l) => (
                            <option key={l.id} value={l.id}>
                                {l.label}
                            </option>
                        ))}
                    </select>
                    <CaptionButton
                        attrs={node.attrs}
                        className={cn('p-0.5')}
                        onSave={updateAttributes}
                    />
                    <button
                        aria-label={__('Remove code block')}
                        className={cn(
                            'cursor-pointer',
                            'hover:opacity-100',
                            'opacity-70',
                            'px-1',
                            'text-xs',
                        )}
                        title={__('Remove code block')}
                        type="button"
                        onClick={() => {
                            const pos = getPos();
                            if (typeof pos !== 'number') return;
                            editor
                                .chain()
                                .focus()
                                .setTextSelection(pos + 1)
                                .toggleCodeBlock()
                                .run();
                        }}
                    >
                        ¶
                    </button>
                </div>
            )}
            <pre>
                <NodeViewContent<'code'> as="code" />
            </pre>
        </NodeViewWrapper>
    );
}

/**
 * A to-do item. Linked to a task (`task`), its checkbox follows the task
 * and can't be ticked here, the task shown after it; while editing, the
 * task can be deleted or the to-do unlinked from it. Otherwise, while
 * editing, it can be made a task.
 */
export function TaskItemView({
    editor,
    extension,
    node,
    updateAttributes,
}: NodeViewProps) {
    const editable = useEditorEditable(editor);
    const { __ } = useI18N();
    const { get, request } = useReferences();
    const [making, setMaking] = useState(false);
    const [removing, setRemoving] = useState(false);
    const [linking, setLinking] = useState(false);
    const task = node.attrs.task as null | string;
    const { getTaskDefaults, onTaskCreated } = extension.options as {
        getTaskDefaults: () => false | ITodoTaskDefaults | null;
        onTaskCreated: (taskId: string) => void;
    };
    // In a task's description: a subtask of it.
    const defaults = getTaskDefaults();
    const inTask = !!defaults && !!defaults.parent;
    const makeLabel = inTask ? __('Make it a subtask') : __('Make it a task');
    const removeLabel = inTask ? __('Delete subtask') : __('Delete task');
    const linkLabel = __('Link to a task');
    const hoverButton = cn(
        'focus-visible:opacity-100',
        'group-hover/todo:opacity-100',
        'hover:bg-muted',
        'opacity-0',
        'p-0.5',
        'rounded-sm',
        'shrink-0',
        'text-muted-foreground',
    );

    useEffect(() => {
        if (task) request([{ id: task, kind: 'task' }]);
    }, [request, task]);
    const resolved = task ? get('task', task) : undefined;
    // The task's own state when known; the stored one otherwise.
    const live = !!resolved && !resolved.deleted && !resolved.restricted;
    const checked = live ? !!resolved.completed : !!node.attrs.checked;
    // A task seen, in a project: it can be deleted from here.
    const removable =
        editable && live && !!resolved.project && !!resolved.number;

    return (
        <NodeViewWrapper
            className={cn('group/todo')}
            data-checked={checked}
            data-task={task ?? undefined}
            data-type="taskItem"
        >
            <label contentEditable={false}>
                <input
                    aria-label={
                        task ? __('Done when its task is done') : __('Done')
                    }
                    checked={checked}
                    disabled={!!task || !editable}
                    type="checkbox"
                    onChange={(e) =>
                        updateAttributes({ checked: e.target.checked })
                    }
                />
            </label>
            <NodeViewContent as="div" />
            {task ? (
                <span
                    className={cn('max-w-full', 'min-w-0')}
                    contentEditable={false}
                    data-slot="rich-text-editor-todo-task"
                >
                    <ReferenceChip
                        className={cn('min-w-0')}
                        id={task}
                        kind="task"
                    />
                    {removable && (
                        <button
                            aria-label={removeLabel}
                            className={cn(
                                'focus-visible:opacity-100',
                                'group-hover/todo:opacity-100',
                                'hover:bg-muted',
                                'hover:text-destructive',
                                'ml-1',
                                'opacity-0',
                                'p-0.5',
                                'rounded-sm',
                                'shrink-0',
                                'text-muted-foreground',
                            )}
                            title={removeLabel}
                            type="button"
                            onClick={() => setRemoving(true)}
                        >
                            <Trash2 className={cn('size-3.5')} />
                        </button>
                    )}
                </span>
            ) : (
                editable && (
                    <span
                        className={cn('flex', 'gap-0.5', 'shrink-0')}
                        contentEditable={false}
                    >
                        {/* Made a new task: not in a subtask's description. */}
                        {defaults !== false && (
                            <button
                                aria-label={makeLabel}
                                className={cn(hoverButton)}
                                title={makeLabel}
                                type="button"
                                onClick={() => setMaking(true)}
                            >
                                <ListPlus className={cn('size-4')} />
                            </button>
                        )}
                        <button
                            aria-label={linkLabel}
                            className={cn(hoverButton)}
                            title={linkLabel}
                            type="button"
                            onClick={() => setLinking(true)}
                        >
                            <Link2 className={cn('size-4')} />
                        </button>
                    </span>
                )
            )}
            {/* Unlinked: a plain to-do, ticked as its task was. */}
            {removing && removable && task && (
                <TodoRemoveTaskDialog
                    number={resolved.number!}
                    open
                    project={resolved.project!}
                    subTask={inTask}
                    task={task}
                    onOpenChange={(open) => !open && setRemoving(false)}
                    onUnlinked={() => updateAttributes({ checked, task: null })}
                />
            )}
            {linking && (
                <TodoLinkTaskDialog
                    exclude={(defaults || null)?.parent}
                    open
                    onLinked={(id) => updateAttributes({ task: id })}
                    onOpenChange={(open) => !open && setLinking(false)}
                />
            )}
            {making && (
                <TodoTaskDialog
                    defaults={defaults || null}
                    open
                    text={node.firstChild?.textContent ?? ''}
                    onCreated={(id) => {
                        updateAttributes({ task: id });
                        onTaskCreated(id);
                    }}
                    onOpenChange={(open) => !open && setMaking(false)}
                />
            )}
        </NodeViewWrapper>
    );
}
