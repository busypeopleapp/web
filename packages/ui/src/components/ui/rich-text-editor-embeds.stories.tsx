import { type ComponentType, type ReactNode, useState } from 'react';

import type { DocumentsApi } from '@busypeople/server/client/api';
import {
    type IRichTextEditorProps,
    RichTextEditor,
    type RichTextEditorValue,
} from '@busypeople/ui/components/rich-text-editor';
import APIContext from '@busypeople/ui/hooks/api/context';
import apiDefault from '@busypeople/ui/hooks/api/default';
import ReferencesContext from '@busypeople/ui/hooks/references/context';
import referencesDefault from '@busypeople/ui/hooks/references/default';
import WorkspaceContext, {
    type Workspace,
} from '@busypeople/ui/hooks/workspace/context';
import { cn } from '@busypeople/ui/lib/utils';

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

/** What the references say of the quoted message and the event. */
const RESOLVED: Record<string, Record<string, object>> = {
    document: {
        p1: { name: 'Roadmap', profile: 'page' },
        p2: { deleted: true },
        p3: { restricted: true },
        p4: { name: 'Old notes', profile: 'page', trashed: true },
    },
    event: {
        e1: {
            calendar: 'c1',
            location: 'Room 4',
            start: '2026-12-03T14:00:00Z',
            title: 'Quarterly review',
        },
        e2: {
            cancelled: true,
            start: '2026-12-04T09:00:00Z',
            title: 'Standup',
        },
    },
    group: { g1: { name: 'Design' } },
    member: { u1: { first_name: 'Ada' } },
    message: {
        m1: {
            author: 'u1',
            body: 'Ship it on Friday.',
            chat: {
                id: 'c1',
                kind: 'channel',
                name: 'general',
                visibility: 'public',
            },
            created_at: '2026-11-28T10:00:00Z',
        },
        m2: { restricted: true },
        // As the server answers a private chat's message: that only.
        m3: { private: true },
    },
    task: {
        t1: {
            due_date: '2026-12-24T00:00:00+01:00',
            name: 'Ship',
            number: 1,
        },
    },
};

const Link = ({
    children,
    className,
    href,
}: {
    children: ReactNode;
    className?: string;
    href: string;
}) => (
    <a className={className} href={href} onClick={(e) => e.preventDefault()}>
        {children}
    </a>
);

const withReferences = (Story: ComponentType) => (
    <ReferencesContext.Provider
        value={{
            ...referencesDefault,
            active: true,
            get: ((kind: string, id: string) =>
                RESOLVED[kind]?.[id]) as typeof referencesDefault.get,
            href: ((kind: string, id: string) =>
                kind === 'message'
                    ? `/chats/c1?message=${id}`
                    : kind === 'event'
                      ? `/calendar/c1/events/${id}`
                      : kind === 'document'
                        ? `/docs/${id}`
                        : null) as typeof referencesDefault.href,
            linkComponent: Link,
        }}
    >
        <div className={cn('w-160')}>
            <Story />
        </div>
    </ReferencesContext.Provider>
);

const meta: Meta<typeof RichTextEditor> = {
    args: { files: false, onChange: fn(), profile: 'page', value: null },
    component: RichTextEditor,
    decorators: [withReferences],
    title: 'UI/RichTextEditor/Embeds',
};

export default meta;
type Story = StoryObj<typeof RichTextEditor>;

const doc = (...content: object[]): RichTextEditorValue =>
    ({ content, type: 'doc' }) as RichTextEditorValue;

const Harness = ({
    initialValue = null,
    onChange,
    ...rest
}: Omit<IRichTextEditorProps, 'onChange' | 'value'> & {
    initialValue?: null | RichTextEditorValue;
    onChange?: IRichTextEditorProps['onChange'];
}) => {
    const [value, setValue] = useState(initialValue);
    return (
        <RichTextEditor
            {...rest}
            value={value}
            onChange={(next) => {
                setValue(next);
                onChange?.(next);
            }}
        />
    );
};

const slot = (canvasElement: HTMLElement, name: string) =>
    canvasElement.querySelector(`[data-slot="${name}"]`) as HTMLElement;

/** Formulas drawn with KaTeX: on their own line, and inside text. */
export const MathFormulas: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(() =>
            expect(
                slot(
                    canvasElement,
                    'rich-text-editor-math-block',
                ).querySelector('.katex-display'),
            ).not.toBeNull(),
        );
        await waitFor(() =>
            expect(
                slot(
                    canvasElement,
                    'rich-text-editor-math-inline',
                ).querySelector('.katex'),
            ).not.toBeNull(),
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                { attrs: { latex: '\\frac{a}{b}' }, type: 'mathBlock' },
                {
                    content: [
                        { text: 'Area: ', type: 'text' },
                        { attrs: { latex: '\\pi r^2' }, type: 'mathInline' },
                    ],
                    type: 'paragraph',
                },
            )}
            readOnly
        />
    ),
};

/** A Mermaid diagram drawn as SVG; a wrong one says why. */
export const MermaidDiagram: Story = {
    play: async ({ canvasElement }) => {
        const diagrams = canvasElement.querySelectorAll(
            '[data-slot="rich-text-editor-diagram"]',
        );
        await waitFor(
            () => expect(diagrams[0].querySelector('svg')).not.toBeNull(),
            { timeout: 10_000 },
        );
        await waitFor(
            () =>
                expect(
                    diagrams[1].querySelector(
                        '[data-slot="rendered-source-error"]',
                    ),
                ).not.toBeNull(),
            { timeout: 10_000 },
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                {
                    attrs: {
                        kind: 'mermaid',
                        source: 'flowchart LR\n  A --> B',
                    },
                    type: 'diagram',
                },
                {
                    attrs: { kind: 'mermaid', source: 'not a diagram' },
                    type: 'diagram',
                },
            )}
            readOnly
        />
    ),
};

/**
 * A diagram opened on its own, as large as the window, from its button:
 * zoomed and moved with its buttons, the keys and the wheel.
 */
export const ExpandsADiagram: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Expand the diagram' }),
        );
        const dialog = await screen.findByRole('dialog', { name: 'Flow' });
        await waitFor(
            () => expect(dialog.querySelector('svg')).not.toBeNull(),
            { timeout: 10_000 },
        );
        const zoom = within(dialog).getByText('100%');
        // No second expand button inside.
        await expect(
            within(dialog).queryByRole('button', {
                name: 'Expand the diagram',
            }),
        ).not.toBeInTheDocument();
        const drawing = dialog.querySelector<HTMLElement>(
            '[data-slot="diagram-canvas"] > div',
        );

        // Its buttons.
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Zoom in' }),
        );
        await expect(zoom).toHaveTextContent('125%');
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'Fit to the window' }),
        );
        await expect(zoom).toHaveTextContent('100%');

        // Its keys, the drawing focused.
        dialog
            .querySelector<HTMLElement>('[data-slot="diagram-canvas"]')
            ?.focus();
        await userEvent.keyboard('-');
        await expect(zoom).toHaveTextContent('80%');
        await userEvent.keyboard('0{ArrowRight}');
        // As the engine writes it: WebKit leaves out a 0 y.
        await expect([
            'translate(-60px, 0px) scale(1)',
            'translate(-60px) scale(1)',
        ]).toContain(drawing?.style.transform);

        // The wheel, up: zoomed in.
        dialog.querySelector('[data-slot="diagram-canvas"]')?.dispatchEvent(
            new WheelEvent('wheel', {
                bubbles: true,
                cancelable: true,
                clientX: 10,
                clientY: 10,
                deltaY: -200,
            }),
        );
        await waitFor(() => expect(zoom).toHaveTextContent('149%'));

        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc({
                attrs: {
                    kind: 'mermaid',
                    source: 'flowchart LR\n  A --> B',
                    title: 'Flow',
                },
                type: 'diagram',
            })}
            readOnly
        />
    ),
};

/**
 * Several diagrams drawn at the same time (a page opening, co-editors'
 * changes): each is drawn, none fails for another's.
 */
export const ManyDiagramsAtOnce: Story = {
    play: async ({ canvasElement }) => {
        await waitFor(
            () => {
                const diagrams = canvasElement.querySelectorAll(
                    '[data-slot="rich-text-editor-diagram"]',
                );
                expect(diagrams).toHaveLength(5);
                for (const diagram of diagrams) {
                    expect(diagram.querySelector('svg')).not.toBeNull();
                }
            },
            { timeout: 15_000 },
        );
        await expect(
            canvasElement.querySelector('[data-slot="rendered-source-error"]'),
        ).toBeNull();
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                ...['A', 'B', 'C', 'D', 'E'].map((name) => ({
                    attrs: {
                        kind: 'mermaid',
                        source: `flowchart LR\n  ${name} --> ${name}2`,
                    },
                    type: 'diagram',
                })),
            )}
            readOnly
        />
    ),
};

/** The page's headings, down to the level picked. */
export const TableOfContents: Story = {
    play: async ({ canvasElement }) => {
        const toc = within(slot(canvasElement, 'rich-text-editor-toc'));
        await expect(toc.getByRole('button', { name: 'Goals' })).toBeVisible();
        await expect(
            toc.getByRole('button', { name: 'Details' }),
        ).toBeVisible();
        await userEvent.selectOptions(toc.getByRole('combobox'), '1');
        await waitFor(() =>
            expect(toc.queryByRole('button', { name: 'Details' })).toBeNull(),
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                { attrs: { maxLevel: 3 }, type: 'tableOfContents' },
                {
                    attrs: { level: 1 },
                    content: [{ text: 'Goals', type: 'text' }],
                    type: 'heading',
                },
                {
                    attrs: { level: 2 },
                    content: [{ text: 'Details', type: 'text' }],
                    type: 'heading',
                },
            )}
        />
    ),
};

/** A quoted message: who, where, its text, a link; a hidden one said so. */
export const MessageQuotes: Story = {
    play: async ({ canvasElement }) => {
        const [shown, hidden, secret] =
            canvasElement.querySelectorAll<HTMLElement>(
                '[data-slot="rich-text-editor-message-quote"]',
            );
        await expect(
            within(shown).getByText('Ship it on Friday.'),
        ).toBeVisible();
        await expect(within(shown).getByText(/Ada · general/)).toBeVisible();
        await expect(
            within(shown).getByRole('link', { name: 'Open in the chat' }),
        ).toHaveAttribute('href', '/chats/c1?message=m1');
        await expect(
            within(hidden).getByText("A message you can't see."),
        ).toBeVisible();
        // A private chat's: said so, nothing of it shown.
        await expect(
            within(secret).getByText('Message from a private chat, not shown'),
        ).toBeVisible();
        await expect(within(secret).queryByRole('link')).toBeNull();
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                { attrs: { chat: 'c1', message: 'm1' }, type: 'messageQuote' },
                { attrs: { chat: 'c1', message: 'm2' }, type: 'messageQuote' },
                { attrs: { chat: 'c2', message: 'm3' }, type: 'messageQuote' },
            )}
            readOnly
        />
    ),
};

/** An event card: its title as a link, when, where; a cancelled one said so. */
export const EventCards: Story = {
    play: async ({ canvasElement }) => {
        const [review, standup] = canvasElement.querySelectorAll<HTMLElement>(
            '[data-slot="rich-text-editor-event-card"]',
        );
        await expect(
            within(review).getByRole('link', { name: 'Quarterly review' }),
        ).toHaveAttribute('href', '/calendar/c1/events/e1');
        await expect(within(review).getByText('Room 4')).toBeVisible();
        await expect(within(standup).getByText('Cancelled')).toBeVisible();
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                { attrs: { event: 'e1', occurrence: null }, type: 'eventCard' },
                { attrs: { event: 'e2', occurrence: null }, type: 'eventCard' },
            )}
            readOnly
        />
    ),
};

/**
 * Page links in a task description: a card leading to the page; one gone
 * or not shared with the reader says so, without a link; one in the trash
 * says so too.
 */
export const PageLinks: Story = {
    args: { profile: 'task_description' },
    play: async ({ canvasElement }) => {
        const [open, gone, hidden, trashed] =
            canvasElement.querySelectorAll<HTMLElement>(
                '[data-slot="rich-text-editor-page-link"]',
            );
        await expect(
            within(open).getByRole('link', { name: 'Roadmap' }),
        ).toHaveAttribute('href', '/docs/p1');
        await expect(
            within(gone).getByText('This page was deleted.'),
        ).toBeVisible();
        await expect(within(gone).queryByRole('link')).toBeNull();
        await expect(
            within(hidden).getByText("A page you can't open."),
        ).toBeVisible();
        await expect(within(hidden).queryByRole('link')).toBeNull();
        await expect(within(trashed).getByText('In the trash')).toBeVisible();
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                { attrs: { document: 'p1' }, type: 'pageLink' },
                { attrs: { document: 'p2' }, type: 'pageLink' },
                { attrs: { document: 'p3' }, type: 'pageLink' },
                { attrs: { document: 'p4' }, type: 'pageLink' },
            )}
            readOnly
        />
    ),
};

const searchPages = fn(async () => ({
    data: {
        list: [
            { id: 'p1', name: 'Roadmap', profile: 'page' },
            // A description found too: never offered.
            { id: 'd9', name: 'Roadmap task', profile: 'task_description' },
        ],
    },
}));

/**
 * In a milestone description, the `/` menu links a page: found by its
 * name (pages only), then shown as its card.
 */
export const LinksAPage: Story = {
    args: { profile: 'milestone_description' },
    play: async ({ args, canvasElement }) => {
        searchPages.mockClear();
        await userEvent.click(
            canvasElement.querySelector('.tiptap') as HTMLElement,
        );
        await userEvent.keyboard('/page');
        await waitFor(() =>
            expect(
                canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
                ),
            ).toHaveTextContent('Link to a page'),
        );
        await userEvent.keyboard('{Enter}');
        const dialog = within(await screen.findByRole('dialog'));
        await userEvent.type(
            dialog.getByRole('textbox', { name: 'Search pages' }),
            'road',
        );
        const found = await dialog.findByRole('list', { name: 'Pages found' });
        await expect(
            within(found)
                .getAllByRole('button')
                .map((b) => b.textContent),
        ).toEqual(['Roadmap']);
        await expect(searchPages).toHaveBeenCalledWith(
            'w1',
            'road',
            'items=0-7',
        );
        await userEvent.click(within(found).getByRole('button'));

        await waitFor(() =>
            expect(
                JSON.stringify(
                    (args.onChange as ReturnType<typeof fn>).mock.calls.at(
                        -1,
                    )?.[0],
                ),
            ).toContain('"document":"p1"'),
        );
        await expect(
            within(
                slot(canvasElement, 'rich-text-editor-page-link')!,
            ).getByRole('link', { name: 'Roadmap' }),
        ).toBeVisible();
    },
    render: (args) => (
        <APIContext.Provider
            value={{
                ...apiDefault,
                documents: {
                    documentsSearchGet: searchPages,
                } as unknown as DocumentsApi,
                ready: true,
            }}
        >
            <WorkspaceContext.Provider
                value={{ ready: true, workspace: { id: 'w1' } as Workspace }}
            >
                <Harness {...args} />
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    ),
};

/**
 * The `/` menu inserts a diagram, its source open at once; left without
 * saving, it isn't kept. Saved, its source is in the document.
 */
export const InsertsADiagram: Story = {
    play: async ({ args, canvasElement }) => {
        const editable = canvasElement.querySelector('.tiptap') as HTMLElement;
        const insert = async () => {
            await userEvent.click(editable);
            await userEvent.keyboard('/mermaid');
            await waitFor(() =>
                expect(
                    canvasElement.ownerDocument.querySelector(
                        '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
                    ),
                ).not.toBeNull(),
            );
            await userEvent.keyboard('{Enter}');
            return within(await screen.findByRole('dialog'));
        };

        let dialog = await insert();
        await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        await waitFor(() =>
            expect(slot(canvasElement, 'rich-text-editor-diagram')).toBeNull(),
        );

        dialog = await insert();
        const source = dialog.getByRole('textbox', { name: 'Source' });
        await userEvent.clear(source);
        await userEvent.type(source, 'flowchart TD{enter}  X --> Y');
        await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(
                JSON.stringify(
                    (args.onChange as ReturnType<typeof fn>).mock.calls.at(
                        -1,
                    )?.[0],
                ),
            ).toContain('X --> Y'),
        );
    },
    render: (args) => <Harness {...args} />,
};

/** A page offers the new blocks in its `/` menu. */
export const OffersEmbeds: Story = {
    play: async ({ canvasElement }) => {
        await userEvent.click(
            canvasElement.querySelector('.tiptap') as HTMLElement,
        );
        await userEvent.keyboard('/');
        const menu = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-slash-menu"]',
            );
            expect(found).not.toBeNull();
            return found!;
        });
        const labels = [...menu.querySelectorAll('[role="option"]')].map(
            (o) => o.textContent,
        );
        for (const label of [
            'Diagram (Mermaid)',
            'Math block',
            'Inline math',
            'Table of contents',
            'Chat message',
            'Calendar event',
        ]) {
            await expect(labels).toContain(label);
        }
    },
    render: (args) => <Harness {...args} />,
};

/**
 * The source dialog shows the code, its drawing, or both (the code on
 * top), and can take almost the whole page.
 */
export const SourceDialogViews: Story = {
    play: async ({ canvasElement }) => {
        await userEvent.click(
            canvasElement.querySelector('.tiptap') as HTMLElement,
        );
        await userEvent.keyboard('/math');
        await waitFor(() =>
            expect(
                canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
                ),
            ).not.toBeNull(),
        );
        await userEvent.keyboard('{Enter}');
        const dialog = within(await screen.findByRole('dialog'));
        const preview = () => dialog.queryByRole('figure', { name: 'Preview' });
        // Hidden while only the preview shows: found all the same.
        const code = () =>
            dialog.getByRole('textbox', { hidden: true, name: 'Source' });

        // Both by default, the code first (once the dialog faded in).
        await waitFor(() => expect(code()).toBeVisible());
        await expect(preview()).toBeVisible();
        await expect(
            code().compareDocumentPosition(preview()!) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();

        await userEvent.click(dialog.getByRole('radio', { name: 'Preview' }));
        await expect(code()).not.toBeVisible();
        await expect(preview()).toBeVisible();

        // Zoomed in, then fitted again.
        await userEvent.click(dialog.getByRole('button', { name: 'Zoom in' }));
        await expect(preview()).toHaveAttribute('data-zoom', '1.25');
        await userEvent.click(dialog.getByRole('button', { name: '125 %' }));
        await expect(preview()).toHaveAttribute('data-zoom', '1');

        await userEvent.click(dialog.getByRole('radio', { name: 'Code' }));
        await expect(code()).toBeVisible();
        await expect(preview()).toBeNull();

        const content = screen.getByRole('dialog');
        await userEvent.click(
            dialog.getByRole('button', { name: 'Full screen' }),
        );
        await expect(content).toHaveAttribute('data-full', 'true');
        await userEvent.click(
            dialog.getByRole('button', { name: 'Exit full screen' }),
        );
        await expect(content).not.toHaveAttribute('data-full');
        await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    },
    render: (args) => <Harness {...args} />,
};

/** A block's title above it and its description under it, as a caption. */
export const TitlesAndCaptions: Story = {
    play: async ({ canvasElement }) => {
        const titles = [
            ...canvasElement.querySelectorAll(
                '[data-slot="rich-text-editor-block-title"]',
            ),
        ].map((t) => t.textContent);
        await expect(titles).toEqual(['main.go', 'Flow']);
        const caption = canvasElement.querySelector(
            '[data-slot="rich-text-editor-block-caption"]',
        ) as HTMLElement;
        await expect(caption.textContent).toBe('How it goes\nstep by step');
        await expect(caption).toHaveClass('whitespace-pre-line');
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                {
                    attrs: { language: 'go', title: 'main.go' },
                    content: [{ text: 'package main', type: 'text' }],
                    type: 'codeBlock',
                },
                {
                    attrs: {
                        description: 'How it goes\nstep by step',
                        kind: 'mermaid',
                        source: 'flowchart LR\n  A --> B',
                        title: 'Flow',
                    },
                    type: 'diagram',
                },
            )}
            readOnly
        />
    ),
};

/** Editors set a block's title and description from its controls. */
export const SetsACaption: Story = {
    play: async ({ args, canvasElement }) => {
        const diagram = within(slot(canvasElement, 'rich-text-editor-diagram'));
        await userEvent.click(
            diagram.getByRole('button', { name: 'Title and description' }),
        );
        const dialog = within(await screen.findByRole('dialog'));
        await userEvent.type(
            dialog.getByRole('textbox', { name: 'Title' }),
            'Release flow',
        );
        await userEvent.type(
            dialog.getByRole('textbox', { name: 'Description' }),
            'Line one{enter}Line two',
        );
        await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
            expect(
                canvasElement.querySelector(
                    '[data-slot="rich-text-editor-block-title"]',
                )?.textContent,
            ).toBe('Release flow'),
        );
        const saved = JSON.stringify(
            (args.onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0],
        );
        await expect(saved).toContain('"title":"Release flow"');
        await expect(saved).toContain('"description":"Line one\\nLine two"');
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc({
                attrs: { kind: 'mermaid', source: 'flowchart LR\n  A --> B' },
                type: 'diagram',
            })}
        />
    ),
};

/**
 * While editing, the block under the pointer gets a handle on its left: a
 * grip to drag it, and a button that deletes it.
 */
export const BlockHandleDeletes: Story = {
    play: async ({ args, canvas, canvasElement }) => {
        // A real pointer's position (a simulated hover has none).
        const second = canvas.getByText('Second');
        const rect = second.getBoundingClientRect();
        second.dispatchEvent(
            new MouseEvent('mousemove', {
                bubbles: true,
                clientX: rect.left + 5,
                clientY: rect.top + rect.height / 2,
            }),
        );
        const handle = await waitFor(() => {
            const found = canvasElement.querySelector(
                '[data-slot="rich-text-editor-block-handle"]',
            );
            expect(found).not.toBeNull();
            return within(found as HTMLElement);
        });
        await expect(
            handle.getByRole('img', { name: 'Drag to move the block' }),
        ).toHaveAttribute('draggable', 'true');
        await userEvent.click(
            handle.getByRole('button', { name: 'Delete the block' }),
        );
        await waitFor(() => {
            const saved = JSON.stringify(
                (args.onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0],
            );
            expect(saved).toContain('First');
            expect(saved).not.toContain('Second');
        });
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                {
                    content: [{ text: 'First', type: 'text' }],
                    type: 'paragraph',
                },
                {
                    content: [{ text: 'Second', type: 'text' }],
                    type: 'paragraph',
                },
            )}
        />
    ),
};

const paragraph = (...content: object[]) => ({ content, type: 'paragraph' });

/** A date in the text: its day and time, a bell when it reminds. */
export const DateChips: Story = {
    play: async ({ canvasElement }) => {
        const chips = [
            ...canvasElement.querySelectorAll<HTMLElement>(
                '[data-slot="rich-text-editor-date"]',
            ),
        ];
        await expect(chips.map((c) => c.textContent)).toEqual([
            'Dec 1, 2026',
            'Dec 2, 2026 09:30',
        ]);
        await expect(chips[1]).toHaveAttribute('data-remind', 'true');
        // What the links to a date look for.
        await expect(chips[1].closest('[data-mention-remind]')).toHaveAttribute(
            'data-mention-time',
            '09:30',
        );
        await expect(
            chips[0].closest('[data-mention-date="2026-12-01"]'),
        ).not.toHaveAttribute('data-mention-time');
        await expect(
            within(chips[1]).getByRole('img', { name: 'Date with a reminder' }),
        ).toBeVisible();
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                paragraph(
                    { text: 'Due ', type: 'text' },
                    { attrs: { date: '2026-12-01' }, type: 'dateMention' },
                    { text: ', call on ', type: 'text' },
                    {
                        attrs: {
                            date: '2026-12-02',
                            remind: true,
                            time: '09:30',
                            zone: 'Europe/Paris',
                        },
                        type: 'dateMention',
                    },
                ),
            )}
            readOnly
        />
    ),
};

/** The first date of a to-do linked to a task shows the task's due date. */
export const LinkedTodoDueDate: Story = {
    play: async ({ canvasElement }) => {
        const chip = await waitFor(() => {
            const found = canvasElement.querySelector<HTMLElement>(
                '[data-slot="rich-text-editor-date"]',
            );
            expect(found).toHaveAttribute('data-task-due', 'true');
            return found!;
        });
        await expect(chip.textContent).toBe('Dec 24, 2026');
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc({
                content: [
                    {
                        attrs: { checked: false, task: 't1' },
                        content: [
                            paragraph(
                                { text: 'Ship by ', type: 'text' },
                                {
                                    attrs: { date: '2026-01-01' },
                                    type: 'dateMention',
                                },
                            ),
                        ],
                        type: 'taskItem',
                    },
                ],
                type: 'taskList',
            })}
            readOnly
        />
    ),
};

/** "/date" inserts today, its picker open; "Remind me" sets a reminder. */
export const InsertsADateWithAReminder: Story = {
    play: async ({ args, canvasElement }) => {
        await userEvent.click(
            canvasElement.querySelector('.tiptap') as HTMLElement,
        );
        await userEvent.keyboard('/date');
        await waitFor(() =>
            expect(
                canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
                ),
            ).not.toBeNull(),
        );
        await userEvent.keyboard('{Enter}');
        const remind = await screen.findByRole('switch', { name: 'Remind me' });
        await userEvent.click(remind);
        await waitFor(() => {
            const saved = JSON.stringify(
                (args.onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0],
            );
            expect(saved).toContain('"type":"dateMention"');
            expect(saved).toContain('"remind":true');
        });
    },
    render: (args) => <Harness {...args} />,
};

/** The time is typed whole (minutes digit by digit), saved when left. */
export const TypesADateTime: Story = {
    play: async ({ args, canvasElement }) => {
        await userEvent.click(
            canvasElement.querySelector('.tiptap') as HTMLElement,
        );
        await userEvent.keyboard('/date');
        await waitFor(() =>
            expect(
                canvasElement.ownerDocument.querySelector(
                    '[data-slot="rich-text-editor-slash-menu"] [role="option"]',
                ),
            ).not.toBeNull(),
        );
        await userEvent.keyboard('{Enter}');
        const time = (await screen.findByLabelText('Time')) as HTMLInputElement;
        await userEvent.click(time);
        await userEvent.keyboard('0921');
        await userEvent.keyboard('{Enter}');
        await waitFor(() => {
            const saved = JSON.stringify(
                (args.onChange as ReturnType<typeof fn>).mock.calls.at(-1)?.[0],
            );
            expect(saved).toContain('"time":"09:21"');
        });
    },
    render: (args) => <Harness {...args} />,
};

const reminderPatch = fn(async (_ws: string, id: string, input: object) => ({
    data: { ...REMINDER, ...input, id },
}));

/** The user's reminder of the chip below (same block, day and time). */
const REMINDER = {
    block: 'b1',
    date: '2026-12-02',
    disabled: false,
    document: 'd1',
    document_name: 'Specs',
    due_at: '2026-12-02T09:30:00+01:00',
    id: 'r1',
    sent: false,
    sent_at: null,
    source: 'mention',
    time: '09:30',
    zone: 'Europe/Paris',
};

/** Reading a page with a reminding date, the user having these reminders. */
function ReadingReminders({
    reminders,
    state,
    ...args
}: React.ComponentProps<typeof Harness> & {
    reminders: (typeof REMINDER)[];
    /** The workspace's state (active when absent). */
    state?: 'read_only';
}) {
    return (
        <APIContext.Provider
            value={{
                ...apiDefault,
                documents: {
                    documentsRemindersGet: async (
                        _ws: string,
                        _range: string,
                        state: string,
                    ) => ({
                        data: {
                            list: reminders.filter(
                                (r) => r.disabled === (state === 'disabled'),
                            ),
                        },
                    }),
                    documentsRemindersReminderIdPatch: reminderPatch,
                } as unknown as DocumentsApi,
                ready: true,
            }}
        >
            <WorkspaceContext.Provider
                value={{
                    ready: true,
                    state,
                    workspace: { id: 'w1' } as Workspace,
                }}
            >
                <Harness
                    {...args}
                    initialValue={doc({
                        attrs: { 'busypeople.id': 'b1' },
                        content: [
                            { text: 'Call on ', type: 'text' },
                            {
                                attrs: {
                                    date: '2026-12-02',
                                    remind: true,
                                    time: '09:30',
                                    zone: 'Europe/Paris',
                                },
                                type: 'dateMention',
                            },
                        ],
                        type: 'paragraph',
                    })}
                    readOnly={args.readOnly ?? true}
                />
            </WorkspaceContext.Provider>
        </APIContext.Provider>
    );
}

/** Reading a page: a chip with a bell turns its reminder off. */
export const TurnsOffAReminder: Story = {
    play: async ({ canvas }) => {
        reminderPatch.mockClear();
        await userEvent.click(
            canvas.getByRole('button', { name: /Date: Dec 2, 2026 09:30/ }),
        );
        await userEvent.click(
            await screen.findByRole('button', {
                name: 'Turn off this reminder',
            }),
        );
        await waitFor(() =>
            expect(reminderPatch).toHaveBeenCalledWith('w1', 'r1', {
                disabled: true,
            }),
        );
        const on = await screen.findByRole('button', {
            name: 'Turn this reminder back on',
        });
        // Shown as the popover fades in.
        await waitFor(() => expect(on).toBeVisible());
    },
    render: (args) => <ReadingReminders {...args} reminders={[REMINDER]} />,
};

/** A read-only workspace: the reminder said, not turned off or on. */
export const ReminderKeptInAReadOnlyWorkspace: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /Date: Dec 2, 2026 09:30/ }),
        );
        const off = await screen.findByText('Your reminder is turned off.');
        await waitFor(() => expect(off).toBeVisible());
        await expect(
            screen.queryByRole('button', {
                name: 'Turn this reminder back on',
            }),
        ).toBeNull();
    },
    render: (args) => (
        <ReadingReminders
            {...args}
            reminders={[{ ...REMINDER, disabled: true }]}
            state="read_only"
        />
    ),
};

/** A turned off reminder is turned back on from its chip. */
export const TurnsBackOnAReminder: Story = {
    play: async ({ canvas }) => {
        reminderPatch.mockClear();
        await userEvent.click(
            canvas.getByRole('button', { name: /Date: Dec 2, 2026 09:30/ }),
        );
        const off = await screen.findByText('Your reminder is turned off.');
        await waitFor(() => expect(off).toBeVisible());
        await userEvent.click(
            screen.getByRole('button', { name: 'Turn this reminder back on' }),
        );
        await waitFor(() =>
            expect(reminderPatch).toHaveBeenCalledWith('w1', 'r1', {
                disabled: false,
            }),
        );
    },
    render: (args) => (
        <ReadingReminders
            {...args}
            reminders={[{ ...REMINDER, disabled: true }]}
        />
    ),
};

/** Someone else's reminding date: the chip says the user has none. */
export const NoReminderOfMine: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /Date: Dec 2, 2026 09:30/ }),
        );
        const none = await screen.findByText(
            /You have no reminder for this date/,
        );
        await waitFor(() => expect(none).toBeVisible());
    },
    render: (args) => <ReadingReminders {...args} reminders={[]} />,
};

/**
 * Editing a page with a reminding date, its reminder not recorded yet
 * (until saved): the switch says it, no "no reminder" line.
 */
export const EditingAReminderNotSavedYet: Story = {
    play: async ({ canvas }) => {
        await userEvent.click(
            canvas.getByRole('button', { name: /Date: Dec 2, 2026 09:30/ }),
        );
        const remind = await screen.findByRole('switch', { name: 'Remind me' });
        await expect(remind).toBeChecked();
        await expect(
            screen.queryByText(/You have no reminder for this date/),
        ).toBeNull();
    },
    render: (args) => (
        <ReadingReminders {...args} readOnly={false} reminders={[]} />
    ),
};

/**
 * A formula clicked is selected whole: no text toolbar over it (nothing
 * to format nor comment there).
 */
export const BlockSelectedHasNoTextToolbar: Story = {
    args: { profile: 'page' },
    play: async ({ canvasElement }) => {
        const block = await waitFor(() => {
            const found = slot(canvasElement, 'rich-text-editor-math-block');
            expect(found.querySelector('.katex-display')).not.toBeNull();
            return found;
        });
        // Selected whole, as a click on it does in the page.
        const editor = (
            canvasElement.querySelector('.tiptap') as HTMLElement & {
                editor: {
                    commands: {
                        setNodeSelection: (p: number) => void;
                        focus: () => void;
                    };
                };
            }
        ).editor;
        editor.commands.focus();
        editor.commands.setNodeSelection(0);
        await expect(block).toBeVisible();
        await waitFor(() =>
            expect(
                canvasElement.querySelector('.ProseMirror-selectednode'),
            ).not.toBeNull(),
        );
        await expect(
            canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-selection-toolbar"]',
            ),
        ).toBeNull();
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc(
                { attrs: { latex: 'e^{i\\pi} + 1 = 0' }, type: 'mathBlock' },
                {
                    content: [{ text: 'After', type: 'text' }],
                    type: 'paragraph',
                },
            )}
        />
    ),
};

const commentFormula = fn();

/** A formula selected whole: "Comment the block" opens a thread on it. */
export const CommentASelectedBlock: Story = {
    args: { profile: 'page' },
    play: async ({ canvasElement }) => {
        commentFormula.mockClear();
        await waitFor(() =>
            expect(
                slot(canvasElement, 'rich-text-editor-math-block'),
            ).toBeVisible(),
        );
        const editor = (
            canvasElement.querySelector('.tiptap') as HTMLElement & {
                editor: {
                    commands: {
                        focus: () => void;
                        setNodeSelection: (p: number) => void;
                    };
                };
            }
        ).editor;
        editor.commands.focus();
        editor.commands.setNodeSelection(0);
        const toolbar = await waitFor(() => {
            const found = canvasElement.ownerDocument.querySelector(
                '[data-slot="rich-text-editor-block-toolbar"]',
            ) as HTMLElement | null;
            expect(found).not.toBeNull();
            expect(found).toBeVisible();
            return found!;
        });
        await userEvent.click(
            within(toolbar).getByRole('button', { name: 'Comment the block' }),
        );
        await waitFor(() =>
            expect(commentFormula).toHaveBeenCalledWith({
                id: 'f1',
                label: 'Math block',
            }),
        );
    },
    render: (args) => (
        <Harness
            {...args}
            comments={{
                active: null,
                onOpen: fn(),
                onStartBlock: commentFormula,
                open: new Set(),
            }}
            initialValue={doc(
                {
                    attrs: {
                        'busypeople.id': 'f1',
                        latex: 'e^{i\\pi} + 1 = 0',
                    },
                    type: 'mathBlock',
                },
                {
                    content: [{ text: 'After', type: 'text' }],
                    type: 'paragraph',
                },
            )}
        />
    ),
};

const mention = (kind: string, id?: string) => ({
    attrs: { id: id ?? null, kind },
    type: 'mention',
});

const text = (value: string) => ({ text: value, type: 'text' });

/**
 * Mentions, as integrations and AI apps write them: each item's name, and
 * the text around them kept. One without its item (hidden from the reader)
 * says only what it is, and is never left loading.
 */
export const Mentions: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(await canvas.findByText(/Reviewed by/)).toBeVisible();
        const mentions = canvasElement.querySelectorAll(
            '[data-slot="rich-text-editor-mention"]',
        );
        await expect([...mentions].map((m) => m.textContent)).toEqual([
            'Ada',
            'Design',
            'Roadmap',
            '#1 Ship',
            'Deleted',
            'Restricted',
            'A member',
            'A page',
            'A mention',
        ]);
        await expect(
            canvas.getByRole('link', { name: 'Roadmap' }),
        ).toHaveAttribute('href', '/docs/p1');
        await expect(canvasElement.querySelector('[aria-busy="true"]')).toBe(
            null,
        );
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc({
                content: [
                    text('Reviewed by '),
                    mention('member', 'u1'),
                    text(', '),
                    mention('group', 'g1'),
                    text(', '),
                    mention('page', 'p1'),
                    text(', '),
                    mention('task', 't1'),
                    text(', '),
                    mention('page', 'p2'),
                    text(', '),
                    mention('page', 'p3'),
                    text(', '),
                    mention('member'),
                    text(', '),
                    mention('page'),
                    text(', '),
                    mention('unknown', 'x1'),
                ],
                type: 'paragraph',
            })}
            readOnly
        />
    ),
};

/** A mention kept as it is when the text around it changes. */
export const KeepsMentionsWhenEditing: Story = {
    args: { onChange: fn() },
    play: async ({ args, canvas, canvasElement }) => {
        await canvas.findByText(/Thanks/);
        const { editor } = canvasElement.querySelector(
            '.tiptap',
        ) as HTMLElement & {
            editor: {
                commands: {
                    insertContentAt: (at: number, text: string) => void;
                };
            };
        };
        editor.commands.insertContentAt(1, 'Many ');
        await waitFor(() => expect(args.onChange).toHaveBeenCalled());
        const last = (args.onChange as ReturnType<typeof fn>).mock
            .lastCall?.[0];
        const nodes = last.content[0].content;
        await expect(
            nodes.filter((n: { type: string }) => n.type === 'mention'),
        ).toEqual([{ attrs: { id: 'u1', kind: 'member' }, type: 'mention' }]);
    },
    render: (args) => (
        <Harness
            {...args}
            initialValue={doc({
                content: [text('Thanks '), mention('member', 'u1')],
                type: 'paragraph',
            })}
        />
    ),
};
