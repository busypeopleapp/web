import 'highlight.js/styles/github-dark.css';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { documentMarkdown } from '@busypeople/lib/documents/markdown';
import type { EditorProfile } from '@busypeople/lib/documents/profiles';
import type { EmojiCatalog, IEmoji } from '@busypeople/lib/emoji/catalog';
import { Button } from '@busypeople/ui/components/button';
import { MarkdownView } from '@busypeople/ui/components/markdown-view';
import { BlockHandle } from '@busypeople/ui/components/rich-text-editor-block-handle';
import { CaptionDialog } from '@busypeople/ui/components/rich-text-editor-caption';
import {
    EventPickerDialog,
    MessagePickerDialog,
    PagePickerDialog,
} from '@busypeople/ui/components/rich-text-editor-embed-pickers';
import { LinkDialog } from '@busypeople/ui/components/rich-text-editor-link-dialog';
import {
    BlockSelectionToolbar,
    LinkToolbar,
    EmojiSuggestionMenu,
    FixedToolbar,
    type ISlashItem,
    SelectionToolbar,
    SlashMenu,
    TableToolbar,
} from '@busypeople/ui/components/rich-text-editor-menus';
import { WidgetDialog } from '@busypeople/ui/components/rich-text-editor-widget-dialog';
import useEmoji from '@busypeople/ui/hooks/emoji/use';
import useCustomEmoji from '@busypeople/ui/hooks/emoji/use-custom';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import useStorage from '@busypeople/ui/hooks/storage/use';
import useWorkspace from '@busypeople/ui/hooks/workspace/use';
import useWorkspaceState from '@busypeople/ui/hooks/workspace/use-state';
import { Collab } from '@busypeople/ui/lib/rich-text-collab';
import {
    commentAnchor,
    commentsView,
    type IRichTextComments,
    redrawComments,
} from '@busypeople/ui/lib/rich-text-comments';
import { markDateToOpen } from '@busypeople/ui/lib/rich-text-date-open';
import { emojiContent } from '@busypeople/ui/lib/rich-text-emoji';
import { editorExtensions } from '@busypeople/ui/lib/rich-text-extensions';
import {
    uploadErrorMessage,
    uploadFiles,
} from '@busypeople/ui/lib/rich-text-file-nodes';
import {
    type IRichTextEditorFiles,
    useWorkspaceFiles,
} from '@busypeople/ui/lib/rich-text-files';
import type { ITodoTaskDefaults } from '@busypeople/ui/lib/rich-text-task';
import { cn } from '@busypeople/ui/lib/utils';

import type { Editor, JSONContent } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import type { SuggestionProps } from '@tiptap/suggestion';
import {
    Code2 as CodeBlockIcon,
    Columns2 as ColumnsIcon,
    Columns3 as Columns3Icon,
    CalendarDays as EventIcon,
    CalendarClock as DateIcon,
    ListTree as ContentsIcon,
    MessageSquareQuote as MessageQuoteIcon,
    FileText as PageLinkIcon,
    Radical as InlineMathIcon,
    Sigma as MathIcon,
    Workflow as DiagramIcon,
    ListChecks as TodoIcon,
    ListCollapse as ToggleIcon,
    Megaphone as CalloutIcon,
    Minus as DividerIcon,
    Quote as QuoteIcon,
    Table as TableIcon,
    Heading1 as Heading1Icon,
    Heading2 as Heading2Icon,
    Heading3 as Heading3Icon,
    Link as LinkIcon,
    LayoutDashboard as WidgetIcon,
    List as ListIcon,
    ListOrdered as ListOrderedIcon,
    FileCode as MarkdownIcon,
    PanelTop as ToolbarIcon,
    Paperclip as PaperclipIcon,
    Pilcrow as ParagraphIcon,
    X as XIcon,
} from 'lucide-react';
import { DateTime } from 'luxon';

interface IRichTextEditorProps {
    className?: string;
    /**
     * Co-edited: the document's steps are counted from `version`, this
     * tab's tagged `clientID`. `value` is then only the starting content:
     * the document changes through its steps, never from `value`.
     */
    collab?: { clientID: string; documentId: string; version: number };
    /**
     * Commenting only (a commenter, `readOnly` for the content): text can
     * be selected and commented, never changed.
     */
    commentOnly?: boolean;
    /** What the page does with comment threads (pages only). */
    comments?: IRichTextComments;
    /**
     * Small (a comment): no frame switches (Markdown, toolbar), a short
     * minimum height.
     */
    compact?: boolean;
    /**
     * Storage for the files dropped, pasted or attached in the editor.
     * Pass `false` to disable files.
     *
     * @defaultValue The current workspace's files, when one is selected.
     */
    files?: false | IRichTextEditorFiles;
    /**
     * "See the edits" of a top-level block: its id as the editor has it,
     * and its index among the blocks (to find it in the latest version).
     */
    onBlockHistory?: (block: {
        id: string;
        index: number;
        type: string;
    }) => void;
    onChange: (doc: JSONContent) => void;
    /** The editor, once made (co-editing drives it). */
    onEditor?: (editor: Editor | null) => void;
    /** A task was made from a to-do (the page's subtasks to read again…). */
    onTaskCreated?: (taskId: string) => void;
    /**
     * Called when uploads start (`true`) and when the last one ends
     * (`false`). Files are inserted in the document only once uploaded.
     */
    onUploadingChange?: (uploading: boolean) => void;
    placeholder?: string;
    /**
     * What the document is for: decides which blocks and marks it may hold,
     * as the server does.
     */
    profile: EditorProfile;
    /**
     * When true, the editor is non-editable and its menus are off. Always
     * so in a read-only workspace (no commenting either).
     */
    readOnly?: boolean;
    /**
     * Where a task made from a to-do goes: a task's description makes
     * subtasks of it, a milestone's tasks in it, a page tasks in its linked
     * project. None: the user picks a project. False: no tasks made from
     * to-dos here (a subtask's description: subtasks have none).
     */
    taskDefaults?: false | ITodoTaskDefaults | null;
    value: JSONContent | null | undefined;
}

/** Where the choice of a fixed toolbar is kept, for every editor. */
const TOOLBAR_KEY = 'editor.toolbar';
/** Editors on screen, told when the choice changes. */
const toolbarListeners = new Set<(on: boolean) => void>();

/**
 * Whether the user wants the fixed toolbar over editors, besides the `/`
 * menu: their last choice, kept in the browser, the same for every editor
 * (those on screen follow a change at once). Off by default.
 */
function useToolbarChoice(): [boolean, (on: boolean) => void] {
    const store = useStorage();
    const [on, setOn] = useState(() =>
        store.getOrDefault<boolean>(TOOLBAR_KEY, false),
    );
    useEffect(() => {
        toolbarListeners.add(setOn);
        return () => {
            toolbarListeners.delete(setOn);
        };
    }, []);
    const change = (next: boolean) => {
        // Kept with no expiry.
        store.set(TOOLBAR_KEY, next, null);
        for (const listener of toolbarListeners) listener(next);
    };
    return [on, change];
}

/** Emoji offered by the `:` menu. */
const EMOJI_MENU_LIMIT = 8;
/** Letters typed after `:` before the menu offers emoji. */
const EMOJI_MENU_MIN = 2;

/**
 * Loads the emoji catalog (standard and custom) and hands it over: only
 * where emoji are typed, so read-only views don't load it.
 */
function EmojiCatalogSource({
    onCatalog,
}: {
    onCatalog: (catalog: EmojiCatalog | null) => void;
}) {
    const data = useEmoji();
    useEffect(() => {
        onCatalog(data?.catalog ?? null);
    }, [data, onCatalog]);
    return null;
}

const EMPTY_DOC: JSONContent = {
    content: [{ type: 'paragraph' }],
    type: 'doc',
};

/**
 * A rich text editor on ProseMirror JSON (`value` / `onChange`), its schema
 * built from the document's profile. Blocks come from the `/` menu, and
 * formatting from the toolbar over selected text; Markdown shortcuts and
 * the usual keys work too.
 */
const RichTextEditor = ({
    className,
    collab,
    commentOnly: commentOnlyProp = false,
    comments: commentsProp,
    compact = false,
    files,
    onBlockHistory,
    onChange,
    onEditor,
    onTaskCreated,
    onUploadingChange,
    placeholder,
    profile,
    readOnly: readOnlyProp = false,
    taskDefaults = null,
    value,
}: IRichTextEditorProps) => {
    const { __, __p } = useI18N();
    // A read-only workspace: only read. Threads still show, none started.
    const { readOnly: workspaceReadOnly } = useWorkspaceState();
    const readOnly = readOnlyProp || workspaceReadOnly;
    const commentOnly = commentOnlyProp && !workspaceReadOnly;
    const comments = useMemo(
        () =>
            commentsProp && workspaceReadOnly
                ? {
                      ...commentsProp,
                      onStart: undefined,
                      onStartBlock: undefined,
                  }
                : commentsProp,
        [commentsProp, workspaceReadOnly],
    );
    const workspaceFiles = useWorkspaceFiles();
    const storage = files === false ? null : (files ?? workspaceFiles);

    // Extensions and editor props are created once: they read the latest
    // values through refs.
    const storageRef = useRef(storage);
    const startUploadRef = useRef<(list: File[], pos: number) => boolean>(
        () => false,
    );
    const onUploadingChangeRef = useRef(onUploadingChange);
    const fileInput = useRef<HTMLInputElement>(null);
    // Where a link chosen in the `/` menu goes; null: its dialog closed.
    const [linkAt, setLinkAt] = useState<null | number>(null);
    // Where a widget chosen in the `/` menu goes; null: its dialog closed.
    const [widgetAt, setWidgetAt] = useState<null | number>(null);
    // The current table's attributes while its title and description are
    // edited; null: closed.
    const [tableCaption, setTableCaption] = useState<null | Record<
        string,
        unknown
    >>(null);
    // Where a quoted message or an event card goes, while it's picked.
    const [pickAt, setPickAt] = useState<null | {
        at: number;
        kind: 'event' | 'message' | 'page';
    }>(null);
    const [toolbar, setToolbar] = useToolbarChoice();
    // The content shown as Markdown, read-only, instead of the editor.
    const [markdown, setMarkdown] = useState(false);
    // Its linked to-dos ticked as the page shows them: as their tasks are.
    const { get: getReference, hidden, openPage, pageOf } = useReferences();
    const todoChecked = useCallback(
        (task: string) => {
            const resolved = getReference('task', task);
            return resolved && !resolved.deleted && !resolved.restricted
                ? !!resolved.completed
                : undefined;
        },
        [getReference],
    );
    // Its references as `x-busypeople:` links, as exports write them: the
    // Markdown copied imports back into this workspace.
    const { appDomain, workspace } = useWorkspace();
    const linkBase =
        appDomain && workspace
            ? { domain: appDomain, workspace: workspace.id }
            : null;

    // The placeholders: with the toolbar off, they point to the `/` menu.
    const slashHint = __('Type / for blocks');
    // Small (a comment): its own placeholder only, no hint.
    const placeholders =
        toolbar || compact
            ? { empty: placeholder ?? '', line: '' }
            : {
                  empty: placeholder
                      ? __('%s (type / for blocks)', placeholder)
                      : slashHint,
                  line: slashHint,
              };
    const placeholdersRef = useRef(placeholders);
    const taskDefaultsRef = useRef(taskDefaults);
    const onTaskCreatedRef = useRef(onTaskCreated);
    const openPageRef = useRef<(href: string) => boolean>(() => false);
    useEffect(() => {
        openPageRef.current = (href) => {
            const page = pageOf(href);
            if (page !== null) openPage(page);
            return page !== null;
        };
        storageRef.current = storage;
        taskDefaultsRef.current = taskDefaults;
        onTaskCreatedRef.current = onTaskCreated;
        onUploadingChangeRef.current = onUploadingChange;
    });

    const [pendingUploads, setPendingUploads] = useState(0);
    const [uploadErrors, setUploadErrors] = useState<
        { id: number; message: string }[]
    >([]);

    const uploading = pendingUploads > 0;
    useEffect(() => {
        onUploadingChangeRef.current?.(uploading);
    }, [uploading]);

    // The `/` menu: open while the suggestion is, its keys handled here.
    const [slash, setSlash] = useState<null | SuggestionProps<ISlashItem>>(
        null,
    );
    const [slashActive, setSlashActive] = useState(0);
    const slashItemsRef = useRef<ISlashItem[]>([]);
    const slashKeyRef = useRef<(event: KeyboardEvent) => boolean>(() => false);

    // The `:` menu, the same way; the catalog it searches, once loaded.
    const [emojiMenu, setEmojiMenu] = useState<null | SuggestionProps<IEmoji>>(
        null,
    );
    const [emojiActive, setEmojiActive] = useState(0);
    const emojiKeyRef = useRef<(event: KeyboardEvent) => boolean>(() => false);
    const catalogRef = useRef<EmojiCatalog | null>(null);
    const setCatalog = useCallback((catalog: EmojiCatalog | null) => {
        catalogRef.current = catalog;
    }, []);
    // The workspace's custom emoji now: a `:shortcode:` typed becomes one.
    const { custom } = useCustomEmoji();
    const customRef = useRef(custom);
    useEffect(() => {
        customRef.current = custom;
    }, [custom]);

    const slashItems = (editor: Editor): ISlashItem[] =>
        [
            {
                icon: ParagraphIcon,
                id: 'paragraph',
                keywords: ['text', 'paragraph', 'plain'],
                label: __p('editor-block', 'Text'),
                requires: 'paragraph',
                run: (e: Editor) => e.chain().focus().setParagraph().run(),
            },
            ...([1, 2, 3] as const).map((level) => ({
                icon: [Heading1Icon, Heading2Icon, Heading3Icon][level - 1],
                id: `heading${level}`,
                keywords: ['heading', 'title', `h${level}`],
                label: __('Heading %s', level),
                requires: 'heading',
                run: (e: Editor) =>
                    e.chain().focus().setHeading({ level }).run(),
            })),
            {
                icon: ListIcon,
                id: 'bulletList',
                keywords: ['bullet', 'list', 'unordered'],
                label: __('Bullet list'),
                requires: 'bulletList',
                run: (e: Editor) => e.chain().focus().toggleBulletList().run(),
            },
            {
                icon: ListOrderedIcon,
                id: 'orderedList',
                keywords: ['numbered', 'ordered', 'list'],
                label: __('Numbered list'),
                requires: 'orderedList',
                run: (e: Editor) => e.chain().focus().toggleOrderedList().run(),
            },
            {
                icon: CodeBlockIcon,
                id: 'codeBlock',
                keywords: ['code', 'snippet', 'pre'],
                label: __('Code block'),
                requires: 'codeBlock',
                run: (e: Editor) =>
                    e
                        .chain()
                        .focus()
                        .setCodeBlock({ language: 'plaintext' })
                        .run(),
            },
            {
                icon: QuoteIcon,
                id: 'blockquote',
                keywords: ['quote', 'citation', 'blockquote'],
                label: __p('editor-block', 'Quote'),
                requires: 'blockquote',
                run: (e: Editor) => e.chain().focus().toggleBlockquote().run(),
            },
            {
                icon: CalloutIcon,
                id: 'callout',
                keywords: ['callout', 'note', 'info', 'warning', 'tip'],
                label: __p('editor-block', 'Callout'),
                requires: 'callout',
                run: (e: Editor) => e.chain().focus().setCallout().run(),
            },
            {
                icon: ToggleIcon,
                id: 'details',
                keywords: ['toggle', 'details', 'collapse', 'fold'],
                label: __p('editor-block', 'Toggle'),
                requires: 'details',
                run: (e: Editor) => e.chain().focus().setDetails().run(),
            },
            {
                icon: TodoIcon,
                id: 'taskList',
                keywords: ['todo', 'to-do', 'task', 'checkbox', 'check'],
                label: __p('editor-block', 'To-do list'),
                requires: 'taskList',
                run: (e: Editor) => e.chain().focus().toggleTaskList().run(),
            },
            {
                icon: ColumnsIcon,
                id: 'columns2',
                keywords: ['columns', 'layout', 'side'],
                label: __p('editor-block', '2 columns'),
                requires: 'columns',
                run: (e: Editor) => e.chain().focus().insertColumns(2).run(),
            },
            {
                icon: Columns3Icon,
                id: 'columns3',
                keywords: ['columns', 'layout', 'side'],
                label: __p('editor-block', '3 columns'),
                requires: 'columns',
                run: (e: Editor) => e.chain().focus().insertColumns(3).run(),
            },
            {
                icon: TableIcon,
                id: 'table',
                keywords: ['table', 'grid', 'rows', 'cells'],
                label: __p('editor-block', 'Table'),
                requires: 'table',
                run: (e: Editor) =>
                    e
                        .chain()
                        .focus()
                        .insertTable({ cols: 3, rows: 3, withHeaderRow: true })
                        .run(),
            },
            {
                icon: DividerIcon,
                id: 'horizontalRule',
                keywords: ['divider', 'separator', 'line', 'hr'],
                label: __p('editor-block', 'Divider'),
                requires: 'horizontalRule',
                run: (e: Editor) => e.chain().focus().setHorizontalRule().run(),
            },
            {
                icon: WidgetIcon,
                id: 'widget',
                keywords: ['widget', 'project', 'task', 'progress', 'list'],
                label: __p('editor-block', 'Widget'),
                requires: 'widget',
                run: (e: Editor) => setWidgetAt(e.state.selection.from),
            },
            {
                icon: DiagramIcon,
                id: 'diagram',
                keywords: ['diagram', 'mermaid', 'flowchart', 'chart', 'graph'],
                label: __p('editor-block', 'Diagram (Mermaid)'),
                requires: 'diagram',
                run: (e: Editor) =>
                    e
                        .chain()
                        .focus()
                        .insertContent({
                            attrs: { kind: 'mermaid', source: '' },
                            type: 'diagram',
                        })
                        .run(),
            },
            {
                icon: MathIcon,
                id: 'mathBlock',
                keywords: ['math', 'formula', 'equation', 'latex', 'katex'],
                label: __p('editor-block', 'Math block'),
                requires: 'mathBlock',
                run: (e: Editor) =>
                    e
                        .chain()
                        .focus()
                        .insertContent({
                            attrs: { latex: '' },
                            type: 'mathBlock',
                        })
                        .run(),
            },
            {
                icon: DateIcon,
                id: 'dateMention',
                keywords: ['date', 'day', 'deadline', 'reminder', 'due'],
                label: __p('editor-block', 'Date'),
                requires: 'dateMention',
                run: (e: Editor) => {
                    // Today, its picker opened at once.
                    markDateToOpen(e, e.state.selection.from);
                    e.chain()
                        .focus()
                        .insertContent({
                            attrs: { date: DateTime.now().toISODate() },
                            type: 'dateMention',
                        })
                        .run();
                },
            },
            {
                icon: InlineMathIcon,
                id: 'mathInline',
                keywords: ['math', 'formula', 'inline', 'latex', 'katex'],
                label: __p('editor-block', 'Inline math'),
                requires: 'mathInline',
                run: (e: Editor) =>
                    e
                        .chain()
                        .focus()
                        .insertContent({
                            attrs: { latex: '' },
                            type: 'mathInline',
                        })
                        .run(),
            },
            {
                icon: ContentsIcon,
                id: 'tableOfContents',
                keywords: ['contents', 'toc', 'outline', 'summary', 'headings'],
                label: __p('editor-block', 'Table of contents'),
                requires: 'tableOfContents',
                run: (e: Editor) =>
                    e
                        .chain()
                        .focus()
                        .insertContent({
                            attrs: { maxLevel: 3 },
                            type: 'tableOfContents',
                        })
                        .run(),
            },
            {
                icon: MessageQuoteIcon,
                id: 'messageQuote',
                keywords: ['message', 'chat', 'quote', 'conversation'],
                label: __p('editor-block', 'Chat message'),
                requires: 'messageQuote',
                run: (e: Editor) =>
                    setPickAt({ at: e.state.selection.from, kind: 'message' }),
            },
            {
                icon: EventIcon,
                id: 'eventCard',
                keywords: ['event', 'calendar', 'meeting', 'agenda'],
                label: __p('editor-block', 'Calendar event'),
                requires: 'eventCard',
                run: (e: Editor) =>
                    setPickAt({ at: e.state.selection.from, kind: 'event' }),
            },
            {
                icon: PageLinkIcon,
                id: 'pageLink',
                keywords: ['page', 'link', 'document', 'doc', 'card'],
                label: __p('editor-block', 'Link to a page'),
                requires: 'pageLink',
                run: (e: Editor) =>
                    setPickAt({ at: e.state.selection.from, kind: 'page' }),
            },
            ...(editor.schema.marks.link
                ? [
                      {
                          icon: LinkIcon,
                          id: 'link',
                          keywords: ['link', 'url', 'address', 'web'],
                          label: __p('editor-block', 'Link'),
                          run: (e: Editor) => setLinkAt(e.state.selection.from),
                      },
                  ]
                : []),
            ...(storageRef.current &&
            (editor.schema.nodes.image || editor.schema.nodes.attachment)
                ? [
                      {
                          icon: PaperclipIcon,
                          id: 'file',
                          keywords: ['file', 'image', 'upload', 'attachment'],
                          label: __('File or image'),
                          run: () => fileInput.current?.click(),
                      },
                  ]
                : []),
        ].filter(
            (item) => !item.requires || !!editor.schema.nodes[item.requires],
        );

    // Made once: a new co-editing start makes a new editor (its key).
    const collabRef = useRef(collab);
    // Read by the comment mark on every change; marked again when it changes.
    const commentsRef = useRef(comments);
    // Commenting only: the editor takes selections (to comment), no change.
    const commentOnlyRef = useRef(commentOnly);
    const editable = !readOnly || commentOnly;
    const extensions = useMemo(
        () => [
            ...editorExtensions({
                emoji: {
                    command: ({ editor, props, range }) => {
                        const content = emojiContent(props);
                        if (!content) return;
                        editor
                            .chain()
                            .focus()
                            .deleteRange(range)
                            .insertContent(content)
                            .run();
                    },
                    items: ({ query }) =>
                        query.length < EMOJI_MENU_MIN
                            ? []
                            : (catalogRef.current?.search(
                                  query,
                                  EMOJI_MENU_LIMIT,
                              ) ?? []),
                    render: () => ({
                        onExit: () => setEmojiMenu(null),
                        onKeyDown: ({ event }) => emojiKeyRef.current(event),
                        onStart: (props) => {
                            setEmojiMenu(props);
                            setEmojiActive(0);
                        },
                        onUpdate: (props) => {
                            setEmojiMenu(props);
                            setEmojiActive(0);
                        },
                    }),
                },
                getCommentOnly: () => commentOnlyRef.current,
                getComments: () => commentsRef.current ?? null,
                getFiles: () => storageRef.current,
                getPlaceholders: () => placeholdersRef.current,
                getTaskDefaults: () => taskDefaultsRef.current,
                isLiveEmoji: (code) =>
                    customRef.current.some((e) => e.shortcodes[0] === code),
                onTaskCreated: (taskId) => onTaskCreatedRef.current?.(taskId),
                openPage: (href) => openPageRef.current(href),
                profile,
                slash: {
                    command: ({ editor, props, range }) => {
                        editor.chain().focus().deleteRange(range).run();
                        (props as ISlashItem).run(editor);
                    },
                    items: ({ query }) => {
                        const words = query.trim().toLowerCase();
                        return slashItemsRef.current.filter(
                            (item) =>
                                !words ||
                                item.label.toLowerCase().includes(words) ||
                                item.keywords.some((k) => k.startsWith(words)),
                        );
                    },
                    render: () => ({
                        onExit: () => setSlash(null),
                        onKeyDown: ({ event }) => slashKeyRef.current(event),
                        onStart: (props) => {
                            setSlash(props as SuggestionProps<ISlashItem>);
                            setSlashActive(0);
                        },
                        onUpdate: (props) => {
                            setSlash(props as SuggestionProps<ISlashItem>);
                            setSlashActive(0);
                        },
                    }),
                },
            }),
            ...(collabRef.current ? [Collab.configure(collabRef.current)] : []),
        ],
        [profile],
    );

    const editor = useEditor({
        content: value ?? EMPTY_DOC,
        editable,
        editorProps: {
            handleDrop: (view, event, _slice, moved) => {
                const list = Array.from(event.dataTransfer?.files ?? []);
                if (moved || list.length === 0) return false;
                const pos =
                    view.posAtCoords({
                        left: event.clientX,
                        top: event.clientY,
                    })?.pos ?? view.state.selection.from;
                if (!startUploadRef.current(list, pos)) return false;
                event.preventDefault();
                return true;
            },
            handleKeyDown: (view, event) => {
                if (event.key === 'Tab' && !event.shiftKey) {
                    event.preventDefault();
                    view.dispatch(view.state.tr.insertText('\t'));
                    return true;
                }
                return false;
            },
            handlePaste: (view, event) => {
                const list = Array.from(event.clipboardData?.files ?? []);
                if (list.length === 0) return false;
                return startUploadRef.current(list, view.state.selection.from);
            },
        },
        extensions,
        onUpdate: ({ editor }) => {
            onChange(editor.getJSON());
        },
    });

    // The menu's items and keys follow the editor and the language.
    useEffect(() => {
        if (editor) slashItemsRef.current = slashItems(editor);
    });
    useEffect(() => {
        slashKeyRef.current = (event) => {
            if (!slash) return false;
            const count = slash.items.length;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (count) {
                    const step = event.key === 'ArrowDown' ? 1 : -1;
                    setSlashActive((i) => (i + step + count) % count);
                }
                return true;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
                const item = slash.items[slashActive];
                if (!item) return false;
                slash.command(item);
                return true;
            }
            if (event.key === 'Escape') {
                setSlash(null);
                return true;
            }
            return false;
        };
    }, [slash, slashActive]);
    useEffect(() => {
        emojiKeyRef.current = (event) => {
            // Nothing offered: the keys do what they always do.
            const count = emojiMenu?.items.length ?? 0;
            if (!emojiMenu || count === 0) return false;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setEmojiActive((i) => (i + step + count) % count);
                return true;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
                const item = emojiMenu.items[emojiActive];
                if (!item) return false;
                emojiMenu.command(item);
                return true;
            }
            if (event.key === 'Escape') {
                setEmojiMenu(null);
                return true;
            }
            return false;
        };
    }, [emojiMenu, emojiActive]);

    useEffect(() => {
        startUploadRef.current = (list, pos) => {
            const current = storageRef.current;
            if (!editor || editor.isDestroyed || !editor.isEditable) {
                return false;
            }
            if (!current || commentOnlyRef.current) return false;
            uploadFiles({
                files: list,
                label: (file) => __('Uploading %s…', file.name),
                onDone: () => setPendingUploads((count) => count - 1),
                onError: (file, error) => {
                    const message =
                        uploadErrorMessage(error) ??
                        __('The upload failed, please try again.');
                    setUploadErrors((errors) => [
                        ...errors,
                        {
                            id: Date.now() + Math.random(),
                            message: __(
                                'Could not upload %s: %s',
                                file.name,
                                message,
                            ),
                        },
                    ]);
                },
                onStart: () => setPendingUploads((count) => count + 1),
                pos,
                storage: current,
                unsupported: __('only images can be added here'),
                view: editor.view,
            });
            return true;
        };
    }, [__, editor]);

    // New placeholders are drawn at once (an empty transaction redraws).
    useEffect(() => {
        const { empty, line } = placeholdersRef.current;
        if (empty === placeholders.empty && line === placeholders.line) {
            return;
        }
        placeholdersRef.current = placeholders;
        if (editor && !editor.isDestroyed) {
            editor.view.dispatch(editor.state.tr);
        }
    });

    useEffect(() => {
        if (!editor || editor.isDestroyed) return;
        commentOnlyRef.current = commentOnly;
        if (editor.isEditable === editable) return;
        editor.setEditable(editable);
    }, [commentOnly, editable, editor]);

    useEffect(() => {
        if (commentsRef.current === comments) return;
        commentsRef.current = comments;
        if (editor) redrawComments(editor);
    }, [comments, editor]);

    // The page's ways to show threads (scroll to one, what a block is).
    const bindComments = comments?.bind;
    useEffect(() => {
        if (!bindComments || !editor) return;
        bindComments(commentsView(editor));
        return () => bindComments(null);
    }, [bindComments, editor]);

    useEffect(() => {
        onEditor?.(editor);
        return () => onEditor?.(null);
    }, [editor, onEditor]);

    useEffect(() => {
        // Co-edited: changed by its steps only.
        if (!editor || editor.isDestroyed || collabRef.current) return;
        const current = editor.getJSON();
        const next = value ?? EMPTY_DOC;
        if (JSON.stringify(current) !== JSON.stringify(next)) {
            // A value from outside, not an edit: nothing to undo.
            editor
                .chain()
                .setMeta('addToHistory', false)
                .setContent(next, { emitUpdate: false })
                .run();
        }
    }, [editor, value]);

    if (!editor) return null;

    // An emoji from the toolbar's picker, where the cursor is.
    const insertEmoji = (emoji: IEmoji) => {
        const content = emojiContent(emoji);
        if (content) editor.chain().focus().insertContent(content).run();
    };

    // "See the edits" of a block (its handle), when the page shows them.
    const blockHistory = onBlockHistory
        ? (pos: number) => {
              const node = editor.state.doc.nodeAt(pos);
              const id = node?.attrs['busypeople.id'] as null | string;
              if (!node || !id) return;
              const index = editor.state.doc.resolve(pos).index(0);
              onBlockHistory({ id, index, type: node.type.name });
          }
        : undefined;

    // "Comment" on a whole block (its handle), when the page takes them.
    const startBlock = comments?.onStartBlock;
    const commentBlock = startBlock
        ? (pos: number) => {
              const node = editor.state.doc.nodeAt(pos);
              const id = node?.attrs['busypeople.id'] as null | string;
              if (!node || !id) return;
              const kinds: Record<string, string> = {
                  callout: __p('editor-block', 'Callout'),
                  columns: __p('editor-block', '2 columns'),
                  diagram: __p('editor-block', 'Diagram (Mermaid)'),
                  eventCard: __p('editor-block', 'Calendar event'),
                  horizontalRule: __p('editor-block', 'Divider'),
                  image: __p('editor-block', 'Image'),
                  mathBlock: __p('editor-block', 'Math block'),
                  messageQuote: __p('editor-block', 'Chat message'),
                  pageLink: __p('editor-block', 'Link to a page'),
                  table: __p('editor-block', 'Table'),
                  tableOfContents: __p('editor-block', 'Table of contents'),
                  widget: __p('editor-block', 'Widget'),
              };
              // Its title, else its text, else what it is.
              const title = node.attrs.title as null | string | undefined;
              const label =
                  title?.trim() ||
                  node.textContent.trim().slice(0, 80) ||
                  kinds[node.type.name] ||
                  __('A block');
              startBlock({ id, label });
          }
        : undefined;

    return (
        <div
            className={cn(
                '[&_.tiptap]:min-h-48',
                '[&_.tiptap]:outline-none',
                '[&_.tiptap]:px-3',
                '[&_.tiptap]:py-2',
                'bg-transparent',
                'border',
                'border-input',
                'dark:bg-input/30',
                'focus-within:border-ring',
                'focus-within:ring-[3px]',
                'focus-within:ring-ring/50',
                'relative',
                'rounded-md',
                'shadow-xs',
                'transition-[color,box-shadow]',

                // Room for the Markdown and toolbar switches, top right.
                !compact &&
                    !hidden &&
                    (readOnly
                        ? '[&_.tiptap]:pr-8'
                        : !toolbar && '[&_.tiptap]:pr-16'),
                compact && '[&_.tiptap]:min-h-0',
                compact && '[&_.tiptap]:px-2',
                compact && '[&_.tiptap]:py-1.5',
                className,
            )}
            data-profile={profile}
            data-slot="rich-text-editor"
        >
            {!readOnly && toolbar && !markdown && (
                <FixedToolbar
                    editor={editor}
                    onAttach={
                        storage &&
                        (editor.schema.nodes.image ||
                            editor.schema.nodes.attachment)
                            ? () => fileInput.current?.click()
                            : undefined
                    }
                    onEmoji={
                        editor.schema.nodes.customEmoji
                            ? insertEmoji
                            : undefined
                    }
                />
            )}
            <div
                className={cn(
                    'absolute',
                    'flex',
                    'gap-0.5',
                    'items-center',
                    'right-1',
                    'top-1',
                    'z-10',

                    (compact || hidden) && 'hidden',
                )}
            >
                <Button
                    aria-label={
                        markdown
                            ? __('Back to the text')
                            : __('Show as Markdown')
                    }
                    aria-pressed={markdown}
                    className={cn(
                        'h-6',
                        'hover:opacity-100',
                        'opacity-40',
                        'text-muted-foreground',
                        'w-6',

                        markdown && 'bg-accent',
                        markdown && 'opacity-100',
                    )}
                    data-slot="rich-text-editor-markdown-switch"
                    size="icon-sm"
                    title={
                        markdown
                            ? __('Back to the text')
                            : __('Show as Markdown')
                    }
                    type="button"
                    variant="ghost"
                    onClick={() => setMarkdown((m) => !m)}
                >
                    <MarkdownIcon className={cn('size-3.5')} />
                </Button>
                {!readOnly && !markdown && (
                    <Button
                        aria-label={
                            toolbar
                                ? __('Hide the toolbar')
                                : __('Show the toolbar')
                        }
                        aria-pressed={toolbar}
                        className={cn(
                            'h-7',
                            'text-muted-foreground',
                            'w-7',
                            toolbar && 'bg-accent text-accent-foreground',
                        )}
                        data-slot="rich-text-editor-toolbar-switch"
                        size="icon-sm"
                        title={
                            toolbar
                                ? __('Hide the toolbar')
                                : __('Show the toolbar')
                        }
                        type="button"
                        variant="ghost"
                        onClick={() => setToolbar(!toolbar)}
                    >
                        <ToolbarIcon className={cn('size-4')} />
                    </Button>
                )}
            </div>
            {markdown && (
                <MarkdownView
                    className={cn('p-2', 'pt-9')}
                    markdown={documentMarkdown(
                        editor.getJSON(),
                        linkBase,
                        todoChecked,
                    )}
                />
            )}
            {/* Kept while the Markdown shows: nothing typed is lost. */}
            <EditorContent
                className={cn('text-sm', markdown && 'hidden')}
                editor={editor}
            />
            {!readOnly && (
                <>
                    {!markdown && (
                        <BlockHandle editor={editor} onComment={commentBlock} />
                    )}
                    <SelectionToolbar
                        editor={editor}
                        onComment={
                            comments?.onStart
                                ? () => {
                                      const anchor = commentAnchor(editor);
                                      if (anchor) comments.onStart?.(anchor);
                                  }
                                : undefined
                        }
                    />
                    {editor.schema.nodes.table && (
                        <TableToolbar
                            editor={editor}
                            onCaption={() =>
                                setTableCaption({
                                    ...editor.getAttributes('table'),
                                })
                            }
                        />
                    )}
                </>
            )}
            {/* The caret in a link: its address and "Open". */}
            {!markdown && <LinkToolbar editor={editor} />}
            {/* A block selected whole (clicked): "Comment" on it. */}
            {commentBlock && !markdown && (
                <BlockSelectionToolbar
                    editor={editor}
                    onComment={commentBlock}
                />
            )}
            {/* Commenting only: a block's handle comments it. */}
            {readOnly && (commentBlock || blockHistory) && !markdown && (
                <BlockHandle
                    commentsOnly
                    editor={editor}
                    onComment={commentBlock}
                    onHistory={blockHistory}
                />
            )}
            {/* Commenting only: "Comment" over the selected text, nothing
                else. */}
            {readOnly && commentOnly && comments?.onStart && (
                <SelectionToolbar
                    commentOnly
                    editor={editor}
                    onComment={() => {
                        const anchor = commentAnchor(editor);
                        if (anchor) comments.onStart?.(anchor);
                    }}
                />
            )}
            {slash && !readOnly && (
                <SlashMenu
                    active={slashActive}
                    suggestion={slash}
                    onPick={(item) => slash.command(item)}
                />
            )}
            {!readOnly && <EmojiCatalogSource onCatalog={setCatalog} />}
            {emojiMenu && !readOnly && (
                <EmojiSuggestionMenu
                    active={Math.min(
                        emojiActive,
                        Math.max(0, emojiMenu.items.length - 1),
                    )}
                    suggestion={emojiMenu}
                    onPick={(emoji) => emojiMenu.command(emoji)}
                />
            )}
            {tableCaption && (
                <CaptionDialog
                    attrs={tableCaption}
                    onOpenChange={(open) => !open && setTableCaption(null)}
                    onSave={(caption) =>
                        editor
                            .chain()
                            .focus()
                            .updateAttributes('table', caption)
                            .run()
                    }
                />
            )}
            {pickAt?.kind === 'message' && (
                <MessagePickerDialog
                    open
                    onOpenChange={(open) => !open && setPickAt(null)}
                    onPick={(attrs) =>
                        editor
                            .chain()
                            .focus()
                            .insertContentAt(pickAt.at, {
                                attrs,
                                type: 'messageQuote',
                            })
                            .run()
                    }
                />
            )}
            {pickAt?.kind === 'event' && (
                <EventPickerDialog
                    open
                    onOpenChange={(open) => !open && setPickAt(null)}
                    onPick={(attrs) =>
                        editor
                            .chain()
                            .focus()
                            .insertContentAt(pickAt.at, {
                                attrs,
                                type: 'eventCard',
                            })
                            .run()
                    }
                />
            )}
            {pickAt?.kind === 'page' && (
                <PagePickerDialog
                    open
                    onOpenChange={(open) => !open && setPickAt(null)}
                    onPick={(attrs) =>
                        editor
                            .chain()
                            .focus()
                            .insertContentAt(pickAt.at, {
                                attrs,
                                type: 'pageLink',
                            })
                            .run()
                    }
                />
            )}
            {widgetAt !== null && (
                <WidgetDialog
                    open
                    onOpenChange={(open) => !open && setWidgetAt(null)}
                    onSave={(attrs) =>
                        editor
                            .chain()
                            .focus()
                            .insertContentAt(widgetAt, {
                                attrs,
                                type: 'widget',
                            })
                            .run()
                    }
                />
            )}
            <LinkDialog
                open={linkAt !== null}
                onInsert={({ href, text }) => {
                    if (linkAt === null) return;
                    editor
                        .chain()
                        .focus()
                        .insertContentAt(linkAt, [
                            {
                                marks: [{ attrs: { href }, type: 'link' }],
                                text,
                                type: 'text',
                            },
                            { text: ' ', type: 'text' },
                        ])
                        .run();
                }}
                onOpenChange={(open) => !open && setLinkAt(null)}
            />
            <input
                data-slot="rich-text-editor-file-input"
                hidden
                multiple
                ref={fileInput}
                type="file"
                onChange={(event) => {
                    const list = Array.from(event.target.files ?? []);
                    // Allow picking the same file again.
                    event.target.value = '';
                    if (list.length > 0) {
                        startUploadRef.current(
                            list,
                            editor.state.selection.from,
                        );
                    }
                }}
            />
            {uploadErrors.length > 0 && (
                <ul
                    className={cn(
                        'border-input',
                        'border-t',
                        'flex',
                        'flex-col',
                        'gap-1',
                        'px-3',
                        'py-2',
                    )}
                    data-slot="rich-text-editor-upload-errors"
                >
                    {uploadErrors.map((error) => (
                        <li
                            className={cn(
                                'flex',
                                'gap-2',
                                'items-center',
                                'text-destructive',
                                'text-xs',
                            )}
                            key={error.id}
                        >
                            <span className={cn('flex-1')}>
                                {error.message}
                            </span>
                            <Button
                                aria-label={__('Dismiss')}
                                className={cn('h-6', 'w-6')}
                                size="icon-sm"
                                type="button"
                                variant="ghost"
                                onClick={() =>
                                    setUploadErrors((errors) =>
                                        errors.filter((e) => e.id !== error.id),
                                    )
                                }
                            >
                                <XIcon className={cn('size-3')} />
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

// Types only: a value export would stop Fast Refresh for this file (the
// upload error class is in `@busypeople/ui/lib/rich-text-files`).
export type {
    IRichTextEditorFiles,
    IRichTextEditorUploadedFile,
} from '@busypeople/ui/lib/rich-text-files';

export {
    RichTextEditor,
    type IRichTextEditorProps,
    type JSONContent as RichTextEditorValue,
};
