import { CAPTIONED_NODES } from '@busypeople/lib/documents/captions';
import {
    type EditorProfile,
    profileAllowsMark,
    profileAllowsNode,
} from '@busypeople/lib/documents/profiles';
import { random as randomId } from '@busypeople/lib/strings/id';
import { CodeBlockView } from '@busypeople/ui/components/rich-text-editor-block-views';
import {
    Callout,
    Column,
    Columns,
    LinkedTaskItem,
    PaletteHighlight,
} from '@busypeople/ui/lib/rich-text-blocks';
import { BlockCaptions } from '@busypeople/ui/lib/rich-text-captions';
import { isRemoteTransaction } from '@busypeople/ui/lib/rich-text-collab';
import {
    CommentMark,
    CommentOnly,
    type IRichTextComments,
} from '@busypeople/ui/lib/rich-text-comments';
import { DateMention } from '@busypeople/ui/lib/rich-text-dates';
import {
    Diagram,
    EventCard,
    MathBlock,
    MathInline,
    MessageQuote,
    PageLink,
    TableOfContents,
} from '@busypeople/ui/lib/rich-text-embeds';
import {
    CustomEmoji,
    EmojiMenu,
    type EmojiMenuSuggestion,
} from '@busypeople/ui/lib/rich-text-emoji';
import {
    AttachmentNode,
    FileUpload,
    ImageNode,
} from '@busypeople/ui/lib/rich-text-file-nodes';
import type { IRichTextEditorFiles } from '@busypeople/ui/lib/rich-text-files';
import { lowlight } from '@busypeople/ui/lib/rich-text-languages';
import { Mention } from '@busypeople/ui/lib/rich-text-mentions';
import {
    ColoredTableCell,
    ColoredTableHeader,
    CurrentTableCell,
    StyledTable,
} from '@busypeople/ui/lib/rich-text-table';
import type { ITodoTaskDefaults } from '@busypeople/ui/lib/rich-text-task';
import { Widget } from '@busypeople/ui/lib/rich-text-widget';

import { type AnyExtension, Extension } from '@tiptap/core';
import { Blockquote } from '@tiptap/extension-blockquote';
import { Bold } from '@tiptap/extension-bold';
import { Code } from '@tiptap/extension-code';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import {
    Details,
    DetailsContent,
    DetailsSummary,
} from '@tiptap/extension-details';
import { Document } from '@tiptap/extension-document';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Heading } from '@tiptap/extension-heading';
import { HorizontalRule } from '@tiptap/extension-horizontal-rule';
import { Italic } from '@tiptap/extension-italic';
import { Link, type LinkOptions } from '@tiptap/extension-link';
import {
    BulletList,
    ListItem,
    OrderedList,
    TaskList,
} from '@tiptap/extension-list';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Strike } from '@tiptap/extension-strike';
import { TableRow } from '@tiptap/extension-table';
import { Text } from '@tiptap/extension-text';
import { Underline } from '@tiptap/extension-underline';
import {
    Dropcursor,
    Gapcursor,
    Placeholder,
    UndoRedo,
} from '@tiptap/extensions';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { Suggestion, type SuggestionOptions } from '@tiptap/suggestion';

/**
 * Links. A plain click places the caret in the text so it can be edited, and
 * a click with Cmd (macOS) or Ctrl opens the link in a new tab, as in most
 * editors. In a read-only editor a plain click on a link to a page of the app
 * goes there (`openPage`, true when it did), and the browser follows the
 * others, in a new tab.
 */
const EditorLink = Link.extend<
    LinkOptions & { openPage: (href: string) => boolean }
>({
    addOptions() {
        return { ...this.parent!(), openPage: () => false };
    },
    addProseMirrorPlugins() {
        const { openPage } = this.options;
        return [
            ...(this.parent?.() ?? []),
            new Plugin({
                key: new PluginKey('openLinkOnModClick'),
                props: {
                    // The DOM's own click, not `handleClick`: ProseMirror
                    // takes a second click on the same spot for a double
                    // click, and would drop a Cmd + click right after a
                    // click into the link.
                    handleDOMEvents: {
                        click: (view, event) => {
                            if (event.button !== 0) return false;
                            const mod = event.metaKey || event.ctrlKey;
                            // Any key held: as the browser does.
                            if (
                                view.editable
                                    ? !mod
                                    : mod || event.shiftKey || event.altKey
                            ) {
                                return false;
                            }
                            const target = event.target as HTMLElement | null;
                            const anchor = target?.closest('a');
                            if (!anchor || !view.dom.contains(anchor)) {
                                return false;
                            }
                            const href = anchor.getAttribute('href');
                            if (!href) return false;
                            if (!view.editable) {
                                if (!openPage(href)) return false;
                                event.preventDefault();
                                return true;
                            }
                            event.preventDefault();
                            window.open(href, '_blank', 'noopener,noreferrer');
                            return true;
                        },
                    },
                },
            }),
        ];
    },
});

/** Heading levels the schema allows. */
export const HEADING_LEVELS = [1, 2, 3] as const;

/**
 * Namespaced block id attribute, apart from the editor's own attributes and
 * from extensions. The server keeps it across versions: comments and
 * history hang off it.
 */
export const BLOCK_ID_ATTR = 'busypeople.id';

const BLOCK_ID_PLUGIN_KEY = new PluginKey('blockId');

/**
 * Gives every block of the given types a unique `busypeople.id`, at any
 * depth: a block without one, or repeating one seen earlier in the document
 * (a pasted or split block), gets a new one. The first occurrence keeps its
 * id, as the server does.
 */
const BlockId = Extension.create<{ types: string[] }>({
    addGlobalAttributes() {
        return [
            {
                attributes: {
                    [BLOCK_ID_ATTR]: {
                        default: null,
                        keepOnSplit: false,
                        parseHTML: (el) =>
                            el.getAttribute(`data-${BLOCK_ID_ATTR}`),
                        renderHTML: (attrs) => {
                            const id = attrs[BLOCK_ID_ATTR];
                            return id ? { [`data-${BLOCK_ID_ATTR}`]: id } : {};
                        },
                    },
                },
                types: this.options.types,
            },
        ];
    },
    addOptions() {
        return { types: [] };
    },
    addProseMirrorPlugins() {
        const types = new Set(this.options.types);
        return [
            new Plugin({
                appendTransaction: (transactions, _oldState, newState) => {
                    // The user's changes only: a co-editor's come with
                    // their ids (mending them too, every client would).
                    if (
                        !transactions.some(
                            (tr) => tr.docChanged && !isRemoteTransaction(tr),
                        )
                    ) {
                        return null;
                    }
                    const tr = newState.tr;
                    let modified = false;
                    const seen = new Set<string>();
                    newState.doc.descendants((node, pos) => {
                        if (!types.has(node.type.name)) return true;
                        const id = node.attrs[BLOCK_ID_ATTR] as null | string;
                        if (!id || seen.has(id)) {
                            const next = randomId().str;
                            seen.add(next);
                            tr.setNodeAttribute(pos, BLOCK_ID_ATTR, next);
                            modified = true;
                        } else {
                            seen.add(id);
                        }
                        return true;
                    });
                    return modified ? tr : null;
                },
                key: BLOCK_ID_PLUGIN_KEY,
            }),
        ];
    },
    name: 'blockId',
});

const TRAILING_KEY = new PluginKey('trailingParagraph');

/**
 * An empty paragraph kept at the end, to write after a last table or code
 * block: added after the user's own changes only. Added on loading or on
 * a co-editor's change, every client would add one (and a reader send it).
 */
const TrailingParagraph = Extension.create({
    addProseMirrorPlugins() {
        const editor = this.editor;
        return [
            new Plugin({
                appendTransaction: (transactions, _oldState, state) => {
                    if (
                        !editor.isEditable ||
                        !transactions.some(
                            (tr) => tr.docChanged && !isRemoteTransaction(tr),
                        )
                    ) {
                        return null;
                    }
                    const paragraph = state.schema.nodes.paragraph;
                    if (!paragraph) return null;
                    if (state.doc.lastChild?.type === paragraph) return null;
                    return state.tr.insert(
                        state.doc.content.size,
                        paragraph.create(),
                    );
                },
                key: TRAILING_KEY,
            }),
        ];
    },
    name: 'trailingParagraph',
});

/** What the slash menu needs from its host: the items and how to draw them. */
export type SlashMenuSuggestion<I> = Pick<
    SuggestionOptions<I>,
    'command' | 'items' | 'render'
>;

const SLASH_MENU_KEY = new PluginKey('slashMenu');

/**
 * `/` at the start of a line or after a space opens the block menu; its
 * items and drawing come from the editor component. Not inside code.
 */
const SlashMenu = Extension.create<{
    suggestion: null | SlashMenuSuggestion<unknown>;
}>({
    addOptions() {
        return { suggestion: null };
    },
    addProseMirrorPlugins() {
        const suggestion = this.options.suggestion;
        if (!suggestion) return [];
        return [
            Suggestion({
                ...suggestion,
                allow: ({ range, state }) =>
                    !state.doc.resolve(range.from).parent.type.spec.code,
                char: '/',
                editor: this.editor,
                pluginKey: SLASH_MENU_KEY,
            }),
        ];
    },
    name: 'slashMenu',
});

interface IEditorExtensionsOptions {
    /** The `:` menu of emoji; none for a read-only editor. */
    emoji?: EmojiMenuSuggestion;
    /** Commenting only: the text can't be changed, only commented. */
    getCommentOnly?: () => boolean;
    /** What the page does with comment threads; null: no threads. */
    getComments?: () => IRichTextComments | null;
    /** Where files dropped, pasted or picked are stored; null: no files. */
    getFiles: () => IRichTextEditorFiles | null;
    /**
     * What to show while the whole document is empty, and on the empty
     * line being edited: read on every change, so it can change without
     * rebuilding the editor.
     */
    getPlaceholders: () => { empty: string; line: string };
    /** Where a task made from a to-do goes; null: picked. */
    getTaskDefaults?: () => false | ITodoTaskDefaults | null;
    /**
     * Whether the workspace has a custom emoji of this shortcode now: a
     * `:shortcode:` typed in full becomes it.
     */
    isLiveEmoji?: (shortcode: string) => boolean;
    /** A task was made from a to-do (its id). */
    onTaskCreated?: (taskId: string) => void;
    /** Goes to the page of the app a link leads to; false: it's elsewhere. */
    openPage?: (href: string) => boolean;
    profile: EditorProfile;
    /** The block menu opened with `/`; none for a read-only editor. */
    slash?: SlashMenuSuggestion<unknown>;
}

/**
 * The editor's extensions for a document profile: only the nodes and marks
 * the profile allows make the schema, so nothing else can be typed, pasted
 * or dropped in. Nodes not built yet are simply absent.
 */
export function editorExtensions({
    emoji,
    getCommentOnly = () => false,
    getComments = () => null,
    getFiles,
    getPlaceholders,
    getTaskDefaults = () => null,
    isLiveEmoji = () => false,
    onTaskCreated = () => undefined,
    openPage = () => false,
    profile,
    slash,
}: IEditorExtensionsOptions): AnyExtension[] {
    const nodes: [string, AnyExtension][] = [
        ['paragraph', Paragraph],
        ['text', Text],
        ['hardBreak', HardBreak],
        ['heading', Heading.configure({ levels: [...HEADING_LEVELS] })],
        ['bulletList', BulletList],
        ['orderedList', OrderedList],
        ['listItem', ListItem],
        [
            'codeBlock',
            // Its language in a header of the block, not over the code.
            CodeBlockLowlight.extend({
                addNodeView() {
                    return ReactNodeViewRenderer(CodeBlockView);
                },
            }).configure({
                defaultLanguage: 'plaintext',
                lowlight,
            }),
        ],
        ['image', ImageNode.configure({ getFiles })],
        ['attachment', AttachmentNode.configure({ getFiles })],
        ['blockquote', Blockquote],
        ['horizontalRule', HorizontalRule],
        ['callout', Callout],
        ['details', Details.configure({ persist: true })],
        ['detailsSummary', DetailsSummary],
        ['detailsContent', DetailsContent],
        ['columns', Columns],
        ['column', Column],
        ['taskList', TaskList],
        [
            'taskItem',
            LinkedTaskItem.configure({ getTaskDefaults, onTaskCreated }),
        ],
        ['table', StyledTable],
        ['tableRow', TableRow],
        ['tableHeader', ColoredTableHeader],
        ['tableCell', ColoredTableCell],
        ['widget', Widget],
        ['diagram', Diagram],
        ['mathBlock', MathBlock],
        ['mathInline', MathInline],
        ['dateMention', DateMention],
        ['mention', Mention],
        ['customEmoji', CustomEmoji.configure({ isLive: isLiveEmoji })],
        ['tableOfContents', TableOfContents],
        ['messageQuote', MessageQuote],
        ['eventCard', EventCard],
        ['pageLink', PageLink],
    ];
    const marks: [string, AnyExtension][] = [
        ['bold', Bold],
        ['italic', Italic],
        ['strike', Strike],
        ['link', EditorLink.configure({ openOnClick: false, openPage })],
        ['underline', Underline],
        ['code', Code],
        ['highlight', PaletteHighlight],
        ['comment', CommentMark.configure({ getComments })],
    ];

    const allowedNodes = nodes.filter(([name]) =>
        profileAllowsNode(profile, name),
    );
    const allowedMarks = marks.filter(([name]) =>
        profileAllowsMark(profile, name),
    );
    const names = new Set(allowedNodes.map(([name]) => name));
    const hasFiles = names.has('image') || names.has('attachment');
    // Every node but text, line breaks, inline math, dates, mentions and
    // custom emoji is a block, and gets an id.
    const blockTypes = allowedNodes
        .map(([name]) => name)
        .filter(
            (name) =>
                ![
                    'customEmoji',
                    'dateMention',
                    'hardBreak',
                    'mathInline',
                    'mention',
                    'text',
                ].includes(name),
        );

    return [
        Document,
        ...allowedNodes.map(([, extension]) => extension),
        ...allowedMarks.map(([, extension]) => extension),
        ...(hasFiles ? [FileUpload] : []),
        ...(names.has('table') ? [CurrentTableCell] : []),
        Dropcursor,
        Gapcursor,
        TrailingParagraph,
        UndoRedo,
        CommentOnly.configure({ getOnly: getCommentOnly }),
        Placeholder.configure({
            // The document's own placeholder while it's empty, then a hint
            // on the empty line being edited.
            placeholder: ({ editor, node }) => {
                const { empty, line } = getPlaceholders();
                if (editor.isEmpty) return empty;
                return node.type.name === 'paragraph' ? line : '';
            },
        }),
        BlockId.configure({ types: blockTypes }),
        // A title and a description on the blocks that take them.
        BlockCaptions.configure({
            types: CAPTIONED_NODES.filter((name) => names.has(name)),
        }),
        SlashMenu.configure({ suggestion: slash ?? null }),
        ...(names.has('customEmoji')
            ? [EmojiMenu.configure({ suggestion: emoji ?? null })]
            : []),
    ];
}
