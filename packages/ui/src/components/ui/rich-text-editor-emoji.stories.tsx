import { useState } from 'react';

import type { EditorProfile } from '@busypeople/lib/documents/profiles';
import type { ICustomEmoji } from '@busypeople/lib/emoji/custom';
import type { IRealtimeFrame } from '@busypeople/lib/realtime/client';
import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import type { FilesApi, WorkspacesApi } from '@busypeople/server/client/api';
import {
    RichTextEditor,
    type IRichTextEditorProps,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import CustomEmojiProvider from '@busypeople/ui/hooks/emoji/provider';
import RealtimeContext from '@busypeople/ui/hooks/realtime/context';
import realtimeDefault from '@busypeople/ui/hooks/realtime/default';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Editor, JSONContent } from '@tiptap/core';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

/** Drawn at once. */
const PARROT: ICustomEmoji = {
    created_at: '2026-12-01T10:00:00Z',
    created_by: 'u1',
    file: 'f-parrot',
    id: 'e1',
    shortcode: 'party_parrot',
};

/** Its image never comes. */
const SLOW: ICustomEmoji = {
    created_at: '2026-12-01T10:00:00Z',
    created_by: 'u1',
    file: 'f-slow',
    id: 'e2',
    shortcode: 'slow_cat',
};

const SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="green"/></svg>';

/** The realtime hooks a story drives: frames sent. */
function makeRealtime() {
    const listeners = new Set<(frame: IRealtimeFrame) => void>();
    return {
        send: (frame: IRealtimeFrame) => listeners.forEach((l) => l(frame)),
        value: {
            ...realtimeDefault,
            subscribe: (l: (frame: IRealtimeFrame) => void) => {
                listeners.add(l);
                return () => listeners.delete(l);
            },
        },
    };
}

let realtime = makeRealtime();
let store = new Storage(new MemoryStorage());

const meta: Meta<typeof RichTextEditor> = {
    args: { files: false, onChange: fn(), profile: 'page', value: null },
    beforeEach: () => {
        realtime = makeRealtime();
        store = new Storage(new MemoryStorage());
    },
    component: RichTextEditor,
    decorators: [
        (Story) => (
            <APIContext.Provider
                value={{
                    ...apiDefault,
                    files: {
                        filesIdContentGet: (_w: string, file: string) =>
                            file === SLOW.file
                                ? new Promise(() => undefined)
                                : Promise.resolve({
                                      data: new Blob([SVG], {
                                          type: 'image/svg+xml',
                                      }),
                                  }),
                    } as unknown as FilesApi,
                    ready: true,
                    workspaces: {
                        workspacesEmojiGet: () =>
                            Promise.resolve({ data: { list: [PARROT, SLOW] } }),
                    } as unknown as WorkspacesApi,
                }}
            >
                <WorkspaceContext.Provider
                    value={{
                        ready: true,
                        workspace: { id: 'w1' } as Workspace,
                    }}
                >
                    <RealtimeContext.Provider value={realtime.value}>
                        <StorageContext.Provider value={store}>
                            <CustomEmojiProvider>
                                <div className={cn('w-160')}>
                                    <Story />
                                </div>
                            </CustomEmojiProvider>
                        </StorageContext.Provider>
                    </RealtimeContext.Provider>
                </WorkspaceContext.Provider>
            </APIContext.Provider>
        ),
    ],
    title: 'UI/RichTextEditor/CustomEmoji',
};

export default meta;
type Story = StoryObj<typeof RichTextEditor>;

const Harness = ({
    initialValue,
    onChange,
    ...rest
}: Omit<IRichTextEditorProps, 'value' | 'onChange'> & {
    initialValue?: RichTextEditorValue | null;
    onChange?: IRichTextEditorProps['onChange'];
}) => {
    const [value, setValue] = useState<RichTextEditorValue | null>(
        initialValue ?? null,
    );
    return (
        <RichTextEditor
            {...rest}
            value={value}
            onChange={(doc) => {
                setValue(doc);
                onChange?.(doc);
            }}
        />
    );
};

const emojiNode = (shortcode: string): JSONContent => ({
    attrs: { shortcode },
    type: 'customEmoji',
});

/** A live emoji, one still loading, and a deleted one. */
const THREE: RichTextEditorValue = {
    content: [
        {
            content: [
                { text: 'Hi ', type: 'text' },
                emojiNode('party_parrot'),
                { text: ' ', type: 'text' },
                emojiNode('slow_cat'),
                { text: ' ', type: 'text' },
                emojiNode('gone_emoji'),
            ],
            type: 'paragraph',
        },
    ],
    type: 'doc',
};

/** The shortcodes of the custom emoji nodes of a document, in order. */
function emojiIn(doc: JSONContent | undefined): string[] {
    if (!doc) return [];
    if (doc.type === 'customEmoji') return [String(doc.attrs?.shortcode)];
    return (doc.content ?? []).flatMap(emojiIn);
}

/** The document last sent by `onChange`. */
const lastDoc = (onChange: unknown) =>
    (onChange as ReturnType<typeof fn>).mock.lastCall?.[0] as
        JSONContent | undefined;

/** The nodes of an editor's emoji: their shortcode and what they show. */
const drawn = (root: HTMLElement) =>
    [
        ...root.querySelectorAll('[data-slot="rich-text-editor-custom-emoji"]'),
    ].map((el) => ({
        code: el.getAttribute('data-shortcode'),
        image: !!el.querySelector('img'),
        text: el.textContent,
    }));

/**
 * A live emoji is its image (`:shortcode:` its alt text and tooltip); one
 * whose image is still loading, and a deleted one, are their `:shortcode:`
 * as plain text.
 */
export const LiveLoadingAndDeleted: Story = {
    play: async ({ canvas, canvasElement }) => {
        const image = await canvas.findByRole('img', {
            name: ':party_parrot:',
        });
        await expect(image).toHaveAttribute('title', ':party_parrot:');
        await expect(drawn(canvasElement)).toEqual([
            { code: 'party_parrot', image: true, text: '' },
            { code: 'slow_cat', image: false, text: ':slow_cat:' },
            { code: 'gone_emoji', image: false, text: ':gone_emoji:' },
        ]);
    },
    render: (args) => <Harness {...args} initialValue={THREE} />,
};

/**
 * Read-only views draw them too: a page, a task's description, a comment
 * thread.
 */
export const InReadOnlyViews: Story = {
    play: async ({ canvas, canvasElement }) => {
        await waitFor(() =>
            expect(
                canvas.getAllByRole('img', { name: ':party_parrot:' }),
            ).toHaveLength(3),
        );
        await expect(
            drawn(canvasElement).filter((e) => e.code === 'gone_emoji'),
        ).toEqual(
            Array(3).fill({
                code: 'gone_emoji',
                image: false,
                text: ':gone_emoji:',
            }),
        );
    },
    render: (args) => (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            {(['page', 'task_description', 'comment'] as EditorProfile[]).map(
                (profile) => (
                    <Harness
                        {...args}
                        compact={profile === 'comment'}
                        initialValue={THREE}
                        key={profile}
                        profile={profile}
                        readOnly
                    />
                ),
            )}
        </div>
    ),
};

/** An emoji deleted by its frame: an open page shows its text at once. */
export const FollowsAFrame: Story = {
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByRole('img', { name: ':party_parrot:' });
        realtime.send({
            data: { action: 'deleted', shortcode: 'party_parrot' },
            type: 'workspace.emoji',
            workspace: 'w1',
        });
        await waitFor(() =>
            expect(drawn(canvasElement)[0]).toEqual({
                code: 'party_parrot',
                image: false,
                text: ':party_parrot:',
            }),
        );
    },
    render: (args) => <Harness {...args} initialValue={THREE} readOnly />,
};

/** The editors of a story, as made: driven through their own commands. */
let editors: Editor[] = [];
const keepEditor = (editor: Editor | null) => {
    if (editor && !editors.includes(editor)) editors.push(editor);
};

/**
 * A live emoji's `:shortcode:` typed in full becomes it; not right after a
 * letter or digit, not for an unknown one.
 */
export const TypedShortcode: Story = {
    play: async ({ args, canvasElement }) => {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await waitFor(() =>
            expect(editable).toHaveAttribute('contenteditable', 'true'),
        );
        // The emoji read first: only a live one is turned.
        await new Promise((resolve) => setTimeout(resolve, 200));
        await userEvent.click(editable);
        await userEvent.keyboard('Ship :party_parrot: word:party_parrot: ');
        await userEvent.keyboard(':gone_emoji: 10:30:00');
        await waitFor(() =>
            expect(emojiIn(lastDoc(args.onChange))).toEqual(['party_parrot']),
        );
        await expect(editable).toHaveTextContent(
            'Ship word:party_parrot: :gone_emoji: 10:30:00',
        );
    },
    render: (args) => <Harness {...args} />,
};

/** In a code block or in inline code, `:shortcode:` stays text. */
export const TypedShortcodeInCode: Story = {
    beforeEach: () => {
        editors = [];
    },
    play: async ({ args }) => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        const [block, inline] = editors as [Editor, Editor];
        // Inside the code block (an empty line may follow it), then
        // inside the inline code (its end is out of it).
        block.commands.focus();
        block.commands.setTextSelection(3);
        await userEvent.keyboard(' :party_parrot:');
        inline.commands.focus();
        inline.commands.setTextSelection(3);
        await userEvent.keyboard(' :party_parrot: ');
        await waitFor(() =>
            expect(
                (args.onChange as ReturnType<typeof fn>).mock.calls.length,
            ).toBeGreaterThan(0),
        );
        for (const [doc] of (args.onChange as ReturnType<typeof fn>).mock
            .calls) {
            await expect(emojiIn(doc as JSONContent)).toEqual([]);
        }
    },
    render: (args) => (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <Harness
                {...args}
                initialValue={{
                    content: [
                        {
                            attrs: { language: 'plaintext' },
                            content: [{ text: 'code', type: 'text' }],
                            type: 'codeBlock',
                        },
                    ],
                    type: 'doc',
                }}
                onEditor={keepEditor}
            />
            <Harness
                {...args}
                initialValue={{
                    content: [
                        {
                            content: [
                                {
                                    marks: [{ type: 'code' }],
                                    text: 'inline',
                                    type: 'text',
                                },
                            ],
                            type: 'paragraph',
                        },
                    ],
                    type: 'doc',
                }}
                onEditor={keepEditor}
            />
        </div>
    ),
};

/** The options of the `:` menu, once it shows. */
const menuOptions = async (doc: Document) =>
    waitFor(() => {
        const options = [
            ...doc.querySelectorAll(
                '[data-slot="rich-text-editor-emoji-menu"] [role="option"]',
            ),
        ] as HTMLElement[];
        expect(options.length).toBeGreaterThan(0);
        return options;
    });

/**
 * `:` and two letters offer the matching emoji, custom ones included:
 * a custom one picked is its node, a standard one its character. Nothing
 * is offered after a letter.
 */
export const ColonMenu: Story = {
    play: async ({ args, canvasElement }) => {
        const doc = canvasElement.ownerDocument;
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.keyboard(':party_p');
        const options = await menuOptions(doc);
        await expect(options[0]).toHaveTextContent(':party_parrot:');
        await userEvent.keyboard('{Enter}');
        await waitFor(() =>
            expect(emojiIn(lastDoc(args.onChange))).toEqual(['party_parrot']),
        );

        // A standard one, picked with the mouse: its character.
        await userEvent.keyboard(' :tada');
        const tada = (await menuOptions(doc)).find((o) =>
            o.textContent?.includes(':tada:'),
        );
        await userEvent.click(tada!);
        await waitFor(() => expect(editable).toHaveTextContent('🎉'));

        // After a letter: nothing offered.
        await userEvent.keyboard(' word:party');
        await new Promise((resolve) => setTimeout(resolve, 200));
        await expect(
            doc.querySelector('[data-slot="rich-text-editor-emoji-menu"]'),
        ).toBeNull();
    },
    render: (args) => <Harness {...args} />,
};

/** The toolbar's picker offers the custom emoji; one picked is its node. */
export const ToolbarPicker: Story = {
    play: async ({ args, canvasElement }) => {
        const doc = canvasElement.ownerDocument;
        await userEvent.click(
            await within(canvasElement).findByRole('button', {
                name: 'Insert an emoji',
            }),
        );
        const option = await within(doc.body).findByRole('button', {
            name: 'party_parrot',
        });
        await userEvent.click(option);
        await waitFor(() =>
            expect(emojiIn(lastDoc(args.onChange))).toEqual(['party_parrot']),
        );
    },
    render: (args) => {
        store.set('editor.toolbar', true, null);
        return <Harness {...args} />;
    },
};

/** Copies the whole content of an editor, as the browser would. */
function copyAll(editor: Editor): DataTransfer {
    editor.commands.selectAll();
    const data = new DataTransfer();
    editor.view.dom.dispatchEvent(
        new ClipboardEvent('copy', {
            bubbles: true,
            cancelable: true,
            clipboardData: data,
        }),
    );
    return data;
}

/** Pastes into an editor, at its end. */
function paste(editor: Editor, data: DataTransfer) {
    editor.commands.focus('end');
    editor.view.dom.dispatchEvent(
        new ClipboardEvent('paste', {
            bubbles: true,
            cancelable: true,
            clipboardData: data,
        }),
    );
}

/**
 * Copied from one editor, pasted in another: the emoji stay emoji (the
 * plain text copied reads `:shortcode:`). Plain text pasted keeps
 * `:shortcode:` as text.
 */
export const CopyAndPaste: Story = {
    beforeEach: () => {
        editors = [];
    },
    play: async ({ args }) => {
        await waitFor(() => expect(editors).toHaveLength(2));
        const [from, to] = editors as [Editor, Editor];
        const copied = copyAll(from);
        await expect(copied.getData('text/plain')).toContain(':party_parrot:');
        paste(to, copied);
        await waitFor(() =>
            expect(emojiIn(to.getJSON())).toEqual([
                'party_parrot',
                'slow_cat',
                'gone_emoji',
            ]),
        );

        const text = new DataTransfer();
        text.setData('text/plain', ' and :party_parrot:');
        paste(to, text);
        await waitFor(() =>
            expect(to.getText()).toContain('and :party_parrot:'),
        );
        await expect(emojiIn(to.getJSON())).toHaveLength(3);
        await expect(args.onChange).toHaveBeenCalled();
    },
    render: (args) => (
        <div className={cn('flex', 'flex-col', 'gap-3')}>
            <Harness {...args} initialValue={THREE} onEditor={keepEditor} />
            <Harness {...args} onEditor={keepEditor} />
        </div>
    ),
};
