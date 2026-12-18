/**
 * A document as Markdown, written as the server writes each block's (for
 * version diffs and search): the same output for the same content.
 */

import { isCaptioned } from '@busypeople/lib/documents/captions';

/** A ProseMirror node, as stored in a version's content. */
interface INode {
    attrs?: Record<string, unknown>;
    content?: INode[];
    marks?: { attrs?: Record<string, unknown>; type: string }[];
    text?: string;
    type?: string;
}

/** What starts each kind of mention. */
const MENTION_TRIGGERS: Record<string, string> = {
    group: '@',
    member: '@',
    page: '#',
    project: '%',
    task: '$',
};

const str = (attrs: INode['attrs'], key: string): string => {
    const value = attrs?.[key];
    return typeof value === 'string' ? value : '';
};

const int = (attrs: INode['attrs'], key: string, fallback: number) => {
    const value = attrs?.[key];
    return typeof value === 'number' && Number.isInteger(value)
        ? value
        : fallback;
};

/**
 * Where references point when written for people (copied, to import back):
 * the instance's domain and the workspace. Set while one document is
 * written (it's synchronous), null for the short form.
 */
export interface IMarkdownLinkBase {
    domain: string;
    workspace: string;
}
let linkBase: IMarkdownLinkBase | null = null;

/**
 * A linked to-do's state as its task says (done or not), when known: set
 * while one document is written, so the Markdown shows what the page
 * shows. Else the stored `checked`, as the server writes it.
 */
export type TodoChecked = (task: string) => boolean | undefined;
let todoChecked: null | TodoChecked = null;

const isChecked = (item: INode): boolean => {
    const task = str(item.attrs, 'task');
    const live = task ? todoChecked?.(task) : undefined;
    return live ?? item.attrs?.checked === true;
};

/**
 * A reference: `x-busypeople:<kind>:<domain>:<workspace>:<id>` when written
 * for people, else the short `<kind>:<id>` (version diffs, block text).
 */
const ref = (kind: string, id: string) =>
    linkBase
        ? `x-busypeople:${kind}:${linkBase.domain}:${linkBase.workspace}:${id}`
        : `${kind}:${id}`;

const fileURI = (attrs: INode['attrs']) =>
    ref('file', str(attrs, 'busypeople.file'));

function applyMarks(text: string, marks: INode['marks'] = []): string {
    if (!text) return '';
    let out = text;
    for (const mark of [...marks].reverse()) {
        switch (mark.type) {
            case 'bold':
                out = `**${out}**`;
                break;
            case 'code':
                out = `\`${out}\``;
                break;
            case 'highlight':
                out = `==${out}==`;
                break;
            case 'italic':
                out = `_${out}_`;
                break;
            case 'link':
                out = `[${out}](${str(mark.attrs, 'href')})`;
                break;
            case 'strike':
                out = `~~${out}~~`;
                break;
            case 'underline':
                out = `<u>${out}</u>`;
                break;
        }
    }
    return out;
}

function inline(nodes: INode[] = []): string {
    let out = '';
    for (const node of nodes) {
        switch (node.type) {
            case 'customEmoji':
                out += `:${str(node.attrs, 'shortcode')}:`;
                break;
            case 'dateMention':
                out += [
                    str(node.attrs, 'date'),
                    str(node.attrs, 'time'),
                    str(node.attrs, 'zone'),
                ]
                    .filter(Boolean)
                    .join(' ');
                break;
            case 'hardBreak':
                out += '  \n';
                break;
            case 'mathInline':
                out += `$${str(node.attrs, 'latex')}$`;
                break;
            case 'mention': {
                const kind = str(node.attrs, 'kind');
                out += `[${MENTION_TRIGGERS[kind] ?? ''}${kind}](${ref(kind, str(node.attrs, 'id'))})`;
                break;
            }
            case 'text':
                out += applyMarks(node.text ?? '', node.marks);
                break;
            default:
                out += inline(node.content);
        }
    }
    return out;
}

const children = (nodes: INode[] = [], depth: number) =>
    nodes.map((node) => block(node, depth)).join('\n');

/** A task link ending a to-do's first line, escaped (`\{task=…}`) or not. */
const TODO_TASK_LINK = /(\\?)\{task=([^{}\s]+)\}$/;

/**
 * A to-do's first line, as the server writes it: its text escaped when it
 * already ends like a task link (`\{task=…}`), then ` {task=<id>}` for a
 * linked one, before the trailing spaces of a hard break.
 */
export function todoFirstLine(line: string, task: string): string {
    let text = line.replace(/ +$/, '');
    const trail = line.slice(text.length);
    const link = TODO_TASK_LINK.exec(text);
    if (link && link[1] === '') {
        text = `${text.slice(0, link.index)}\\${text.slice(link.index)}`;
    }
    if (task) text += `${text ? ' ' : ''}{task=${task}}`;
    return text + trail;
}

function listItem(
    item: INode,
    marker: string,
    depth: number,
    first?: (line: string) => string,
): string {
    const indent = '  '.repeat(depth);
    const pad = ' '.repeat(marker.length + 1);
    const lines = children(item.content, depth + 1)
        .replace(/\n+$/, '')
        .split('\n');
    if (first) lines[0] = first(lines[0] ?? '');
    return lines
        .map((line, i) =>
            i === 0 ? `${indent}${marker} ${line}` : `${indent}${pad}${line}`,
        )
        .join('\n');
}

const list = (
    items: INode[] = [],
    depth: number,
    marker: (i: number) => string,
) => items.map((item, i) => listItem(item, marker(i), depth)).join('\n');

const quoted = (text: string) =>
    text
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');

function table(rows: INode[] = []): string {
    return rows
        .map((row, i) => {
            const cells = (row.content ?? []).map((cell) =>
                children(cell.content, 0)
                    .trim()
                    .replaceAll('\n', '<br>')
                    .replaceAll('|', '\\|'),
            );
            const line = `| ${cells.join(' | ')} |`;
            return i === 0
                ? `${line}\n|${' --- |'.repeat(cells.length)}`
                : line;
        })
        .join('\n');
}

function details(node: INode, depth: number): string {
    let out = '<details>';
    for (const part of node.content ?? []) {
        if (part.type === 'detailsSummary') {
            out += `\n<summary>${inline(part.content)}</summary>\n`;
        } else {
            out += `\n${block(part, depth)}\n`;
        }
    }
    return `${out}\n</details>`;
}

/**
 * One block (and what it holds) as Markdown, at a list depth: a captioned
 * one with its title in bold above, and its description below.
 */
function block(node: INode, depth = 0): string {
    const body = blockBody(node, depth);
    if (!node.type || !isCaptioned(node.type)) return body;
    const title = str(node.attrs, 'title');
    const description = str(node.attrs, 'description');
    return `${title ? `**${title}**\n\n` : ''}${body}${description ? `\n\n${description}` : ''}`;
}

/** One block as Markdown, without its title and description. */
function blockBody(node: INode, depth = 0): string {
    const attrs = node.attrs;
    switch (node.type) {
        case 'attachment':
            return `[${str(attrs, 'name')}](${fileURI(attrs)})`;
        case 'blockquote': {
            const text = children(node.content, depth).replace(/\n+$/, '');
            return text ? quoted(text) : '>';
        }
        case 'bulletList':
            return list(node.content, depth, () => '-');
        case 'callout': {
            const emoji = str(attrs, 'emoji');
            const head = `[!${str(attrs, 'variant').toUpperCase()}]${emoji ? ` ${emoji}` : ''}`;
            const body = children(node.content, depth).replace(/\n+$/, '');
            return `> ${head}\n${quoted(body)}`;
        }
        case 'codeBlock':
            return `\`\`\`${str(attrs, 'language')}\n${(node.content ?? [])
                .map((c) => c.text ?? '')
                .join('')}\n\`\`\``;
        case 'column':
        case 'columns':
        case 'detailsContent':
        case 'listItem':
            return children(node.content, depth);
        case 'details':
            return details(node, depth);
        case 'diagram':
            return `\`\`\`mermaid\n${str(attrs, 'source')}\n\`\`\``;
        case 'eventCard': {
            const occurrence = str(attrs, 'occurrence');
            return `[event](${ref('event', `${str(attrs, 'event')}${occurrence ? `/${occurrence}` : ''}`)})`;
        }
        case 'hardBreak':
            return '\n';
        case 'heading': {
            const level = Math.min(6, Math.max(1, int(attrs, 'level', 1)));
            return `${'#'.repeat(level)} ${inline(node.content)}`;
        }
        case 'horizontalRule':
            return '---';
        case 'image': {
            const title = str(attrs, 'title');
            return `![${str(attrs, 'alt')}](${fileURI(attrs)}${title ? ` ${JSON.stringify(title)}` : ''})`;
        }
        case 'mathBlock':
            return `$$\n${str(attrs, 'latex')}\n$$`;
        case 'messageQuote':
            return `[message](${ref('message', str(attrs, 'message'))})`;
        case 'orderedList': {
            const start = int(attrs, 'start', 1);
            return list(node.content, depth, (i) => `${start + i}.`);
        }
        case 'pageLink':
            return `[#page](${ref('page', str(attrs, 'document'))})`;
        case 'paragraph':
            return inline(node.content);
        case 'table':
            return table(node.content);
        case 'tableOfContents':
            return '[TOC]';
        case 'taskList':
            // A linked to-do ends its first line with `{task=<id>}`.
            return (node.content ?? [])
                .map((item) =>
                    listItem(
                        item,
                        isChecked(item) ? '- [x]' : '- [ ]',
                        depth,
                        (line) => todoFirstLine(line, str(item.attrs, 'task')),
                    ),
                )
                .join('\n');
        case 'text':
            return applyMarks(node.text ?? '', node.marks);
        case 'widget': {
            const kind = str(attrs, 'kind');
            return `[${kind}](${ref(kind.split('.')[0] ?? '', str(attrs, 'target'))})`;
        }
        default:
            return inline(node.content);
    }
}

/** A block as Markdown, as the server writes it. */
export function blockMarkdown(node: unknown): string {
    if (!node || typeof node !== 'object') return '';
    return block(node as INode).replace(/\n+$/, '');
}

/**
 * A whole document as Markdown: its blocks, a blank line apart. With a
 * link base, its references are `x-busypeople:` links, as exports write
 * them: imported back into that workspace, they're references again.
 * With `checked`, linked to-dos are ticked as their tasks are.
 */
export function documentMarkdown(
    doc: unknown,
    base: IMarkdownLinkBase | null = null,
    checked: null | TodoChecked = null,
): string {
    const blocks = (doc as INode | null)?.content ?? [];
    linkBase = base;
    todoChecked = checked;
    try {
        return blocks
            .map(blockMarkdown)
            .filter((text) => text !== '')
            .join('\n\n');
    } finally {
        linkBase = null;
        todoChecked = null;
    }
}
