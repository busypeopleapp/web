import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { normalizeHref } from '@busypeople/lib/documents/links';
import type { IEmoji } from '@busypeople/lib/emoji/catalog';
import { Button } from '@busypeople/ui/components/button';
import { Emoji } from '@busypeople/ui/components/emoji';
import { EmojiPicker } from '@busypeople/ui/components/emoji-picker';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@busypeople/ui/components/popover';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useReferences } from '@busypeople/ui/hooks/references/use';
import {
    HIGHLIGHT_COLORS,
    type HighlightColor,
} from '@busypeople/ui/lib/rich-text-blocks';
import { HEADING_LEVELS } from '@busypeople/ui/lib/rich-text-extensions';
import {
    TABLE_BORDERS,
    type TableBorders,
} from '@busypeople/ui/lib/rich-text-table';
import { cn } from '@busypeople/ui/lib/utils';

import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { useEditorState } from '@tiptap/react';
import { BubbleMenu, type BubbleMenuProps } from '@tiptap/react/menus';
import type { SuggestionProps } from '@tiptap/suggestion';
import {
    ArrowRight as OpenPageIcon,
    Bold as BoldIcon,
    ChevronDown as ChevronDownIcon,
    ExternalLink as ExternalLinkIcon,
    Code2 as CodeBlockIcon,
    Italic as ItalicIcon,
    Link as LinkIcon,
    MessageSquarePlus as MessageSquarePlusIcon,
    type LucideIcon,
    Strikethrough as StrikeIcon,
    Underline as UnderlineIcon,
    Code as InlineCodeIcon,
    Highlighter as HighlightIcon,
    Ban as NoHighlightIcon,
    BetweenHorizontalEnd as AddRowIcon,
    BetweenVerticalEnd as AddColumnIcon,
    Captions as CaptionIcon,
    PaintBucket as CellColorIcon,
    Rows2 as RemoveRowIcon,
    Columns2 as RemoveColumnIcon,
    Trash2 as TrashIcon,
    Undo2 as UndoIcon,
    Paperclip as PaperclipIcon,
    Redo2 as RedoIcon,
    Smile as EmojiIcon,
} from 'lucide-react';

/** A block the slash menu inserts or turns the line into. */
export interface ISlashItem {
    icon: LucideIcon;
    id: string;
    /** Other words it's found by, in English. */
    keywords: string[];
    label: string;
    /** The node it needs in the schema: absent from the profile, not offered. */
    requires?: string;
    run: (editor: Editor) => void;
}

interface ISlashMenuProps {
    /** The highlighted item. */
    active: number;
    onPick: (item: ISlashItem) => void;
    suggestion: SuggestionProps<ISlashItem>;
}

/**
 * Keeps a suggestion's menu next to its line: placed before paint, again
 * on every scroll or resize, its highlighted item scrolled into view.
 * `hidden` while its line is out of sight.
 */
function useSuggestionMenu(
    suggestion: Pick<SuggestionProps<unknown>, 'clientRect'>,
    active: number,
) {
    const list = useRef<HTMLDivElement>(null);
    // Read again on every scroll or resize (of any container): the menu
    // stays under its line instead of staying put on the screen.
    const [, setFrame] = useState(0);
    useEffect(() => {
        const follow = () => setFrame((f) => f + 1);
        window.addEventListener('scroll', follow, true);
        window.addEventListener('resize', follow);
        return () => {
            window.removeEventListener('scroll', follow, true);
            window.removeEventListener('resize', follow);
        };
    }, []);

    useEffect(() => {
        list.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [/* effect dep */ active]);

    // Placed before paint, wherever it fits whole: under its line, else
    // above; else on the roomier side, cut to fit. Kept inside the window.
    useLayoutEffect(() => {
        const el = list.current;
        const at = suggestion.clientRect?.();
        if (!el || !at) return;
        placeMenu(el, at);
    });
    const rect = suggestion.clientRect?.();
    const hidden = !rect || rect.bottom < 0 || rect.top > window.innerHeight;
    return { hidden, list };
}

/**
 * The block menu opened by `/`: its items under the line, filtered by what
 * follows the slash. The keyboard is handled by the editor (arrows, Enter,
 * Escape); the mouse picks too.
 */
export function SlashMenu({ active, onPick, suggestion }: ISlashMenuProps) {
    const { __ } = useI18N();
    const { hidden, list } = useSuggestionMenu(suggestion, active);
    // Its line scrolled out of sight: hidden until it comes back.
    if (hidden) return null;
    return (
        <div
            aria-label={__('Blocks')}
            className={cn(
                'bg-popover',
                'border',
                'fixed',
                'flex',
                'flex-col',
                'gap-0.5',
                'max-h-72',
                'overflow-y-auto',
                'p-1',
                'rounded-md',
                'shadow-md',
                'text-popover-foreground',
                'w-56',
                'z-50',
            )}
            data-slot="rich-text-editor-slash-menu"
            ref={list}
            role="listbox"
        >
            {suggestion.items.length === 0 ? (
                <p
                    className={cn(
                        'px-2',
                        'py-1.5',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {__('No matching block')}
                </p>
            ) : (
                suggestion.items.map((item, i) => {
                    const Icon = item.icon;
                    return (
                        <button
                            aria-selected={i === active}
                            className={cn(
                                'aria-selected:bg-accent',
                                'aria-selected:text-accent-foreground',
                                'flex',
                                'gap-2',
                                'items-center',
                                'px-2',
                                'py-1.5',
                                'rounded-sm',
                                'text-left',
                                'text-sm',
                            )}
                            data-slot="rich-text-editor-slash-item"
                            key={item.id}
                            role="option"
                            type="button"
                            onClick={() => onPick(item)}
                            onMouseDown={(e) => {
                                // Keep the editor's focus and selection.
                                e.preventDefault();
                            }}
                        >
                            <Icon className={cn('shrink-0', 'size-4')} />
                            {item.label}
                        </button>
                    );
                })
            )}
        </div>
    );
}

interface IEmojiSuggestionMenuProps {
    /** The highlighted emoji. */
    active: number;
    onPick: (emoji: IEmoji) => void;
    suggestion: SuggestionProps<IEmoji>;
}

/**
 * The emoji menu opened by `:` (from two letters on): the standard and
 * custom emoji matching what follows, with their shortcode. Nothing shows
 * while none match. Keys are handled by the editor, as for `/`.
 */
export function EmojiSuggestionMenu({
    active,
    onPick,
    suggestion,
}: IEmojiSuggestionMenuProps) {
    const { __ } = useI18N();
    const { hidden, list } = useSuggestionMenu(suggestion, active);
    if (hidden || suggestion.items.length === 0) return null;
    return (
        <div
            aria-label={__('Emoji')}
            className={cn(
                'bg-popover',
                'border',
                'fixed',
                'flex',
                'flex-col',
                'gap-0.5',
                'max-h-72',
                'overflow-y-auto',
                'p-1',
                'rounded-md',
                'shadow-md',
                'text-popover-foreground',
                'w-64',
                'z-50',
            )}
            data-slot="rich-text-editor-emoji-menu"
            ref={list}
            role="listbox"
        >
            {suggestion.items.map((emoji, i) => (
                <button
                    aria-selected={i === active}
                    className={cn(
                        'aria-selected:bg-accent',
                        'aria-selected:text-accent-foreground',
                        'flex',
                        'gap-2',
                        'items-center',
                        'px-2',
                        'py-1.5',
                        'rounded-sm',
                        'text-left',
                        'text-sm',
                    )}
                    data-slot="rich-text-editor-emoji-item"
                    key={emoji.id}
                    role="option"
                    type="button"
                    onClick={() => onPick(emoji)}
                    onMouseDown={(e) => {
                        // Keep the editor's focus and selection.
                        e.preventDefault();
                    }}
                >
                    <Emoji
                        className={cn('shrink-0', 'text-base')}
                        emoji={emoji}
                    />
                    <span className={cn('truncate')}>
                        {emoji.shortcodes[0]
                            ? `:${emoji.shortcodes[0]}:`
                            : emoji.label}
                    </span>
                </button>
            ))}
        </div>
    );
}

/** Room kept between the menu and the window's edges, in px. */
const MENU_MARGIN = 8;
/** Space between the menu and its line, in px. */
const MENU_GAP = 4;

/**
 * Puts a fixed menu next to its anchor: below if it fits, above if it fits
 * there, otherwise on the side with more room, its height cut to it; moved
 * left when it would overflow on the right.
 */
function placeMenu(el: HTMLElement, at: DOMRect) {
    el.style.maxHeight = '';
    const { height, width } = el.getBoundingClientRect();
    const below = window.innerHeight - at.bottom - MENU_GAP - MENU_MARGIN;
    const above = at.top - MENU_GAP - MENU_MARGIN;
    if (height <= below || (height > above && below >= above)) {
        el.style.top = `${at.bottom + MENU_GAP}px`;
        if (height > below) el.style.maxHeight = `${Math.max(0, below)}px`;
    } else {
        const shown = Math.min(height, above);
        el.style.top = `${at.top - MENU_GAP - shown}px`;
        if (height > above) el.style.maxHeight = `${Math.max(0, above)}px`;
    }
    el.style.left = `${Math.max(
        MENU_MARGIN,
        Math.min(at.left, window.innerWidth - width - MENU_MARGIN),
    )}px`;
}

interface IMenuButtonProps {
    active?: boolean;
    disabled?: boolean;
    icon: LucideIcon;
    label: string;
    onClick: () => void;
}

const MenuButton = ({
    active,
    disabled,
    icon: Icon,
    label,
    onClick,
}: IMenuButtonProps) => (
    <Button
        aria-label={label}
        aria-pressed={active}
        className={cn(
            'h-7',
            'w-7',

            active && 'bg-accent text-accent-foreground',
        )}
        disabled={disabled}
        size="icon-sm"
        title={label}
        type="button"
        variant="ghost"
        onClick={onClick}
    >
        <Icon className={cn('size-4')} />
    </Button>
);

const menuClass = cn(
    'bg-popover',
    'border',
    'flex',
    'gap-0.5',
    'items-center',
    'p-1',
    'rounded-md',
    'shadow-md',
    'text-popover-foreground',
);

/** What the selection can turn into, by the schema's nodes. */
function blockChoices(
    editor: Editor,
    { __, __p }: Pick<ReturnType<typeof useI18N>, '__' | '__p'>,
) {
    const nodes = editor.schema.nodes;
    return [
        {
            active: editor.isActive('paragraph'),
            id: 'paragraph',
            label: __p('editor-block', 'Text'),
            run: () => editor.chain().focus().setParagraph().run(),
        },
        ...(nodes.heading
            ? HEADING_LEVELS.map((level) => ({
                  active: editor.isActive('heading', { level }),
                  id: `h${level}`,
                  label: __('Heading %s', level),
                  run: () =>
                      editor.chain().focus().toggleHeading({ level }).run(),
              }))
            : []),
        ...(nodes.bulletList
            ? [
                  {
                      active: editor.isActive('bulletList'),
                      id: 'bulletList',
                      label: __('Bullet list'),
                      run: () =>
                          editor.chain().focus().toggleBulletList().run(),
                  },
              ]
            : []),
        ...(nodes.orderedList
            ? [
                  {
                      active: editor.isActive('orderedList'),
                      id: 'orderedList',
                      label: __('Numbered list'),
                      run: () =>
                          editor.chain().focus().toggleOrderedList().run(),
                  },
              ]
            : []),
    ];
}

/**
 * Over selected text, outside code: code blocks have their own toolbar. A
 * block selected whole (a widget, a diagram, a formula clicked) has no
 * text to format or comment: none (a block is commented from its handle).
 */
const showOverSelection: BubbleMenuProps['shouldShow'] = ({
    editor,
    from,
    state,
    to,
}) =>
    editor.isEditable &&
    from !== to &&
    !(state.selection instanceof NodeSelection) &&
    !editor.isActive('codeBlock');

/** A top-level block selected whole (a diagram, a widget clicked). */
const showOverBlock: BubbleMenuProps['shouldShow'] = ({ state }) =>
    state.selection instanceof NodeSelection &&
    state.selection.$from.depth === 0;

/**
 * Over a block selected whole (a diagram, a widget, a formula clicked):
 * "Comment", opening a thread on the block.
 */
export function BlockSelectionToolbar({
    editor,
    onComment,
}: {
    editor: Editor;
    /** Opens a thread on the block (its start). */
    onComment: (pos: number) => void;
}) {
    const { __ } = useI18N();
    const options = useMemo(() => ({ placement: 'top' as const }), []);
    return (
        <BubbleMenu
            className={cn(menuClass)}
            data-slot="rich-text-editor-block-toolbar"
            editor={editor}
            options={options}
            pluginKey="blockSelectionToolbar"
            shouldShow={showOverBlock}
        >
            <Button
                className={cn('gap-1.5', 'h-7', 'px-2', 'text-xs')}
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => onComment(editor.state.selection.from)}
            >
                <MessageSquarePlusIcon className={cn('size-3.5')} />
                {__('Comment the block')}
            </Button>
        </BubbleMenu>
    );
}

type ShowProps = Parameters<NonNullable<BubbleMenuProps['shouldShow']>>[0];

/**
 * The user is in the text, or in the menu itself. Until then the caret is
 * only where a page opens, at its start: no menu for what's there.
 */
const inUse = ({ element, view }: Pick<ShowProps, 'element' | 'view'>) =>
    view.hasFocus() || element.contains(element.ownerDocument.activeElement);

/** The caret in a link, nothing selected, in an editable editor. */
const showInLink = ({ editor, element, from, to, view }: ShowProps) =>
    editor.isEditable &&
    from === to &&
    editor.isActive('link') &&
    inUse({ element, view });

/**
 * Under a link the caret is in: its address and "Open", a click on the link
 * itself placing the caret to edit its text (Cmd or Ctrl + click opens it
 * too). A page of the app opens here, another site in a new tab.
 */
export function LinkToolbar({ editor }: { editor: Editor }) {
    const { __, __p } = useI18N();
    const { linkComponent: Link, pageOf } = useReferences();
    const href = useEditorState({
        editor,
        selector: (ctx) =>
            (ctx.editor.getAttributes('link').href as string | undefined) ??
            null,
    });
    const page = href ? pageOf(href) : null;
    // Stable: a new object would update the menu's plugin, a transaction
    // that draws this again.
    const options = useMemo(() => ({ placement: 'bottom' as const }), []);
    return (
        <BubbleMenu
            className={cn(menuClass)}
            data-slot="rich-text-editor-link-toolbar"
            editor={editor}
            options={options}
            pluginKey="linkToolbar"
            shouldShow={showInLink}
        >
            {href && (
                <>
                    <span
                        className={cn(
                            'max-w-64',
                            'px-2',
                            'text-muted-foreground',
                            'text-xs',
                            'truncate',
                        )}
                        title={href}
                    >
                        {href}
                    </span>
                    <Button
                        asChild
                        className={cn('gap-1.5', 'h-7', 'px-2', 'text-xs')}
                        size="sm"
                        variant="ghost"
                    >
                        {page !== null && Link ? (
                            <Link href={page}>
                                <OpenPageIcon className={cn('size-3.5')} />
                                {__p('link-action', 'Open')}
                            </Link>
                        ) : (
                            <a
                                href={href}
                                rel="noopener noreferrer nofollow"
                                target="_blank"
                                title={__('Open in a new tab')}
                            >
                                <ExternalLinkIcon className={cn('size-3.5')} />
                                {__p('link-action', 'Open')}
                            </a>
                        )}
                    </Button>
                </>
            )}
        </BubbleMenu>
    );
}

/**
 * The toolbar over selected text: turn the block into another, the marks
 * the schema allows, and a link. Everything stays inside the menu (no
 * popover), so the editor keeps the menu open while it's used.
 */
export function SelectionToolbar({
    commentOnly = false,
    editor,
    onComment,
}: {
    /** Commenting only: "Comment", none of the formatting. */
    commentOnly?: boolean;
    editor: Editor;
    /** Opens a comment thread on the selected text. */
    onComment?: () => void;
}) {
    // Drawn again on every change: what's active follows the selection.
    useEditorState({ editor, selector: (ctx) => ctx.transactionNumber });
    const i18n = useI18N();
    const { __, __p } = i18n;
    const [panel, setPanel] = useState<'blocks' | 'highlight' | 'link' | null>(
        null,
    );
    // Stable: a new object would update the menu's plugin, a transaction
    // that draws this again.
    const selectionOptions = useMemo(
        () => ({ onHide: () => setPanel(null), placement: 'top' as const }),
        [],
    );
    const [url, setUrl] = useState('');
    const marks = editor.schema.marks;
    const choices = blockChoices(editor, i18n);
    const current = choices.find((c) => c.active) ?? choices[0];
    const highlightLabels: Record<HighlightColor, string> = {
        blue: __p('highlight-color', 'Blue'),
        gray: __p('highlight-color', 'Gray'),
        green: __p('highlight-color', 'Green'),
        orange: __p('highlight-color', 'Orange'),
        pink: __p('highlight-color', 'Pink'),
        purple: __p('highlight-color', 'Purple'),
        red: __p('highlight-color', 'Red'),
        yellow: __p('highlight-color', 'Yellow'),
    };

    const openLink = () => {
        setUrl((editor.getAttributes('link').href as string | undefined) ?? '');
        setPanel('link');
    };
    const applyLink = () => {
        const chain = editor.chain().focus().extendMarkRange('link');
        if (!url.trim()) chain.unsetLink().run();
        else {
            // An address the server takes (`https://` added…), or none.
            const href = normalizeHref(url);
            if (!href) return;
            chain.setLink({ href }).run();
        }
        setPanel(null);
    };

    if (commentOnly) {
        return (
            <BubbleMenu
                className={cn(menuClass)}
                data-slot="rich-text-editor-selection-toolbar"
                editor={editor}
                options={selectionOptions}
                pluginKey="selectionToolbar"
                shouldShow={showOverSelection}
            >
                {marks.comment && onComment && (
                    <Button
                        className={cn('gap-1.5', 'h-7', 'px-2', 'text-xs')}
                        size="sm"
                        type="button"
                        variant="ghost"
                        onClick={onComment}
                    >
                        <MessageSquarePlusIcon className={cn('size-3.5')} />
                        {__p('comment-action', 'Comment')}
                    </Button>
                )}
            </BubbleMenu>
        );
    }

    return (
        <BubbleMenu
            className={cn(menuClass, 'flex-col', 'items-stretch')}
            data-slot="rich-text-editor-selection-toolbar"
            editor={editor}
            options={selectionOptions}
            pluginKey="selectionToolbar"
            shouldShow={showOverSelection}
        >
            <div className={cn('flex', 'gap-0.5', 'items-center')}>
                <Button
                    aria-expanded={panel === 'blocks'}
                    className={cn('gap-1', 'h-7', 'px-2', 'text-xs')}
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={() =>
                        setPanel((p) => (p === 'blocks' ? null : 'blocks'))
                    }
                >
                    {current.label}
                    <ChevronDownIcon className={cn('size-3')} />
                </Button>
                {marks.bold && (
                    <MenuButton
                        active={editor.isActive('bold')}
                        icon={BoldIcon}
                        label={__('Bold')}
                        onClick={() =>
                            editor.chain().focus().toggleBold().run()
                        }
                    />
                )}
                {marks.italic && (
                    <MenuButton
                        active={editor.isActive('italic')}
                        icon={ItalicIcon}
                        label={__('Italic')}
                        onClick={() =>
                            editor.chain().focus().toggleItalic().run()
                        }
                    />
                )}
                {marks.strike && (
                    <MenuButton
                        active={editor.isActive('strike')}
                        icon={StrikeIcon}
                        label={__('Strikethrough')}
                        onClick={() =>
                            editor.chain().focus().toggleStrike().run()
                        }
                    />
                )}
                {marks.underline && (
                    <MenuButton
                        active={editor.isActive('underline')}
                        icon={UnderlineIcon}
                        label={__('Underline')}
                        onClick={() =>
                            editor.chain().focus().toggleUnderline().run()
                        }
                    />
                )}
                {marks.code && (
                    <MenuButton
                        active={editor.isActive('code')}
                        icon={InlineCodeIcon}
                        label={__('Inline code')}
                        onClick={() =>
                            editor.chain().focus().toggleCode().run()
                        }
                    />
                )}
                {marks.highlight && (
                    <MenuButton
                        active={editor.isActive('highlight')}
                        icon={HighlightIcon}
                        label={__('Highlight')}
                        onClick={() =>
                            setPanel((p) =>
                                p === 'highlight' ? null : 'highlight',
                            )
                        }
                    />
                )}
                {marks.link && (
                    <MenuButton
                        active={editor.isActive('link')}
                        icon={LinkIcon}
                        label={__('Link')}
                        onClick={openLink}
                    />
                )}
                {marks.comment && onComment && (
                    <MenuButton
                        active={false}
                        icon={MessageSquarePlusIcon}
                        label={__p('comment-action', 'Comment')}
                        onClick={onComment}
                    />
                )}
            </div>
            {panel === 'highlight' && (
                <div
                    className={cn('border-t', 'flex', 'gap-1', 'pt-1')}
                    data-slot="rich-text-editor-highlight-colors"
                >
                    {HIGHLIGHT_COLORS.map((color) => (
                        <button
                            aria-label={highlightLabels[color]}
                            aria-pressed={editor.isActive('highlight', {
                                color,
                            })}
                            className={cn(
                                'aria-pressed:ring-2',
                                'border',
                                'ring-ring',
                                'rounded-full',
                                'size-5',
                            )}
                            data-color={color}
                            data-slot="rich-text-editor-highlight-swatch"
                            key={color}
                            title={highlightLabels[color]}
                            type="button"
                            onClick={() => {
                                editor
                                    .chain()
                                    .focus()
                                    .setHighlight({ color })
                                    .run();
                                setPanel(null);
                            }}
                        />
                    ))}
                    <MenuButton
                        icon={NoHighlightIcon}
                        label={__('No highlight')}
                        onClick={() => {
                            editor.chain().focus().unsetHighlight().run();
                            setPanel(null);
                        }}
                    />
                </div>
            )}
            {panel === 'blocks' && (
                <div
                    className={cn('border-t', 'flex', 'flex-col', 'pt-1')}
                    data-slot="rich-text-editor-turn-into"
                >
                    {choices.map((c) => (
                        <Button
                            aria-pressed={c.active}
                            className={cn(
                                'h-7',
                                'justify-start',
                                'px-2',
                                'text-xs',

                                c.active && 'bg-accent text-accent-foreground',
                            )}
                            key={c.id}
                            size="sm"
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                c.run();
                                setPanel(null);
                            }}
                        >
                            {c.label}
                        </Button>
                    ))}
                </div>
            )}
            {panel === 'link' && (
                <div className={cn('border-t', 'flex', 'gap-1', 'pt-1')}>
                    <input
                        aria-label={__('Link address')}
                        autoFocus
                        className={cn(
                            'bg-transparent',
                            'border',
                            'border-input',
                            'h-7',
                            'min-w-0',
                            'outline-none',
                            'px-2',
                            'rounded-sm',
                            'text-xs',
                            'w-56',
                        )}
                        placeholder="https://example.com"
                        type="url"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                applyLink();
                            } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setPanel(null);
                                editor.commands.focus();
                            }
                        }}
                    />
                    <Button
                        className={cn('h-7', 'text-xs')}
                        size="sm"
                        type="button"
                        onClick={applyLink}
                    >
                        {__('Apply')}
                    </Button>
                </div>
            )}
        </BubbleMenu>
    );
}

interface IFixedToolbarProps {
    editor: Editor;
    /** Opens the file picker; none when the editor takes no files. */
    onAttach?: () => void;
    /**
     * Inserts an emoji picked (the workspace's custom ones too); none: no
     * emoji button.
     */
    onEmoji?: (emoji: IEmoji) => void;
}

/**
 * The toolbar above the document, for those who prefer buttons to the `/`
 * menu: undo and redo, the block, the marks, a link, a code block, emoji
 * and files. Only what the schema allows.
 */
export function FixedToolbar({
    editor,
    onAttach,
    onEmoji,
}: IFixedToolbarProps) {
    const i18n = useI18N();
    const { __ } = i18n;
    // Drawn again on every change: what's active follows the cursor.
    useEditorState({ editor, selector: (ctx) => ctx.transactionNumber });
    const [blocksOpen, setBlocksOpen] = useState(false);
    const [linkOpen, setLinkOpen] = useState(false);
    const [url, setUrl] = useState('');
    const marks = editor.schema.marks;
    const choices = blockChoices(editor, i18n);
    const current = choices.find((c) => c.active) ?? choices[0];

    const applyLink = () => {
        const chain = editor.chain().focus().extendMarkRange('link');
        if (!url.trim()) chain.unsetLink().run();
        else {
            // An address the server takes (`https://` added…), or none.
            const href = normalizeHref(url);
            if (!href) return;
            chain.setLink({ href }).run();
        }
        setLinkOpen(false);
    };

    return (
        <div
            aria-label={__('Formatting')}
            className={cn(
                'bg-muted/40',
                'border-b',
                'border-input',
                'flex',
                'flex-wrap',
                'gap-0.5',
                'items-center',
                'p-1',
                'pr-9',
                'rounded-t-md',
            )}
            data-slot="rich-text-editor-toolbar"
            role="toolbar"
        >
            <MenuButton
                disabled={!editor.can().undo()}
                icon={UndoIcon}
                label={__('Undo')}
                onClick={() => editor.chain().focus().undo().run()}
            />
            <MenuButton
                disabled={!editor.can().redo()}
                icon={RedoIcon}
                label={__('Redo')}
                onClick={() => editor.chain().focus().redo().run()}
            />
            <Popover open={blocksOpen} onOpenChange={setBlocksOpen}>
                <PopoverTrigger asChild>
                    <Button
                        className={cn('gap-1', 'h-7', 'px-2', 'text-xs')}
                        size="sm"
                        type="button"
                        variant="ghost"
                    >
                        {current.label}
                        <ChevronDownIcon className={cn('size-3')} />
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    align="start"
                    className={cn('flex', 'flex-col', 'gap-0.5', 'p-1', 'w-44')}
                >
                    {choices.map((c) => (
                        <Button
                            aria-pressed={c.active}
                            className={cn(
                                'h-7',
                                'justify-start',
                                'px-2',
                                'text-xs',

                                c.active && 'bg-accent text-accent-foreground',
                            )}
                            key={c.id}
                            size="sm"
                            type="button"
                            variant="ghost"
                            onClick={() => {
                                c.run();
                                setBlocksOpen(false);
                            }}
                        >
                            {c.label}
                        </Button>
                    ))}
                </PopoverContent>
            </Popover>
            {marks.bold && (
                <MenuButton
                    active={editor.isActive('bold')}
                    icon={BoldIcon}
                    label={__('Bold')}
                    onClick={() => editor.chain().focus().toggleBold().run()}
                />
            )}
            {marks.italic && (
                <MenuButton
                    active={editor.isActive('italic')}
                    icon={ItalicIcon}
                    label={__('Italic')}
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                />
            )}
            {marks.strike && (
                <MenuButton
                    active={editor.isActive('strike')}
                    icon={StrikeIcon}
                    label={__('Strikethrough')}
                    onClick={() => editor.chain().focus().toggleStrike().run()}
                />
            )}
            {marks.link && (
                <Popover
                    open={linkOpen}
                    onOpenChange={(open) => {
                        if (open) {
                            setUrl(
                                (editor.getAttributes('link').href as
                                    string | undefined) ?? '',
                            );
                        }
                        setLinkOpen(open);
                    }}
                >
                    <PopoverTrigger asChild>
                        <Button
                            aria-label={__('Link')}
                            aria-pressed={editor.isActive('link')}
                            className={cn(
                                'h-7',
                                'w-7',

                                editor.isActive('link') &&
                                    'bg-accent text-accent-foreground',
                            )}
                            size="icon-sm"
                            title={__('Link')}
                            type="button"
                            variant="ghost"
                        >
                            <LinkIcon className={cn('size-4')} />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="start"
                        className={cn('flex', 'gap-1', 'p-2', 'w-80')}
                    >
                        <input
                            aria-label={__('Link address')}
                            autoFocus
                            className={cn(
                                'bg-transparent',
                                'border',
                                'border-input',
                                'flex-1',
                                'h-8',
                                'min-w-0',
                                'outline-none',
                                'px-2',
                                'rounded-sm',
                                'text-sm',
                            )}
                            placeholder="https://example.com"
                            type="url"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    applyLink();
                                }
                            }}
                        />
                        <Button size="sm" type="button" onClick={applyLink}>
                            {__('Apply')}
                        </Button>
                    </PopoverContent>
                </Popover>
            )}
            {editor.schema.nodes.codeBlock && (
                <MenuButton
                    active={editor.isActive('codeBlock')}
                    icon={CodeBlockIcon}
                    label={__('Code block')}
                    onClick={() =>
                        editor
                            .chain()
                            .focus()
                            .toggleCodeBlock({ language: 'plaintext' })
                            .run()
                    }
                />
            )}
            {onEmoji && (
                <EmojiPicker custom onPick={onEmoji}>
                    <Button
                        aria-label={__('Insert an emoji')}
                        className={cn('h-7', 'w-7')}
                        size="icon-sm"
                        title={__('Insert an emoji')}
                        type="button"
                        variant="ghost"
                    >
                        <EmojiIcon className={cn('size-4')} />
                    </Button>
                </EmojiPicker>
            )}
            {onAttach && (
                <MenuButton
                    icon={PaperclipIcon}
                    label={__('Attach files')}
                    onClick={onAttach}
                />
            )}
        </div>
    );
}

/** Where the table toolbar points: the table the cursor is in. */
const CURRENT_TABLE_OPTIONS = { placement: 'top-start' as const };

/** While the cursor is in a table. */
const showInTable = ({ editor, element, view }: ShowProps) =>
    editor.isEditable && editor.isActive('table') && inUse({ element, view });

/**
 * The toolbar of the table the cursor is in, above the table (never over
 * its cells): which lines it draws, the current cell's colour, rows and
 * columns added or removed, and the table deleted.
 */
export function TableToolbar({
    editor,
    onCaption,
}: {
    editor: Editor;
    /** Opens the table's title and description (kept out of the menu). */
    onCaption?: () => void;
}) {
    const { __, __p } = useI18N();
    // Drawn again on every change: the current table and cell follow.
    useEditorState({ editor, selector: (ctx) => ctx.transactionNumber });
    const [panel, setPanel] = useState<'cell' | null>(null);
    const borders =
        (editor.getAttributes('table').borders as null | TableBorders) ?? 'all';
    const colorLabels: Record<HighlightColor, string> = {
        blue: __p('highlight-color', 'Blue'),
        gray: __p('highlight-color', 'Gray'),
        green: __p('highlight-color', 'Green'),
        orange: __p('highlight-color', 'Orange'),
        pink: __p('highlight-color', 'Pink'),
        purple: __p('highlight-color', 'Purple'),
        red: __p('highlight-color', 'Red'),
        yellow: __p('highlight-color', 'Yellow'),
    };
    const borderLabels: Record<TableBorders, string> = {
        all: __p('table-borders', 'All lines'),
        none: __p('table-borders', 'No lines'),
        outer: __p('table-borders', 'Outline only'),
        rows: __p('table-borders', 'Between rows'),
    };
    const reference = useMemo(
        () => () => {
            const { node } = editor.view.domAtPos(editor.state.selection.from);
            const el = (
                node instanceof Element ? node : node.parentElement
            )?.closest('table');
            return el
                ? { getBoundingClientRect: () => el.getBoundingClientRect() }
                : null;
        },
        [editor],
    );
    const selectClass = cn(
        'bg-transparent',
        'border',
        'h-7',
        'outline-none',
        'px-1',
        'rounded-sm',
        'text-xs',
    );

    const swatches = (
        current: null | string | undefined,
        apply: (color: HighlightColor | null) => void,
        noneLabel: string,
    ) => (
        <div
            className={cn('border-t', 'flex', 'gap-1', 'items-center', 'pt-1')}
        >
            {HIGHLIGHT_COLORS.map((color) => (
                <button
                    aria-label={colorLabels[color]}
                    aria-pressed={current === color}
                    className={cn(
                        'aria-pressed:ring-2',
                        'border',
                        'ring-ring',
                        'rounded-full',
                        'size-5',
                    )}
                    data-color={color}
                    data-slot="rich-text-editor-highlight-swatch"
                    key={color}
                    title={colorLabels[color]}
                    type="button"
                    onClick={() => {
                        apply(color);
                        setPanel(null);
                    }}
                />
            ))}
            <MenuButton
                icon={NoHighlightIcon}
                label={noneLabel}
                onClick={() => {
                    apply(null);
                    setPanel(null);
                }}
            />
        </div>
    );

    return (
        <BubbleMenu
            className={cn(menuClass, 'flex-col', 'items-stretch')}
            data-slot="rich-text-editor-table-toolbar"
            editor={editor}
            getReferencedVirtualElement={reference}
            options={CURRENT_TABLE_OPTIONS}
            pluginKey="tableToolbar"
            shouldShow={showInTable}
        >
            <div className={cn('flex', 'flex-wrap', 'gap-0.5', 'items-center')}>
                <select
                    aria-label={__('Table lines')}
                    className={selectClass}
                    value={borders}
                    onChange={(e) =>
                        editor
                            .chain()
                            .focus()
                            .updateAttributes('table', {
                                // All lines: the default, kept as none set.
                                borders:
                                    e.target.value === 'all'
                                        ? null
                                        : e.target.value,
                            })
                            .run()
                    }
                >
                    {TABLE_BORDERS.map((value) => (
                        <option key={value} value={value}>
                            {borderLabels[value]}
                        </option>
                    ))}
                </select>
                {onCaption && (
                    <MenuButton
                        icon={CaptionIcon}
                        label={__('Title and description')}
                        onClick={onCaption}
                    />
                )}
                <MenuButton
                    active={panel === 'cell'}
                    icon={CellColorIcon}
                    label={__('Cell colour')}
                    onClick={() =>
                        setPanel((p) => (p === 'cell' ? null : 'cell'))
                    }
                />
                <span
                    aria-hidden
                    className={cn('bg-border', 'h-5', 'mx-0.5', 'w-px')}
                />
                <MenuButton
                    icon={AddRowIcon}
                    label={__('Add a row below')}
                    onClick={() => editor.chain().focus().addRowAfter().run()}
                />
                <MenuButton
                    icon={AddColumnIcon}
                    label={__('Add a column to the right')}
                    onClick={() =>
                        editor.chain().focus().addColumnAfter().run()
                    }
                />
                <MenuButton
                    icon={RemoveRowIcon}
                    label={__('Remove the row')}
                    onClick={() => editor.chain().focus().deleteRow().run()}
                />
                <MenuButton
                    icon={RemoveColumnIcon}
                    label={__('Remove the column')}
                    onClick={() => editor.chain().focus().deleteColumn().run()}
                />
                <MenuButton
                    icon={TrashIcon}
                    label={__('Delete the table')}
                    onClick={() => editor.chain().focus().deleteTable().run()}
                />
            </div>
            {panel === 'cell' &&
                swatches(
                    editor.getAttributes('tableCell').background ??
                        editor.getAttributes('tableHeader').background,
                    (color) =>
                        editor
                            .chain()
                            .focus()
                            .setCellAttribute('background', color)
                            .run(),
                    __('No colour'),
                )}
        </BubbleMenu>
    );
}
