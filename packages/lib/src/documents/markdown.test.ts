import {
    blockMarkdown,
    documentMarkdown,
    todoFirstLine,
} from '@busypeople/lib/documents/markdown';

import { describe, expect, it } from 'vitest';

// The server's own cases (documents/markdown_test.go): the same Markdown
// for the same content.
const SERVER_CASES: [string, unknown, string][] = [
    [
        'diagram with a title and a description',
        {
            attrs: {
                description: 'How it goes',
                kind: 'mermaid',
                source: 'graph TD',
                title: 'Flow',
            },
            type: 'diagram',
        },
        '**Flow**\n\n```mermaid\ngraph TD\n```\n\nHow it goes',
    ],
    [
        'code with a title and a description',
        {
            attrs: { description: 'Entry', language: 'go', title: 'main.go' },
            content: [{ text: 'x', type: 'text' }],
            type: 'codeBlock',
        },
        '**main.go**\n\n```go\nx\n```\n\nEntry',
    ],
    [
        'image with alt',
        {
            attrs: {
                alt: 'a cat',
                'busypeople.file': '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
                width: 640,
            },
            type: 'image',
        },
        '![a cat](file:0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b)',
    ],
    [
        'image with title',
        {
            attrs: {
                'busypeople.file': '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
                title: 'Fig. 1',
            },
            type: 'image',
        },
        '![](file:0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b "Fig. 1")',
    ],
    [
        'attachment',
        {
            attrs: {
                'busypeople.file': '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
                name: 'report.pdf',
            },
            type: 'attachment',
        },
        '[report.pdf](file:0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b)',
    ],
    [
        'underline, highlight and a comment thread',
        {
            content: [
                {
                    marks: [
                        { type: 'underline' },
                        { attrs: { color: 'yellow' }, type: 'highlight' },
                        { attrs: { thread: 't' }, type: 'comment' },
                    ],
                    text: 'key',
                    type: 'text',
                },
            ],
            type: 'paragraph',
        },
        '<u>==key==</u>',
    ],
    [
        'mentions, a date and inline math',
        {
            content: [
                { attrs: { id: 'u1', kind: 'member' }, type: 'mention' },
                { text: ' on ', type: 'text' },
                { attrs: { id: 't1', kind: 'task' }, type: 'mention' },
                { text: ' by ', type: 'text' },
                {
                    attrs: { date: '2026-12-01', time: '09:30', zone: null },
                    type: 'dateMention',
                },
                { text: ' ', type: 'text' },
                { attrs: { latex: 'x^2' }, type: 'mathInline' },
            ],
            type: 'paragraph',
        },
        '[@member](member:u1) on [$task](task:t1) by 2026-12-01 09:30 $x^2$',
    ],
    [
        'a custom emoji, as its :shortcode:',
        {
            content: [
                { text: 'Shipped ', type: 'text' },
                { attrs: { shortcode: 'party_parrot' }, type: 'customEmoji' },
            ],
            type: 'paragraph',
        },
        'Shipped :party_parrot:',
    ],
    [
        'to-do list',
        {
            content: [
                {
                    attrs: { checked: true },
                    content: [
                        {
                            content: [{ text: 'done', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'taskItem',
                },
                {
                    attrs: { checked: false },
                    content: [
                        {
                            content: [{ text: 'todo', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'taskItem',
                },
            ],
            type: 'taskList',
        },
        '- [x] done\n- [ ] todo',
    ],
    [
        'table',
        {
            content: [
                {
                    content: [
                        {
                            content: [
                                {
                                    content: [{ text: 'A', type: 'text' }],
                                    type: 'paragraph',
                                },
                            ],
                            type: 'tableHeader',
                        },
                        {
                            content: [
                                {
                                    content: [{ text: 'B|C', type: 'text' }],
                                    type: 'paragraph',
                                },
                            ],
                            type: 'tableHeader',
                        },
                    ],
                    type: 'tableRow',
                },
                {
                    content: [
                        {
                            content: [
                                {
                                    content: [{ text: '1', type: 'text' }],
                                    type: 'paragraph',
                                },
                                {
                                    content: [{ text: '2', type: 'text' }],
                                    type: 'paragraph',
                                },
                            ],
                            type: 'tableCell',
                        },
                        { content: [{ type: 'paragraph' }], type: 'tableCell' },
                    ],
                    type: 'tableRow',
                },
            ],
            type: 'table',
        },
        '| A | B\\|C |\n| --- | --- |\n| 1<br>2 |  |',
    ],
    [
        'callout',
        {
            attrs: { emoji: '💡', variant: 'tip' },
            content: [
                {
                    content: [{ text: 'Use it', type: 'text' }],
                    type: 'paragraph',
                },
            ],
            type: 'callout',
        },
        '> [!TIP] 💡\n> Use it',
    ],
    [
        'details',
        {
            content: [
                {
                    content: [{ text: 'More', type: 'text' }],
                    type: 'detailsSummary',
                },
                {
                    content: [
                        {
                            content: [{ text: 'Hidden', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'detailsContent',
                },
            ],
            type: 'details',
        },
        '<details>\n<summary>More</summary>\n\nHidden\n\n</details>',
    ],
    [
        'math block',
        { attrs: { latex: 'e=mc^2' }, type: 'mathBlock' },
        '$$\ne=mc^2\n$$',
    ],
    [
        'table of contents',
        { attrs: { maxLevel: 2 }, type: 'tableOfContents' },
        '[TOC]',
    ],
    [
        'diagram',
        { attrs: { kind: 'mermaid', source: 'graph TD' }, type: 'diagram' },
        '```mermaid\ngraph TD\n```',
    ],
    [
        'embeds and widgets',
        {
            attrs: { config: {}, kind: 'project.taskList', target: 'p1' },
            type: 'widget',
        },
        '[project.taskList](project:p1)',
    ],
    [
        'event card on an occurrence',
        {
            attrs: { event: 'e1', occurrence: '2026-12-08T09:00:00Z' },
            type: 'eventCard',
        },
        '[event](event:e1/2026-12-08T09:00:00Z)',
    ],
    [
        'plain paragraph',
        { content: [{ text: 'hello', type: 'text' }], type: 'paragraph' },
        'hello',
    ],
    [
        'paragraph with bold + italic marks',
        {
            content: [
                { text: 'hi ', type: 'text' },
                { marks: [{ type: 'bold' }], text: 'world', type: 'text' },
                { text: ' and ', type: 'text' },
                { marks: [{ type: 'italic' }], text: 'you', type: 'text' },
            ],
            type: 'paragraph',
        },
        'hi **world** and _you_',
    ],
    [
        'nested bold+italic on the same text',
        {
            content: [
                {
                    marks: [{ type: 'bold' }, { type: 'italic' }],
                    text: 'both',
                    type: 'text',
                },
            ],
            type: 'paragraph',
        },
        '**_both_**',
    ],
    [
        'code mark',
        {
            content: [{ marks: [{ type: 'code' }], text: 'x', type: 'text' }],
            type: 'paragraph',
        },
        '`x`',
    ],
    [
        'strike mark',
        {
            content: [
                { marks: [{ type: 'strike' }], text: 'out', type: 'text' },
            ],
            type: 'paragraph',
        },
        '~~out~~',
    ],
    [
        'link mark with href',
        {
            content: [
                {
                    marks: [
                        { attrs: { href: 'https://x.test' }, type: 'link' },
                    ],
                    text: 'site',
                    type: 'text',
                },
            ],
            type: 'paragraph',
        },
        '[site](https://x.test)',
    ],
    [
        'heading level 3',
        {
            attrs: { level: 3 },
            content: [{ text: 'title', type: 'text' }],
            type: 'heading',
        },
        '### title',
    ],
    [
        'heading defaults to level 1 when missing',
        { content: [{ text: 'top', type: 'text' }], type: 'heading' },
        '# top',
    ],
    [
        'blockquote with paragraph',
        {
            content: [
                {
                    content: [{ text: 'quoted', type: 'text' }],
                    type: 'paragraph',
                },
            ],
            type: 'blockquote',
        },
        '> quoted',
    ],
    [
        'bullet list with two items',
        {
            content: [
                {
                    content: [
                        {
                            content: [{ text: 'a', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'listItem',
                },
                {
                    content: [
                        {
                            content: [{ text: 'b', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'listItem',
                },
            ],
            type: 'bulletList',
        },
        '- a\n- b',
    ],
    [
        'ordered list honors start attr',
        {
            attrs: { start: 3 },
            content: [
                {
                    content: [
                        {
                            content: [{ text: 'a', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'listItem',
                },
                {
                    content: [
                        {
                            content: [{ text: 'b', type: 'text' }],
                            type: 'paragraph',
                        },
                    ],
                    type: 'listItem',
                },
            ],
            type: 'orderedList',
        },
        '3. a\n4. b',
    ],
    [
        'code block with language',
        {
            attrs: { language: 'go' },
            content: [{ text: 'fmt.Println("x")', type: 'text' }],
            type: 'codeBlock',
        },
        '```go\nfmt.Println("x")\n```',
    ],
    ['horizontal rule', { type: 'horizontalRule' }, '---'],
    ['empty paragraph renders to empty string', { type: 'paragraph' }, ''],
    [
        'unknown node type degrades to inline text',
        { content: [{ text: 'fallback', type: 'text' }], type: 'thingamajig' },
        'fallback',
    ],
];

describe('blockMarkdown', () => {
    it.each(SERVER_CASES)('%s', (_, node, want) => {
        expect(blockMarkdown(node)).toBe(want);
    });

    it('writes nested lists indented', () => {
        expect(
            blockMarkdown({
                content: [
                    {
                        content: [
                            {
                                content: [{ text: 'a', type: 'text' }],
                                type: 'paragraph',
                            },
                            {
                                content: [
                                    {
                                        content: [
                                            {
                                                content: [
                                                    { text: 'b', type: 'text' },
                                                ],
                                                type: 'paragraph',
                                            },
                                        ],
                                        type: 'listItem',
                                    },
                                ],
                                type: 'bulletList',
                            },
                        ],
                        type: 'listItem',
                    },
                ],
                type: 'bulletList',
            }),
        ).toBe('- a\n    - b');
    });
});

describe('documentMarkdown', () => {
    it('joins blocks with a blank line, empty ones left out', () => {
        expect(
            documentMarkdown({
                content: [
                    {
                        attrs: { level: 1 },
                        content: [{ text: 'Title', type: 'text' }],
                        type: 'heading',
                    },
                    { type: 'paragraph' },
                    {
                        content: [{ text: 'Body', type: 'text' }],
                        type: 'paragraph',
                    },
                ],
                type: 'doc',
            }),
        ).toBe('# Title\n\nBody');
    });

    it('is empty for no document', () => {
        expect(documentMarkdown(null)).toBe('');
    });

    it('writes x-busypeople links with a link base, the short form else', () => {
        const doc = {
            content: [
                {
                    content: [
                        {
                            attrs: { id: 'm1', kind: 'member' },
                            type: 'mention',
                        },
                    ],
                    type: 'paragraph',
                },
                { attrs: { document: 'p1' }, type: 'pageLink' },
                {
                    attrs: { kind: 'project.taskList', target: 'pr1' },
                    type: 'widget',
                },
                {
                    attrs: { event: 'e1', occurrence: '2026-12-09T09:00:00Z' },
                    type: 'eventCard',
                },
                { attrs: { message: 'ms1' }, type: 'messageQuote' },
                {
                    attrs: { 'busypeople.file': 'f1', name: 'a.pdf' },
                    type: 'attachment',
                },
            ],
            type: 'doc',
        };
        const base = 'x-busypeople:%s:busypeople.example:w1:';
        const link = (kind: string) => base.replace('%s', kind);
        expect(
            documentMarkdown(doc, {
                domain: 'busypeople.example',
                workspace: 'w1',
            }).split('\n\n'),
        ).toEqual([
            `[@member](${link('member')}m1)`,
            `[#page](${link('page')}p1)`,
            `[project.taskList](${link('project')}pr1)`,
            `[event](${link('event')}e1/2026-12-09T09:00:00Z)`,
            `[message](${link('message')}ms1)`,
            `[a.pdf](${link('file')}f1)`,
        ]);
        // Then the short form again.
        expect(documentMarkdown(doc).split('\n\n')[1]).toBe('[#page](page:p1)');
    });
});

describe('linked to-dos', () => {
    const ID = '0193aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee';
    const todo = (
        checked: boolean,
        task: null | string,
        content: unknown[],
    ) => ({ attrs: { checked, task }, content, type: 'taskItem' });
    const p = (...content: unknown[]) => ({ content, type: 'paragraph' });
    const text = (t: string) => ({ text: t, type: 'text' });

    // The server's examples: the same Markdown on both sides.
    it('ends the first line with {task=<id>}, before a hard break', () => {
        expect(
            blockMarkdown({
                content: [
                    todo(false, ID, [p(text('Write the release notes'))]),
                    todo(true, ID, [
                        p(
                            text('Tag 0.4'),
                            { type: 'hardBreak' },
                            text('with the changelog'),
                        ),
                    ]),
                    todo(false, null, [p(text('Literally {task=#124}'))]),
                ],
                type: 'taskList',
            }),
        ).toBe(
            [
                `- [ ] Write the release notes {task=${ID}}`,
                `- [x] Tag 0.4 {task=${ID}}  `,
                '      with the changelog',
                '- [ ] Literally \\{task=#124}',
            ].join('\n'),
        );
    });

    it('keeps the link on the first line over nested lists', () => {
        expect(
            blockMarkdown({
                content: [
                    todo(false, ID, [
                        p(text('Ship')),
                        {
                            content: [todo(false, null, [p(text('Tag'))])],
                            type: 'taskList',
                        },
                    ]),
                ],
                type: 'taskList',
            }),
        ).toBe(`- [ ] Ship {task=${ID}}\n        - [ ] Tag`);
    });

    it('ticks a linked to-do as its task is, when told', () => {
        const doc = {
            content: [
                {
                    content: [
                        todo(true, ID, [p(text('Call'))]),
                        todo(true, null, [p(text('Plain'))]),
                        todo(false, 'other', [p(text('Unknown'))]),
                    ],
                    type: 'taskList',
                },
            ],
            type: 'doc',
        };
        // Reopened since: its task is open, the stored state is stale.
        expect(
            documentMarkdown(doc, null, (task) =>
                task === ID ? false : undefined,
            ),
        ).toBe(
            `- [ ] Call {task=${ID}}\n- [x] Plain\n- [ ] Unknown {task=other}`,
        );
        // Without it: the stored state, as the server writes it.
        expect(documentMarkdown(doc)).toMatch(/^- \[x\] Call/);
    });

    it('writes the first line as the server does', () => {
        expect(todoFirstLine('Write', ID)).toBe(`Write {task=${ID}}`);
        expect(todoFirstLine('', ID)).toBe(`{task=${ID}}`);
        expect(todoFirstLine('Tag  ', ID)).toBe(`Tag {task=${ID}}  `);
        expect(todoFirstLine('Write', '')).toBe('Write');
        // Its own text ending like a link: escaped, once.
        expect(todoFirstLine('See {task=x}', ID)).toBe(
            `See \\{task=x} {task=${ID}}`,
        );
        expect(todoFirstLine('See \\{task=x}', '')).toBe('See \\{task=x}');
        // Not at the end: left as it is.
        expect(todoFirstLine('{task=x} first', '')).toBe('{task=x} first');
    });
});
