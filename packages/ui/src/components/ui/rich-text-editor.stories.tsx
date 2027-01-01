import { useState } from 'react';

import MemoryStorage from '@busypeople/lib/storage/MemoryStorage';
import Storage from '@busypeople/lib/storage/Storage';
import {
    RichTextEditor,
    type IRichTextEditorFiles,
    type IRichTextEditorProps,
    type IRichTextEditorUploadedFile,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import StorageContext from '@busypeople/ui/hooks/storage/context';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { RichTextEditorUploadError } from '@busypeople/ui/lib/rich-text-files';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';

const meta: Meta<typeof RichTextEditor> = {
    args: {
        onChange: fn(),
        profile: 'task_description',
        value: null,
    },
    component: RichTextEditor,
    decorators: [
        (Story) => (
            <div className={cn('w-160')}>
                <Story />
            </div>
        ),
    ],
    tags: ['autodocs'],
    title: 'UI/RichTextEditor',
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

const paragraphDoc = (text: string): RichTextEditorValue => ({
    content: [
        {
            content: [{ text, type: 'text' }],
            type: 'paragraph',
        },
    ],
    type: 'doc',
});

export const Default: Story = {
    play: async function ({ canvasElement }) {
        const editor = canvasElement.querySelector(
            '[data-slot="rich-text-editor"]',
        );

        await expect(editor).toBeInTheDocument();
        await expect(editor).toHaveAttribute(
            'data-profile',
            'task_description',
        );
        // No fixed toolbar: blocks come from `/`, formatting from the
        // toolbar over a selection.
        await expect(
            canvasElement.querySelector(
                '[data-slot="rich-text-editor-toolbar"]',
            ),
        ).toBeNull();
    },
};

export const WithPlaceholder: Story = {
    args: { placeholder: 'Write something here…' },
    play: async function ({ canvasElement }) {
        const placeholder = canvasElement.querySelector(
            '[data-placeholder="Write something here… (type / for blocks)"]',
        );

        await expect(placeholder).toBeInTheDocument();
    },
};

export const PlaceholderOnlyWhenEmpty: Story = {
    args: { placeholder: 'Write something here…' },
    play: async function ({ canvasElement }) {
        const editable = canvasElement.querySelector(
            '.tiptap',
        ) as HTMLElement | null;

        await expect(editable).not.toBeNull();

        await userEvent.click(editable as HTMLElement);
        // ProseMirror reads typed text a moment later, but handles Enter at
        // once: Enter waits for the text, or it splits before it.
        await userEvent.keyboard('one');
        await waitFor(() => expect(editable).toHaveTextContent('one'));
        await userEvent.keyboard('{Enter}');

        await waitFor(() => {
            expect(editable!.querySelectorAll(':scope > p')).toHaveLength(2);
        });
        await expect(
            canvasElement.querySelector(
                '[data-placeholder="Write something here… (type / for blocks)"]',
            ),
        ).toBeNull();
    },
    render: (args) => <Harness {...args} />,
};

export const WithValue: Story = {
    args: { value: paragraphDoc('Hello world') },
    play: async function ({ canvasElement }) {
        await waitFor(() => {
            expect(canvasElement).toHaveTextContent('Hello world');
        });
    },
};

export const TypingEmitsChange: Story = {
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector(
            '.tiptap',
        ) as HTMLElement | null;

        await expect(editable).not.toBeNull();

        await userEvent.click(editable as HTMLElement);
        await userEvent.keyboard('Hi');

        await waitFor(() => {
            expect(args.onChange).toHaveBeenCalled();
            expect(canvasElement).toHaveTextContent('Hi');
        });
    },
    render: (args) => <Harness {...args} />,
};

export const EnterSplitsParagraph: Story = {
    play: async function ({ canvasElement }) {
        const editable = canvasElement.querySelector(
            '.tiptap',
        ) as HTMLElement | null;

        await expect(editable).not.toBeNull();

        await userEvent.click(editable as HTMLElement);
        // ProseMirror reads typed text a moment later, but handles Enter at
        // once: Enter waits for the text, or it splits before its last
        // letters (seen in CI: "on" then "two").
        await userEvent.keyboard('one');
        await waitFor(() => expect(editable).toHaveTextContent('one'));
        await userEvent.keyboard('{Enter}');
        await waitFor(() =>
            expect(editable!.querySelectorAll(':scope > p')).toHaveLength(2),
        );
        await userEvent.keyboard('two');

        await waitFor(() => {
            const paragraphs = editable!.querySelectorAll(':scope > p');
            expect(paragraphs).toHaveLength(2);
            expect(paragraphs[0]).toHaveTextContent('one');
            expect(paragraphs[1]).toHaveTextContent('two');
        });
    },
    render: (args) => <Harness {...args} />,
};

export const ValueSyncsWhenReplaced: Story = {
    play: async function ({ canvasElement }) {
        const swap = within(canvasElement).getByRole('button', {
            name: 'Set value',
        });

        await userEvent.click(swap);

        await waitFor(() => {
            expect(canvasElement).toHaveTextContent('Swapped in');
        });
    },
    render: (args) => {
        const ControlledHarness = () => {
            const [value, setValue] = useState<RichTextEditorValue | null>(
                null,
            );

            return (
                <div className={cn('flex', 'flex-col', 'gap-2')}>
                    <button
                        className={cn(
                            'border',
                            'border-input',
                            'h-9',
                            'px-3',
                            'rounded-md',
                            'self-start',
                            'text-sm',
                        )}
                        type="button"
                        onClick={() => setValue(paragraphDoc('Swapped in'))}
                    >
                        Set value
                    </button>
                    <RichTextEditor
                        {...args}
                        value={value}
                        onChange={(doc) => {
                            setValue(doc);
                            args.onChange?.(doc);
                        }}
                    />
                </div>
            );
        };

        return <ControlledHarness />;
    },
};

/** Types `/` on an empty editor and returns the menu's item labels. */
const openSlashMenu = async (canvasElement: HTMLElement) => {
    const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
    await userEvent.click(editable);
    await userEvent.keyboard('/');
    const menu = await waitFor(() => {
        const found = canvasElement.ownerDocument.querySelector(
            '[data-slot="rich-text-editor-slash-menu"]',
        );
        expect(found).not.toBeNull();
        return found!;
    });
    return [...menu.querySelectorAll('[role="option"]')].map(
        (o) => o.textContent,
    );
};

/**
 * Selects the text of the first block, as a mouse would: the editor reads
 * the page's selection.
 */
const selectLine = async (editable: HTMLElement) => {
    const block = editable.firstElementChild!;
    const range = document.createRange();
    range.selectNodeContents(block);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    await waitFor(() => expect(selection.toString()).not.toBe(''));
};

/** The toolbar over the selection, once it shows. */
const selectionToolbar = (canvasElement: HTMLElement) =>
    waitFor(() => {
        const found = canvasElement.ownerDocument.querySelector(
            '[data-slot="rich-text-editor-selection-toolbar"]',
        ) as HTMLElement | null;
        expect(found).not.toBeNull();
        expect(found).toBeVisible();
        return found!;
    });

/** `/` lists the blocks the profile allows, and filters as you type. */
export const SlashMenuOffersBlocks: Story = {
    play: async function ({ canvasElement }) {
        const items = await openSlashMenu(canvasElement);
        await expect(items).toEqual([
            'Text',
            'Heading 1',
            'Heading 2',
            'Heading 3',
            'Bullet list',
            'Numbered list',
            'Code block',
            'Quote',
            'Callout',
            'Toggle',
            'To-do list',
            '2 columns',
            '3 columns',
            'Table',
            'Divider',
            'Diagram (Mermaid)',
            'Math block',
            'Date',
            'Inline math',
            'Table of contents',
            'Chat message',
            'Calendar event',
            'Link to a page',
            'Link',
        ]);

        await userEvent.keyboard('head');
        await waitFor(() => {
            const options = canvasElement.ownerDocument.querySelectorAll(
                '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
            );
            expect([...options].map((o) => o.textContent)).toEqual([
                'Heading 1',
                'Heading 2',
                'Heading 3',
                // Found by its "headings" keyword.
                'Table of contents',
            ]);
        });
    },
    render: (args) => <Harness {...args} files={false} />,
};

/** Arrows move in the menu and Enter turns the line into that block. */
export const SlashMenuWithKeyboard: Story = {
    play: async function ({ args, canvasElement }) {
        await openSlashMenu(canvasElement);
        await userEvent.keyboard('{ArrowDown}{Enter}');

        await waitFor(() => {
            expect(lastDoc(args.onChange)?.content?.[0]).toMatchObject({
                attrs: { level: 1 },
                type: 'heading',
            });
        });
        // The slash and the menu are gone.
        await expect(
            canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-slash-menu"]',
            ),
        ).toBeNull();
        await expect(
            canvasElement.querySelector('.tiptap'),
        ).not.toHaveTextContent('/');
    },
    render: (args) => <Harness {...args} files={false} />,
};

/**
 * A comment body offers only basic blocks and code blocks, and its schema
 * has no more.
 */
export const CommentProfileKeepsToBasics: Story = {
    args: { files: false, profile: 'comment' },
    play: async function ({ args, canvasElement }) {
        const items = await openSlashMenu(canvasElement);
        await expect(items).toEqual([
            'Text',
            'Bullet list',
            'Numbered list',
            'Code block',
            'Quote',
            'Date',
            'Link',
        ]);
        await userEvent.keyboard('{Escape}');

        // Markdown shortcuts can't make a heading either.
        await userEvent.keyboard('{Backspace}# Title');
        await waitFor(() => {
            expect(canvasElement.querySelector('.tiptap')).toHaveTextContent(
                '# Title',
            );
        });
        await expect(canvasElement.querySelector('.tiptap h1')).toBeNull();
        await expect(JSON.stringify(lastDoc(args.onChange))).not.toContain(
            'heading',
        );
    },
    render: (args) => <Harness {...args} />,
};

/** In a comment, three backticks start a code block. */
export const CommentTakesCodeBlocks: Story = {
    args: { files: false, profile: 'comment' },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.keyboard('```{Enter}x = 1');
        await waitFor(() =>
            expect(lastDoc(args.onChange)?.content?.[0]).toMatchObject({
                content: [{ text: 'x = 1', type: 'text' }],
                type: 'codeBlock',
            }),
        );
        await expect(editable.querySelector('pre')).not.toBeNull();
    },
    render: (args) => <Harness {...args} />,
};

/**
 * Pasted content keeps what the profile allows: a comment keeps a code
 * block, a heading only as its text.
 */
export const PasteKeepsToTheProfile: Story = {
    args: { files: false, profile: 'comment' },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);

        const data = new DataTransfer();
        data.setData('text/html', '<h1>Big</h1><pre><code>x = 1</code></pre>');
        data.setData('text/plain', 'Big\nx = 1');
        editable.dispatchEvent(
            new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                clipboardData: data,
            }),
        );

        await waitFor(() => expect(editable).toHaveTextContent('Big'));
        const json = JSON.stringify(lastDoc(args.onChange));
        await expect(json).not.toContain('heading');
        await expect(json).toContain('codeBlock');
    },
    render: (args) => <Harness {...args} />,
};

/**
 * A description keeps a pasted table and page link; a widget (pages only)
 * isn't kept.
 */
export const PasteKeepsTablesInDescriptions: Story = {
    args: { files: false, profile: 'task_description' },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);

        const data = new DataTransfer();
        data.setData(
            'text/html',
            '<table><tr><th>Step</th></tr><tr><td>Ship</td></tr></table>' +
                '<div data-pagelink="" data-document="p1"></div>' +
                '<div data-widget="" data-kind="project.progress"></div>',
        );
        data.setData('text/plain', 'Step\nShip');
        editable.dispatchEvent(
            new ClipboardEvent('paste', {
                bubbles: true,
                cancelable: true,
                clipboardData: data,
            }),
        );

        await waitFor(() => expect(editable).toHaveTextContent('Ship'));
        const json = JSON.stringify(lastDoc(args.onChange));
        await expect(json).toContain('"type":"table"');
        await expect(json).toContain('"type":"tableHeader"');
        await expect(json).toContain('"document":"p1"');
        await expect(json).not.toContain('widget');
    },
    render: (args) => <Harness {...args} />,
};

/** Selected text gets a toolbar: bold, then a link. */
export const SelectionToolbarFormats: Story = {
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.keyboard('Hello');
        await waitFor(() => expect(editable).toHaveTextContent('Hello'));
        await selectLine(editable);

        const toolbar = await selectionToolbar(canvasElement);
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Bold' }),
        );
        await waitFor(() => {
            expect(editable.querySelector('strong')).toHaveTextContent('Hello');
        });

        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Link' }),
        );
        const input = within(toolbar).getByRole('textbox', {
            name: 'Link address',
        });
        await userEvent.type(input, 'https://example.com{Enter}');

        await waitFor(() => {
            expect(editable.querySelector('a')).toHaveAttribute(
                'href',
                'https://example.com',
            );
        });
        await expect(JSON.stringify(lastDoc(args.onChange))).toContain(
            '"type":"link"',
        );
    },
    render: (args) => <Harness {...args} files={false} />,
};

/** The selection's block can be turned into another from the toolbar. */
export const SelectionToolbarTurnsInto: Story = {
    play: async function ({ canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.keyboard('Title');
        await waitFor(() => expect(editable).toHaveTextContent('Title'));
        await selectLine(editable);

        const toolbar = await selectionToolbar(canvasElement);
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Text' }),
        );
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Heading 2' }),
        );

        await waitFor(() => {
            expect(editable.querySelector('h2')).toHaveTextContent('Title');
        });
        // The toolbar follows: it now names the heading.
        await waitFor(() => {
            expect(
                within(toolbar).getByRole('button', { name: 'Heading 2' }),
            ).toHaveAttribute('aria-expanded', 'false');
        });
    },
    render: (args) => <Harness {...args} files={false} />,
};

/** In a code block, a toolbar picks its language. */
export const CodeBlockPicksLanguage: Story = {
    play: async function ({ args, canvasElement }) {
        await openSlashMenu(canvasElement);
        await userEvent.keyboard('code');
        // Enter only once the menu has filtered: else it takes its first
        // block (a slow run).
        await waitFor(() =>
            expect(
                canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-slash-menu"] [aria-selected="true"]',
                ),
            ).toHaveTextContent(/code/i),
        );
        await userEvent.keyboard('{Enter}');

        const select = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-code-block"] select',
            ) as HTMLSelectElement | null;
            expect(found).not.toBeNull();
            return found!;
        });
        await expect(select.value).toBe('plaintext');
        // In the block, above the code: never over it.
        const block = select.closest(
            '[data-slot="rich-text-editor-code-block"]',
        )!;
        const header = block
            .querySelector('[data-slot="rich-text-editor-code-block-header"]')!
            .getBoundingClientRect();
        const code = block.querySelector('pre')!.getBoundingClientRect();
        await expect(header.bottom).toBeLessThanOrEqual(code.top + 1);

        await userEvent.selectOptions(select, 'python');

        await waitFor(() => {
            expect(lastDoc(args.onChange)?.content?.[0]).toMatchObject({
                attrs: { language: 'python' },
                type: 'codeBlock',
            });
        });
    },
    render: (args) => <Harness {...args} files={false} />,
};

/** The `/` menu follows its line when the page scrolls, and hides off screen. */
export const SlashMenuFollowsScroll: Story = {
    play: async function ({ canvasElement }) {
        await openSlashMenu(canvasElement);
        const menu = () =>
            canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-slash-menu"]',
            ) as HTMLElement | null;
        const before = menu()!.getBoundingClientRect().top;

        const box = canvasElement.querySelector(
            '[data-slot="scroll-box"]',
        ) as HTMLElement;
        box.scrollTop = 40;
        box.dispatchEvent(new Event('scroll'));
        await waitFor(() => {
            expect(menu()!.getBoundingClientRect().top).toBeCloseTo(
                before - 40,
                0,
            );
        });

        box.scrollTop = 5000;
        box.dispatchEvent(new Event('scroll'));
        await waitFor(() => expect(menu()).toBeNull());
    },
    render: (args) => (
        <div className={cn('h-64', 'overflow-y-auto')} data-slot="scroll-box">
            <div className={cn('h-24')} />
            <Harness {...args} files={false} />
            <div className={cn('h-[200vh]')} />
        </div>
    ),
};

/** At the bottom of the window, the menu opens above its line, whole. */
export const SlashMenuFitsTheWindow: Story = {
    play: async function ({ canvasElement }) {
        await openSlashMenu(canvasElement);
        const menu = canvasElement.ownerDocument.querySelector(
            '[data-slot="rich-text-editor-slash-menu"]',
        ) as HTMLElement;
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        const view = canvasElement.ownerDocument.defaultView!;
        await waitFor(() => {
            const box = menu.getBoundingClientRect();
            expect(box.top).toBeGreaterThanOrEqual(0);
            expect(box.bottom).toBeLessThanOrEqual(view.innerHeight);
            expect(box.right).toBeLessThanOrEqual(view.innerWidth);
            expect(box.bottom).toBeLessThanOrEqual(
                editable.getBoundingClientRect().bottom,
            );
        });
    },
    render: (args) => (
        <div className={cn('bottom-0', 'fixed', 'inset-x-0')}>
            <Harness {...args} files={false} />
        </div>
    ),
};

/**
 * `/link` asks for an address and a text, and inserts the link where `/`
 * was typed; `https://` is added to a bare address, other schemes refused.
 */
export const SlashInsertsLink: Story = {
    play: async function ({ args, canvasElement }) {
        await openSlashMenu(canvasElement);
        // "link" offers a page link too: "url" only the web link.
        await userEvent.keyboard('url');
        await waitFor(() => {
            const first = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
            );
            expect(first).toHaveTextContent(/^Link$/);
        });
        await userEvent.keyboard('{Enter}');

        const dialog = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-link-dialog"]',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            return within(found!);
        });
        await userEvent.type(dialog.getByLabelText('Address'), 'javascript:x');
        await userEvent.click(dialog.getByRole('button', { name: 'Insert' }));
        await dialog.findByText(
            'Enter a web address, an e-mail address or a phone number.',
        );

        await userEvent.clear(dialog.getByLabelText('Address'));
        await userEvent.type(dialog.getByLabelText('Address'), 'example.com');
        await userEvent.type(dialog.getByLabelText(/^Text/), 'Example');
        await userEvent.click(dialog.getByRole('button', { name: 'Insert' }));

        await waitFor(() => {
            const text = lastDoc(args.onChange)?.content?.[0]?.content?.[0];
            expect(text).toMatchObject({
                marks: [
                    { attrs: { href: 'https://example.com' }, type: 'link' },
                ],
                text: 'Example',
            });
        });
        // No `/` left behind.
        await expect(JSON.stringify(lastDoc(args.onChange))).not.toContain(
            '/link',
        );
    },
    render: (args) => <Harness {...args} files={false} />,
};

/**
 * A plain click edits a link's text and shows "Open" under it, Cmd or Ctrl +
 * click opens it.
 */
export const ModClickOpensLink: Story = {
    args: {
        value: {
            content: [
                {
                    content: [
                        {
                            marks: [
                                {
                                    attrs: { href: 'https://example.com' },
                                    type: 'link',
                                },
                            ],
                            text: 'Example',
                            type: 'text',
                        },
                    ],
                    type: 'paragraph',
                },
            ],
            type: 'doc',
        },
    },
    play: async function ({ canvasElement }) {
        const open = spyOn(window, 'open').mockReturnValue(null);
        try {
            const link = await waitFor(() => {
                const found = canvasElement.querySelector(
                    '.tiptap a[href="https://example.com"]',
                ) as HTMLElement | null;
                expect(found).not.toBeNull();
                return found!;
            });

            await userEvent.click(link);
            await expect(open).not.toHaveBeenCalled();
            // The caret in the link: its address and "Open" under it.
            const toolbar = await waitFor(() => {
                const found = canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-link-toolbar"]',
                ) as HTMLElement | null;
                expect(found).not.toBeNull();
                expect(found).toBeVisible();
                return within(found!);
            });
            await expect(
                toolbar.getByRole('link', { name: 'Open' }),
            ).toHaveAttribute('href', 'https://example.com');
            await expect(toolbar.getByRole('link')).toHaveAttribute(
                'target',
                '_blank',
            );

            // A set-up instance keeps the key held down across calls.
            const user = userEvent.setup();
            await user.keyboard('{Control>}');
            await user.click(link);
            await user.keyboard('{/Control}');
            await waitFor(() =>
                expect(open).toHaveBeenCalledWith(
                    'https://example.com',
                    '_blank',
                    'noopener,noreferrer',
                ),
            );
        } finally {
            open.mockRestore();
        }
    },
};

const PAGE = 'https://acme.example.com/docs/d1#b1';
const openPage = fn();

/** A page of the app, and another site, linked in a document. */
const linked: Partial<Story> = {
    args: {
        value: {
            content: [
                {
                    content: [
                        ['Transcript', PAGE],
                        ['Example', 'https://example.com'],
                    ].map(([text, href]) => ({
                        marks: [{ attrs: { href }, type: 'link' }],
                        text,
                        type: 'text',
                    })),
                    type: 'paragraph',
                },
            ],
            type: 'doc',
        },
    },
    decorators: [
        (Story) => (
            <ReferencesContext.Provider
                value={{
                    ...referencesDefault,
                    linkComponent: (props) => <a {...props} />,
                    openPage,
                    pageOf: (href) => (href === PAGE ? '/docs/d1#b1' : null),
                }}
            >
                <Story />
            </ReferencesContext.Provider>
        ),
    ],
};

/**
 * Read-only: a click on a link to a page of the app goes there, in the same
 * tab. Another site, or a click with Cmd or Ctrl, is left to the browser.
 */
export const ReadOnlyPageLink: Story = {
    ...linked,
    args: { ...linked.args, readOnly: true },
    play: async ({ canvas, canvasElement }) => {
        openPage.mockClear();
        // What the editor left to the browser, which must not leave here.
        const left: (null | string)[] = [];
        const watch = (e: MouseEvent) => {
            if (!e.defaultPrevented) {
                left.push((e.target as HTMLElement).textContent);
            }
            e.preventDefault();
        };
        const doc = canvasElement.ownerDocument;
        doc.addEventListener('click', watch);
        try {
            const page = await canvas.findByRole('link', {
                name: 'Transcript',
            });
            await userEvent.click(page);
            await expect(openPage.mock.calls).toEqual([['/docs/d1#b1']]);
            await expect(left).toEqual([]);

            await userEvent.click(
                canvas.getByRole('link', { name: 'Example' }),
            );
            const user = userEvent.setup();
            await user.keyboard('{Control>}');
            await user.click(page);
            await user.keyboard('{/Control}');
            await expect(left).toEqual(['Example', 'Transcript']);
            await expect(openPage).toHaveBeenCalledOnce();
        } finally {
            doc.removeEventListener('click', watch);
        }
    },
};

/** Editing: "Open" under a link to a page of the app stays in the tab. */
export const EditedPageLink: Story = {
    ...linked,
    play: async ({ canvas, canvasElement }) => {
        await userEvent.click(
            await canvas.findByRole('link', { name: 'Transcript' }),
        );
        const open = await waitFor(() => {
            const toolbar = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-link-toolbar"]',
            ) as HTMLElement | null;
            expect(toolbar).toBeVisible();
            return within(toolbar!).getByRole('link', { name: 'Open' });
        });
        await expect(open).toHaveAttribute('href', '/docs/d1#b1');
        await expect(open).not.toHaveAttribute('target');
    },
};

/**
 * A page that starts with a link, or a table: nothing over it as it opens,
 * its toolbar once the user is in it.
 */
const quietUntilUsed = (slot: string, inside: string): Story['play'] =>
    async function ({ canvasElement }) {
        const doc = canvasElement.ownerDocument;
        const toolbar = () => doc.querySelector(`[data-slot="${slot}"]`);
        const start = () =>
            canvasElement.querySelector<HTMLElement>(`.tiptap ${inside}`);
        await waitFor(() => expect(start()).not.toBeNull());
        // Time for a toolbar to come by itself.
        await new Promise((resolve) => setTimeout(resolve, 500));
        await expect(toolbar()).toBeNull();
        // At its place: a click without one is taken as in the page's corner,
        // before the table.
        const target = start()!;
        const box = target.getBoundingClientRect();
        await userEvent.pointer({
            coords: { clientX: box.left + 5, clientY: box.top + 5 },
            keys: '[MouseLeft]',
            target,
        });
        await waitFor(() => expect(toolbar()).toBeVisible());
    };

export const StartsWithALink: Story = {
    ...linked,
    play: quietUntilUsed('rich-text-editor-link-toolbar', 'a'),
};

export const StartsWithATable: Story = {
    args: {
        value: {
            content: [
                {
                    content: [
                        {
                            content: [
                                {
                                    content: [
                                        {
                                            content: [
                                                { text: 'Cell', type: 'text' },
                                            ],
                                            type: 'paragraph',
                                        },
                                    ],
                                    type: 'tableCell',
                                },
                            ],
                            type: 'tableRow',
                        },
                    ],
                    type: 'table',
                },
            ],
            type: 'doc',
        },
    },
    play: quietUntilUsed('rich-text-editor-table-toolbar', 'td p'),
};

/** Every block gets its own id, nested ones too. */
export const NestedBlocksGetIds: Story = {
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.keyboard('- one');
        await waitFor(() =>
            expect(editable.querySelector('li')).not.toBeNull(),
        );

        await waitFor(() => {
            const list = lastDoc(args.onChange)?.content?.[0];
            const item = list?.content?.[0];
            const paragraph = item?.content?.[0];
            expect(list?.type).toBe('bulletList');
            for (const node of [list, item, paragraph]) {
                expect(node?.attrs?.['busypeople.id']).toEqual(
                    expect.any(String),
                );
            }
            expect(
                new Set(
                    [list, item, paragraph].map(
                        (n) => n?.attrs?.['busypeople.id'],
                    ),
                ).size,
            ).toBe(3);
        });
    },
    render: (args) => <Harness {...args} files={false} />,
};

/** Read only: no menu, whatever is typed. */
export const ReadOnlyHasNoMenus: Story = {
    args: { readOnly: true, value: paragraphDoc('Fixed text') },
    play: async function ({ canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await expect(editable).toHaveAttribute('contenteditable', 'false');
        await userEvent.click(editable);
        await userEvent.keyboard('/');
        await expect(
            canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-slash-menu"]',
            ),
        ).toBeNull();
    },
};

/**
 * A read-only workspace: read only even when the page lets the user edit
 * or comment (no menus, no "Comment" over a selection, no handle).
 */
export const ReadOnlyWorkspaceIsReadOnly: Story = {
    // As a commenter's page (see `CommentOnly`), in a read-only workspace.
    args: {
        commentOnly: true,
        comments: {
            active: null,
            onOpen: fn(),
            onStart: fn(),
            onStartBlock: fn(),
            open: new Set(),
        },
        files: false,
        profile: 'page',
        readOnly: true,
        value: paragraphDoc('Fixed text'),
    },
    decorators: [
        (Story) => (
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state: 'read_only',
                    workspace: { id: 'w1' } as Workspace,
                }}
            >
                <Story />
            </WorkspaceContext.Provider>
        ),
    ],
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await expect(editable).toHaveAttribute('contenteditable', 'false');
        await userEvent.click(editable);
        await userEvent.keyboard('Nope');
        await expect(editable).toHaveTextContent('Fixed text');
        await expect(args.onChange).not.toHaveBeenCalled();
        // Selected text: no toolbar to comment it with.
        await selectLine(editable);
        await new Promise((resolve) => setTimeout(resolve, 300));
        await expect(
            canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-selection-toolbar"]',
            ),
        ).toBeNull();
    },
};

/** A browser storage of its own, to read what the editor keeps. */
const memoryStore = () => new Storage(new MemoryStorage());

/**
 * The switch shows the fixed toolbar, keeps the choice, and every editor
 * on screen follows.
 */
export const ToolbarSwitch: Story = {
    args: { files: false },
    play: async function ({ canvasElement }) {
        const canvas = within(canvasElement);
        await expect(
            canvasElement.querySelector(
                '[data-slot="rich-text-editor-toolbar"]',
            ),
        ).toBeNull();

        // Without the toolbar, the empty editors point to `/`.
        const hints = () =>
            canvasElement.querySelectorAll(
                '[data-placeholder="Type / for blocks"]',
            );
        await waitFor(() => expect(hints()).toHaveLength(2));

        const [first] = canvas.getAllByRole('button', {
            name: 'Show the toolbar',
        });
        await userEvent.click(first);
        await waitFor(() => expect(hints()).toHaveLength(0));

        // Both editors now have it, with the profile's tools.
        await waitFor(() => {
            expect(canvas.getAllByRole('toolbar')).toHaveLength(2);
        });
        const toolbar = canvas.getAllByRole('toolbar')[0];
        for (const name of ['Undo', 'Redo', 'Bold', 'Italic', 'Link']) {
            await expect(
                within(toolbar).getByRole('button', { name }),
            ).toBeInTheDocument();
        }
        await expect(
            within(toolbar).getByRole('button', { name: 'Undo' }),
        ).toBeDisabled();
        await expect(
            canvas.getAllByRole('button', { name: 'Hide the toolbar' }),
        ).toHaveLength(2);

        // Bold from the toolbar, on typed text.
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        await userEvent.click(editable);
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Bold' }),
        );
        await userEvent.keyboard('Strong');
        await waitFor(() => {
            expect(editable.querySelector('strong')).toHaveTextContent(
                'Strong',
            );
        });

        await userEvent.click(
            canvas.getAllByRole('button', { name: 'Hide the toolbar' })[1],
        );
        await waitFor(() => {
            expect(canvas.queryAllByRole('toolbar')).toHaveLength(0);
        });
    },
    render: (args) => {
        const store = memoryStore();
        return (
            <StorageContext.Provider value={store}>
                <div className={cn('flex', 'flex-col', 'gap-3')}>
                    <Harness {...args} />
                    <Harness {...args} />
                </div>
            </StorageContext.Provider>
        );
    },
};

/**
 * The choice is read back from the browser's storage. With the toolbar,
 * the placeholder no longer points to `/`.
 */
export const ToolbarChoiceIsKept: Story = {
    args: { files: false, placeholder: 'Write something here…' },
    play: async function ({ canvas, canvasElement }) {
        await expect(canvas.getByRole('toolbar')).toBeInTheDocument();
        await waitFor(() => {
            expect(
                canvasElement.querySelector(
                    '[data-placeholder="Write something here…"]',
                ),
            ).toBeInTheDocument();
        });
        await expect(
            canvas.getByRole('button', { name: 'Hide the toolbar' }),
        ).toHaveAttribute('aria-pressed', 'true');
    },
    render: (args) => {
        const store = memoryStore();
        store.set('editor.toolbar', true, null);
        return (
            <StorageContext.Provider value={store}>
                <Harness {...args} />
            </StorageContext.Provider>
        );
    },
};

/** Read only: no switch and no toolbar, whatever was chosen. */
export const ReadOnlyHasNoToolbar: Story = {
    args: { readOnly: true, value: paragraphDoc('Fixed text') },
    play: async function ({ canvas }) {
        await expect(canvas.queryByRole('toolbar')).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: /toolbar/ }),
        ).toBeNull();
    },
    render: (args) => {
        const store = memoryStore();
        store.set('editor.toolbar', true, null);
        return (
            <StorageContext.Provider value={store}>
                <RichTextEditor {...args} />
            </StorageContext.Provider>
        );
    },
};

/**
 * A 1×1 transparent PNG.
 */
const PNG_BYTES = Uint8Array.from(
    atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    ),
    (c) => c.charCodeAt(0),
);

const pngFile = (name: string) =>
    new File([PNG_BYTES], name, { type: 'image/png' });

const uploaded = (file: File): IRichTextEditorUploadedFile => {
    const image = file.type.startsWith('image/');
    return {
        height: image ? 1 : null,
        id: `file-${file.name}`,
        mimeType: file.type,
        name: file.name,
        size: file.size,
        width: image ? 1 : null,
    };
};

const fakeFiles = (
    upload?: IRichTextEditorFiles['upload'],
): IRichTextEditorFiles => ({
    download: fn(async () => new Blob([PNG_BYTES], { type: 'image/png' })),
    upload: fn(
        upload ??
            (async (file: File, onProgress: (ratio: number) => void) => {
                onProgress(1);
                return uploaded(file);
            }),
    ),
});

const dropFiles = (target: Element, files: File[]) => {
    const dataTransfer = new DataTransfer();
    files.forEach((file) => dataTransfer.items.add(file));
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(
        new DragEvent('drop', {
            bubbles: true,
            cancelable: true,
            clientX: rect.left + 8,
            clientY: rect.top + 8,
            dataTransfer,
        }),
    );
};

const findNode = (
    doc: RichTextEditorValue | undefined,
    type: string,
): RichTextEditorValue | undefined =>
    doc?.content?.find((n) => n.type === type);

const lastDoc = (onChange: IRichTextEditorProps['onChange']) => {
    const calls = (onChange as ReturnType<typeof fn>).mock.calls;
    return calls.at(-1)?.[0] as RichTextEditorValue | undefined;
};

export const SlashMenuNeedsFiles: Story = {
    args: { files: false },
    play: async function ({ canvasElement }) {
        const items = await openSlashMenu(canvasElement);
        await expect(items).not.toContain('File or image');
        await expect(items).toContain('Heading 1');
    },
    render: (args) => <Harness {...args} />,
};

export const DropImageInsertsImage: Story = {
    args: { files: fakeFiles(), onUploadingChange: fn() },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap');
        await expect(editable).not.toBeNull();

        dropFiles(editable!, [pngFile('photo.png')]);

        await waitFor(() => {
            const image = canvasElement.querySelector(
                '[data-slot="rich-text-editor-image"] img',
            );
            expect(image).toHaveAttribute(
                'src',
                expect.stringMatching(/^blob:/),
            );
        });
        await expect(args.files && args.files.upload).toHaveBeenCalledTimes(1);

        const image = findNode(lastDoc(args.onChange), 'image');
        await expect(image?.attrs).toMatchObject({
            'busypeople.file': 'file-photo.png',
            height: 1,
            width: 1,
        });
        await expect(image?.attrs?.['busypeople.id']).toEqual(
            expect.any(String),
        );

        await waitFor(() => {
            expect(args.onUploadingChange).toHaveBeenLastCalledWith(false);
        });
        await expect(args.onUploadingChange).toHaveBeenCalledWith(true);
    },
    render: (args) => <Harness {...args} />,
};

export const DropFileInsertsAttachment: Story = {
    args: { files: fakeFiles() },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap');

        dropFiles(editable!, [
            new File(['hello'], 'notes.txt', { type: 'text/plain' }),
        ]);

        await waitFor(() => {
            const attachment = canvasElement.querySelector(
                '[data-slot="rich-text-editor-attachment"]',
            );
            expect(attachment).toHaveTextContent('notes.txt');
            expect(attachment).toHaveTextContent('5 B');
        });

        const attachment = findNode(lastDoc(args.onChange), 'attachment');
        await expect(attachment?.attrs).toMatchObject({
            'busypeople.file': 'file-notes.txt',
            mimeType: 'text/plain',
            name: 'notes.txt',
            size: 5,
        });
        await expect(findNode(lastDoc(args.onChange), 'image')).toBeUndefined();
    },
    render: (args) => <Harness {...args} />,
};

let finishPendingUpload: (() => void) | undefined;

export const UploadShowsPlaceholderUntilReady: Story = {
    args: {
        files: fakeFiles(
            (file) =>
                new Promise((resolve) => {
                    finishPendingUpload = () => resolve(uploaded(file));
                }),
        ),
    },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap');

        dropFiles(editable!, [pngFile('pending.png')]);

        await waitFor(() => {
            expect(
                canvasElement.querySelector(
                    '[data-slot="rich-text-editor-upload"]',
                ),
            ).toHaveTextContent('Uploading pending.png…');
        });
        // Nothing reaches the document before the file is ready.
        await expect(findNode(lastDoc(args.onChange), 'image')).toBeUndefined();

        finishPendingUpload?.();

        await waitFor(() => {
            expect(
                canvasElement.querySelector(
                    '[data-slot="rich-text-editor-upload"]',
                ),
            ).toBeNull();
            expect(findNode(lastDoc(args.onChange), 'image')).toBeDefined();
        });
    },
    render: (args) => <Harness {...args} />,
};

export const UploadErrorIsShown: Story = {
    args: {
        files: fakeFiles(() =>
            Promise.reject(new RichTextEditorUploadError('Too large')),
        ),
    },
    play: async function ({ args, canvas, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap');

        dropFiles(editable!, [pngFile('huge.png')]);

        await waitFor(() => {
            expect(
                canvas.getByText('Could not upload huge.png: Too large'),
            ).toBeInTheDocument();
        });
        await expect(
            canvasElement.querySelector(
                '[data-slot="rich-text-editor-upload"]',
            ),
        ).toBeNull();
        await expect(findNode(lastDoc(args.onChange), 'image')).toBeUndefined();

        await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }));

        await expect(
            canvas.queryByText('Could not upload huge.png: Too large'),
        ).toBeNull();
    },
    render: (args) => <Harness {...args} />,
};

export const SlashMenuPicksFiles: Story = {
    args: { files: fakeFiles() },
    play: async function ({ args, canvasElement }) {
        const items = await openSlashMenu(canvasElement);
        await expect(items).toContain('File or image');

        const input = canvasElement.querySelector(
            '[data-slot="rich-text-editor-file-input"]',
        ) as HTMLInputElement;
        await userEvent.upload(input, pngFile('picked.png'));

        await waitFor(() => {
            expect(
                findNode(lastDoc(args.onChange), 'image')?.attrs,
            ).toMatchObject({ 'busypeople.file': 'file-picked.png' });
        });
    },
    render: (args) => <Harness {...args} />,
};

export const ReadOnlyIgnoresDrop: Story = {
    args: { files: fakeFiles(), readOnly: true },
    play: async function ({ args, canvasElement }) {
        const editable = canvasElement.querySelector('.tiptap');

        dropFiles(editable!, [pngFile('ignored.png')]);

        await expect(args.files && args.files.upload).not.toHaveBeenCalled();
        await expect(
            canvasElement.querySelector(
                '[data-slot="rich-text-editor-upload"]',
            ),
        ).toBeNull();
    },
};

export const RendersStoredFiles: Story = {
    args: {
        files: fakeFiles(),
        readOnly: true,
        value: {
            content: [
                {
                    attrs: {
                        alt: 'Stored image',
                        'busypeople.file': 'stored-image',
                        height: 1,
                        width: 1,
                    },
                    type: 'image',
                },
                {
                    attrs: {
                        'busypeople.file': 'stored-file',
                        mimeType: 'application/pdf',
                        name: 'report.pdf',
                        size: 2048,
                    },
                    type: 'attachment',
                },
            ],
            type: 'doc',
        },
    },
    play: async function ({ args, canvas }) {
        await expect(
            canvas.queryByRole('button', { name: 'Resize image' }),
        ).toBeNull();
        await waitFor(() => {
            expect(canvas.getByAltText('Stored image')).toHaveAttribute(
                'src',
                expect.stringMatching(/^blob:/),
            );
        });
        await expect(args.files && args.files.download).toHaveBeenCalledWith(
            'stored-image',
        );
        await expect(canvas.getByText('report.pdf')).toBeInTheDocument();
        await expect(canvas.getByText('2.0 KB')).toBeInTheDocument();

        await userEvent.click(canvas.getByRole('button', { name: 'Download' }));

        await waitFor(() => {
            expect(args.files && args.files.download).toHaveBeenCalledWith(
                'stored-file',
            );
        });
    },
};

const attachmentDoc: RichTextEditorValue = {
    content: [
        {
            attrs: {
                'busypeople.file': 'stored-notes',
                mimeType: 'text/plain',
                name: 'notes.txt',
                size: 5,
            },
            type: 'attachment',
        },
    ],
    type: 'doc',
};

/** A click on a file's card opens it in the viewer. */
export const ViewsFile: Story = {
    args: { files: fakeFiles(), readOnly: true, value: attachmentDoc },
    play: async function ({ args, canvas, canvasElement }) {
        const card = await canvas.findByRole('button', {
            name: 'Open notes.txt',
        });
        await expect(args.files && args.files.download).not.toHaveBeenCalled();
        await userEvent.click(card);
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'notes.txt' });
        await waitFor(() =>
            expect(args.files && args.files.download).toHaveBeenCalledWith(
                'stored-notes',
            ),
        );
        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        await waitFor(() => expect(card).toHaveFocus());
    },
};

/** While editing, a click selects the card, and a button opens the file. */
export const ViewsFileWhileEditing: Story = {
    args: { files: fakeFiles(), value: attachmentDoc },
    play: async function ({ args, canvas, canvasElement }) {
        await userEvent.click(await canvas.findByText('notes.txt'));
        const body = within(canvasElement.ownerDocument.body);
        await expect(body.queryByRole('dialog')).toBeNull();
        const open = canvas.getByRole('button', { name: 'Open notes.txt' });
        await userEvent.click(open);
        const dialog = await body.findByRole('dialog', { name: 'notes.txt' });
        // The viewer's keys aren't the editor's.
        await userEvent.keyboard('x{Backspace}{Escape}');
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        await expect(canvas.getByText('notes.txt')).toBeVisible();
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

/**
 * Files the user can't read, or deleted: placeholders, never loaded nor
 * downloaded.
 */
export const HidesUnavailableFiles: Story = {
    args: {
        files: fakeFiles(),
        readOnly: true,
        value: {
            content: [
                {
                    attrs: {
                        alt: 'Secret image',
                        'busypeople.file': 'secret-image',
                        height: 1,
                        width: 1,
                    },
                    type: 'image',
                },
                {
                    attrs: {
                        'busypeople.file': 'gone-file',
                        mimeType: 'application/pdf',
                        name: 'report.pdf',
                        size: 2048,
                    },
                    type: 'attachment',
                },
            ],
            type: 'doc',
        },
    },
    decorators: [
        (Story) => (
            <ReferencesContext.Provider
                value={{
                    ...referencesDefault,
                    active: true,
                    get: ((kind: string, id: string) =>
                        kind !== 'file'
                            ? undefined
                            : id === 'secret-image'
                              ? { restricted: true }
                              : {
                                    deleted: true,
                                }) as typeof referencesDefault.get,
                }}
            >
                <Story />
            </ReferencesContext.Provider>
        ),
    ],
    play: async function ({ args, canvas }) {
        await expect(
            canvas.getByText("You can't see this image"),
        ).toBeInTheDocument();
        await expect(canvas.queryByAltText('Secret image')).toBeNull();
        await expect(canvas.getByText('File deleted')).toBeInTheDocument();
        await expect(
            canvas.getByRole('button', { name: 'Download' }),
        ).toBeDisabled();
        await expect(args.files && args.files.download).not.toHaveBeenCalled();
    },
};

const imageDoc = (
    attrs: Record<string, unknown> = {},
): RichTextEditorValue => ({
    content: [
        {
            attrs: {
                alt: 'Resizable',
                'busypeople.file': 'resizable-image',
                height: 200,
                width: 400,
                ...attrs,
            },
            type: 'image',
        },
    ],
    type: 'doc',
});

export const ResizeImageWithKeyboard: Story = {
    args: { files: fakeFiles() },
    play: async function ({ args, canvas }) {
        const handle = canvas.getByRole('button', { name: 'Resize image' });

        await expect(getComputedStyle(handle).cursor).toBe('pointer');
        await expect(handle.querySelector('svg')).toBeInTheDocument();

        handle.focus();
        await userEvent.keyboard('{ArrowLeft}');

        await waitFor(() => {
            expect(
                findNode(lastDoc(args.onChange), 'image')?.attrs,
            ).toMatchObject({
                'busypeople.file': 'resizable-image',
                displayWidth: 384,
                height: 200,
                width: 400,
            });
        });

        // Images are never upscaled: back to the original width.
        await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');

        await waitFor(() => {
            expect(
                findNode(lastDoc(args.onChange), 'image')?.attrs?.displayWidth,
            ).toBeNull();
        });
    },
    render: (args) => <Harness {...args} initialValue={imageDoc()} />,
};

export const ResizeImageByDragging: Story = {
    args: { files: fakeFiles() },
    play: async function ({ args, canvas }) {
        const handle = canvas.getByRole('button', { name: 'Resize image' });
        const rect = handle.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const pointer = { bubbles: true, clientY: y, pointerId: 1 };

        handle.dispatchEvent(
            new PointerEvent('pointerdown', { ...pointer, clientX: x }),
        );
        handle.dispatchEvent(
            new PointerEvent('pointermove', { ...pointer, clientX: x - 100 }),
        );

        await waitFor(() => {
            expect(canvas.getByText('300 px')).toBeInTheDocument();
        });

        handle.dispatchEvent(
            new PointerEvent('pointerup', { ...pointer, clientX: x - 100 }),
        );

        await waitFor(() => {
            expect(
                findNode(lastDoc(args.onChange), 'image')?.attrs,
            ).toMatchObject({ displayWidth: 300, width: 400 });
        });
        await expect(canvas.queryByText('300 px')).toBeNull();
        // The size settles a frame later, even without animations.
        await waitFor(() =>
            expect(canvas.getByAltText('Resizable').parentElement).toHaveStyle({
                width: '300px',
            }),
        );
    },
    render: (args) => <Harness {...args} initialValue={imageDoc()} />,
};

export const DoubleClickRestoresImageSize: Story = {
    args: { files: fakeFiles() },
    play: async function ({ args, canvas }) {
        await expect(
            canvas.getByAltText('Resizable').parentElement,
        ).toHaveStyle({ width: '120px' });

        await userEvent.dblClick(
            canvas.getByRole('button', { name: 'Resize image' }),
        );

        await waitFor(() => {
            expect(
                findNode(lastDoc(args.onChange), 'image')?.attrs?.displayWidth,
            ).toBeNull();
        });
    },
    render: (args) => (
        <Harness {...args} initialValue={imageDoc({ displayWidth: 120 })} />
    ),
};

export const ResizeHandleAppearsWhenEditable: Story = {
    args: { files: fakeFiles() },
    play: async function ({ canvas }) {
        await expect(
            canvas.queryByRole('button', { name: 'Resize image' }),
        ).toBeNull();
        await userEvent.click(canvas.getByRole('button', { name: 'Toggle' }));
        await waitFor(() => {
            expect(
                canvas.getByRole('button', { name: 'Resize image' }),
            ).toBeInTheDocument();
        });
    },
    render: (args) => {
        const Toggle = () => {
            const [readOnly, setReadOnly] = useState(true);
            return (
                <div>
                    <button type="button" onClick={() => setReadOnly(false)}>
                        Toggle
                    </button>
                    <Harness
                        {...args}
                        initialValue={imageDoc()}
                        readOnly={readOnly}
                    />
                </div>
            );
        };
        return <Toggle />;
    },
};

export const ResizedImageOpensFullSize: Story = {
    args: {
        files: fakeFiles(),
        readOnly: true,
        value: imageDoc({ displayWidth: 120 }),
    },
    play: async function ({ canvas, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);

        await userEvent.click(
            await canvas.findByRole('button', { name: 'View full size' }),
        );

        const dialog = await body.findByRole('dialog', { name: 'Resizable' });
        const image = within(dialog).getByAltText('Resizable');
        await expect(image).toHaveAttribute('width', '400');
        await expect(image).toHaveAttribute(
            'src',
            expect.stringMatching(/^blob:/),
        );

        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Close' }),
        );

        await waitFor(() => {
            expect(body.queryByRole('dialog')).toBeNull();
        });
    },
};

export const FullSizeImageIsNotClickable: Story = {
    args: { files: fakeFiles(), readOnly: true, value: imageDoc() },
    play: async function ({ canvas }) {
        await waitFor(() => {
            expect(canvas.getByAltText('Resizable')).toHaveAttribute(
                'src',
                expect.stringMatching(/^blob:/),
            );
        });
        await expect(
            canvas.queryByRole('button', { name: 'View full size' }),
        ).toBeNull();
        await expect(
            canvas.queryByRole('button', { name: 'Expand the image' }),
        ).toBeNull();
    },
};

/**
 * While editing, a click on the image selects it: its expand button opens
 * it full size.
 */
export const EditedImageExpands: Story = {
    args: { files: fakeFiles() },
    play: async function ({ canvas, canvasElement }) {
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            expect(canvas.getByAltText('Resizable')).toHaveAttribute(
                'src',
                expect.stringMatching(/^blob:/),
            );
        });
        await expect(
            canvas.queryByRole('button', { name: 'View full size' }),
        ).toBeNull();

        const expand = canvas.getByRole('button', { name: 'Expand the image' });
        // Its tooltip, on hover.
        await userEvent.hover(expand);
        await expect(await body.findByRole('tooltip')).toHaveTextContent(
            'Expand the image',
        );
        await userEvent.click(expand);
        const dialog = await body.findByRole('dialog', { name: 'Resizable' });
        await expect(within(dialog).getByAltText('Resizable')).toHaveAttribute(
            'width',
            '400',
        );
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Close' }),
        );
        await waitFor(() => {
            expect(body.queryByRole('dialog')).toBeNull();
        });
    },
    render: (args) => (
        <Harness {...args} initialValue={imageDoc({ displayWidth: 120 })} />
    ),
};

/**
 * A file dropped in a callout goes in the callout: files go anywhere
 * blocks go, not only at the top level.
 */
export const UploadGoesInNestedBlock: Story = {
    args: { files: fakeFiles() },
    play: async function ({ args, canvasElement }) {
        const inside = await waitFor(() => {
            const found = canvasElement.querySelector(
                '[data-callout] p',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            return found!;
        });
        dropFiles(inside, [pngFile('nested.png')]);

        await waitFor(() => {
            const callout = lastDoc(args.onChange)?.content?.[0];
            expect(callout?.type).toBe('callout');
            expect(callout?.content?.map((n) => n.type)).toEqual([
                'paragraph',
                'image',
            ]);
        });
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={{
                content: [
                    {
                        attrs: { emoji: null, variant: 'info' },
                        content: [
                            {
                                content: [{ text: 'Inside', type: 'text' }],
                                type: 'paragraph',
                            },
                        ],
                        type: 'callout',
                    },
                    { type: 'paragraph' },
                ],
                type: 'doc',
            }}
        />
    ),
};

/**
 * The small Markdown switch, top right: the content as Markdown, read-only,
 * then the editor back, its content kept. Read-only editors have it too.
 */
export const ShowsAsMarkdown: Story = {
    play: async function ({ canvas, canvasElement }) {
        const switchButton = canvas.getByRole('button', {
            name: 'Show as Markdown',
        });
        await userEvent.click(switchButton);

        const view = await waitFor(() => {
            const found = canvasElement.querySelector(
                '[data-slot="markdown-view"] pre',
            );
            expect(found).not.toBeNull();
            return found!;
        });
        await expect(view).toHaveTextContent('# Plan Ship **now**');
        await expect(
            canvasElement.querySelector('.tiptap')?.closest('.hidden'),
        ).not.toBeNull();
        // No toolbar switch meanwhile.
        await expect(
            canvas.queryByRole('button', { name: 'Show the toolbar' }),
        ).toBeNull();

        await userEvent.click(
            canvas.getByRole('button', { name: 'Back to the text' }),
        );
        await waitFor(() =>
            expect(
                canvasElement.querySelector('[data-slot="markdown-view"]'),
            ).toBeNull(),
        );
        await expect(canvasElement.querySelector('.tiptap')).toHaveTextContent(
            'Ship now',
        );
    },
    render: (args) => (
        <Harness
            {...args}
            files={false}
            initialValue={{
                content: [
                    {
                        attrs: { level: 1 },
                        content: [{ text: 'Plan', type: 'text' }],
                        type: 'heading',
                    },
                    {
                        content: [
                            { text: 'Ship ', type: 'text' },
                            {
                                marks: [{ type: 'bold' }],
                                text: 'now',
                                type: 'text',
                            },
                        ],
                        type: 'paragraph',
                    },
                ],
                type: 'doc',
            }}
        />
    ),
};

/** Read-only, the Markdown switch is there; the toolbar one isn't. */
export const ReadOnlyHasMarkdownSwitch: Story = {
    args: { readOnly: true, value: paragraphDoc('Read me') },
    play: async function ({ canvas }) {
        await expect(
            canvas.getByRole('button', { name: 'Show as Markdown' }),
        ).toBeInTheDocument();
        await expect(
            canvas.queryByRole('button', { name: 'Show the toolbar' }),
        ).toBeNull();
    },
};

const startThread = fn();
const openThread = fn();

/**
 * On a page, "Comment" over selected text opens a thread on it; the thread
 * marks the text, and a click on it shows the thread.
 */
export const CommentOnSelectedText: Story = {
    args: { profile: 'page' },
    play: async ({ args, canvas, canvasElement }) => {
        startThread.mockClear();
        openThread.mockClear();
        const editable = canvas.getByRole('textbox');
        await selectLine(editable);
        const toolbar = await selectionToolbar(canvasElement);
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Comment' }),
        );
        await waitFor(() => expect(startThread).toHaveBeenCalledOnce());
        const anchor = startThread.mock.calls[0][0] as {
            apply: (thread: string) => void;
            block: null | string;
            quote: string;
        };
        await expect(anchor.quote).toBe('Some text');
        anchor.apply('t1');
        await waitFor(() =>
            expect(
                JSON.stringify(
                    (args.onChange as ReturnType<typeof fn>).mock.calls.at(
                        -1,
                    )?.[0],
                ),
            ).toContain('"thread":"t1"'),
        );
        const marked = await waitFor(() => {
            const el = canvasElement.querySelector(
                '[data-comment-thread="t1"]',
            );
            expect(el).not.toBeNull();
            return el as HTMLElement;
        });
        await userEvent.click(marked);
        await waitFor(() => expect(openThread).toHaveBeenCalledWith('t1'));
    },
    render: (args) => (
        <Harness
            {...args}
            comments={{
                active: null,
                onOpen: openThread,
                onStart: startThread,
                open: new Set(['t1']),
            }}
            initialValue={paragraphDoc('Some text')}
        />
    ),
};

const startCommenterThread = fn();

/**
 * A commenter: typing changes nothing, but selected text is commented
 * (only "Comment" over it), and the thread's mark goes in.
 */
export const CommentOnly: Story = {
    args: { profile: 'page' },
    play: async ({ args, canvas, canvasElement }) => {
        startCommenterThread.mockClear();
        (args.onChange as ReturnType<typeof fn>).mockClear();
        const editable = canvas.getByRole('textbox');
        await userEvent.click(editable);
        await userEvent.keyboard('Nope');
        await expect(editable).toHaveTextContent('Some text');
        await expect(editable).not.toHaveTextContent('Nope');

        await selectLine(editable);
        const toolbar = await selectionToolbar(canvasElement);
        // No formatting for a commenter.
        await expect(
            within(toolbar).queryByRole('button', { name: 'Bold' }),
        ).toBeNull();
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Comment' }),
        );
        await waitFor(() =>
            expect(startCommenterThread).toHaveBeenCalledOnce(),
        );
        const anchor = startCommenterThread.mock.calls[0][0] as {
            apply: (thread: string) => void;
        };
        anchor.apply('t2');
        await waitFor(() =>
            expect(
                canvasElement.querySelector('[data-comment-thread="t2"]'),
            ).not.toBeNull(),
        );
        await expect(editable).toHaveTextContent('Some text');
    },
    render: (args) => (
        <Harness
            {...args}
            commentOnly
            comments={{
                active: null,
                onOpen: fn(),
                onStart: startCommenterThread,
                open: new Set(['t2']),
            }}
            initialValue={paragraphDoc('Some text')}
            readOnly
        />
    ),
};

const openBlockThread = fn();

/**
 * A thread on a whole block: the block is outlined with a badge, found
 * under an older id it had, and the badge opens the thread.
 */
export const CommentedBlock: Story = {
    args: { profile: 'page' },
    play: async ({ canvasElement }) => {
        openBlockThread.mockClear();
        const badge = await waitFor(() => {
            const found = canvasElement.querySelector(
                '[data-slot="comment-block-badge"]',
            );
            expect(found).not.toBeNull();
            return found as HTMLElement;
        });
        await userEvent.click(badge);
        await waitFor(() => expect(openBlockThread).toHaveBeenCalledWith('t3'));
    },
    render: (args) => (
        <Harness
            {...args}
            comments={{
                active: null,
                // The editor holds the block's older id.
                blocks: new Map([['old-id', ['t3']]]),
                onOpen: openBlockThread,
                open: new Set(['t3']),
            }}
            initialValue={{
                content: [
                    {
                        attrs: { 'busypeople.id': 'old-id' },
                        content: [{ text: 'A block', type: 'text' }],
                        type: 'paragraph',
                    },
                ],
                type: 'doc',
            }}
            readOnly
        />
    ),
};
