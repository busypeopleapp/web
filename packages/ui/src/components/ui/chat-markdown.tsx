import * as React from 'react';
import Markdown, { type Components } from 'react-markdown';

import { useReferences } from '@busypeople/ui/hooks/references/use';
import { cn } from '@busypeople/ui/lib/utils';

import remarkGfm from 'remark-gfm';

/** A mention in a message: a person, or everyone (`@channel`, `@here`). */
export type ChatMention = { everyone: 'channel' | 'here' } | { id: string };

interface IChatMarkdownProps {
    /** The message body, in light Markdown with `<@user-id>` mentions. */
    body: string;
    className?: string;
    /**
     * Renders the emoji of a `:shortcode:` (a custom emoji's image), or
     * `null` to leave it as typed.
     */
    emoji?: (shortcode: string) => React.ReactNode;
    /** Renders a mention (a person's name, highlighted when it's the user). */
    mention: (mention: ChatMention) => React.ReactNode;
}

/**
 * The elements a message may produce; anything else shows as its text.
 * Headings render as paragraphs, images as links.
 */
const ALLOWED = [
    'a',
    'blockquote',
    'br',
    'code',
    'del',
    'em',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'img',
    'li',
    'ol',
    'p',
    'pre',
    'span',
    'strong',
    'ul',
];

/** `<@id>`, `@channel`, `@here` and `:shortcode:` in a text. */
const TOKENS =
    /<@([0-9a-fA-F-]{36})>|(?<![\w@])@(channel|here)(?![\w])|(?<![\w:]):([a-z0-9_+-]{1,64}):(?![\w:])/gi;

interface IMdastNode {
    children?: IMdastNode[];
    data?: { hName?: string; hProperties?: Record<string, string> };
    type: string;
    value?: string;
}

// Splits text nodes around mentions and shortcodes; each becomes a
// `<span data-mention="…">` or `<span data-emoji="…">` the `span`
// component renders.
function splitMentions(node: IMdastNode) {
    if (!node.children) return;
    const children: IMdastNode[] = [];
    for (const child of node.children) {
        if (child.type !== 'text' || !child.value) {
            splitMentions(child);
            children.push(child);
            continue;
        }
        let last = 0;
        for (const match of child.value.matchAll(TOKENS)) {
            const index = match.index;
            if (index > last) {
                children.push({
                    type: 'text',
                    value: child.value.slice(last, index),
                });
            }
            children.push({
                data: {
                    hName: 'span',
                    hProperties: match[3]
                        ? { dataEmoji: match[3] }
                        : { dataMention: match[1] ?? match[2] },
                },
                type: 'text',
                value: match[0],
            });
            last = index + match[0].length;
        }
        if (last === 0) {
            children.push(child);
        } else if (last < child.value.length) {
            children.push({ type: 'text', value: child.value.slice(last) });
        }
    }
    node.children = children;
}

function remarkMentions() {
    return (tree: IMdastNode) => splitMentions(tree);
}

const REMARK_PLUGINS = [remarkGfm, remarkMentions];

interface IHastNode {
    children?: IHastNode[];
    properties?: Record<string, unknown>;
    tagName?: string;
    type: string;
    value?: string;
}

// The text of a node, in order: its text, and the spans of its mentions
// and emoji. An image gives its text, or its address.
function inlineNodes(node: IHastNode): IHastNode[] {
    if (node.type === 'text' || node.type === 'raw') {
        return [{ type: 'text', value: node.value ?? '' }];
    }
    if (node.tagName === 'img') {
        const { alt, src } = node.properties ?? {};
        return [{ type: 'text', value: String(alt || src || '') }];
    }
    if (node.properties?.dataMention || node.properties?.dataEmoji) {
        return [node];
    }
    return (node.children ?? []).flatMap(inlineNodes);
}

// Leaves only the text of a message: no formatting, no empty line.
function rehypeText() {
    return (tree: IHastNode) => {
        const nodes: IHastNode[] = [];
        for (const node of inlineNodes(tree)) {
            const last = nodes.at(-1);
            if (node.type === 'text' && last?.type === 'text') {
                last.value = `${last.value}${node.value}`;
            } else {
                nodes.push(node);
            }
        }
        for (const [i, node] of nodes.entries()) {
            if (node.type !== 'text') continue;
            node.value = node.value!.replace(/\s*\n\s*/g, '\n');
            if (i === 0) node.value = node.value.trimStart();
            if (i === nodes.length - 1) node.value = node.value.trimEnd();
        }
        tree.children = nodes;
    };
}

const REHYPE_TEXT_PLUGINS = [rehypeText];

function Paragraph({ children }: { children?: React.ReactNode }) {
    return (
        <p className={cn('wrap-break-word', 'whitespace-pre-wrap')}>
            {children}
        </p>
    );
}

/**
 * A link of a message. A page of the app opens here, so that what this tab
 * runs (a call) goes on with it; another site in a new tab.
 */
function MessageLink({
    children,
    href,
}: {
    children?: React.ReactNode;
    href?: string;
}) {
    const { linkComponent: Link, pageOf } = useReferences();
    const className = cn('break-all', 'text-primary', 'underline');
    const page = href ? pageOf(href) : null;
    if (page !== null && Link) {
        return (
            <Link className={className} href={page}>
                {children}
            </Link>
        );
    }
    return (
        <a
            className={className}
            href={href}
            rel="noopener noreferrer"
            target="_blank"
        >
            {children}
        </a>
    );
}

/** Draws the `span` of a mention or an emoji (see `splitMentions`). */
function tokenSpan({
    emoji,
    mention,
}: Pick<IChatMarkdownProps, 'emoji' | 'mention'>): Components['span'] {
    return function TokenSpan(props) {
        const shortcode = (props as Record<string, unknown>)['data-emoji'];
        if (typeof shortcode === 'string') {
            return (
                <React.Fragment>
                    {emoji?.(shortcode) ?? `:${shortcode}:`}
                </React.Fragment>
            );
        }
        const target = (props as Record<string, unknown>)['data-mention'];
        if (typeof target !== 'string') {
            return <span>{props.children}</span>;
        }
        return (
            <React.Fragment>
                {mention(
                    target === 'channel' || target === 'here'
                        ? { everyone: target }
                        : { id: target },
                )}
            </React.Fragment>
        );
    };
}

/**
 * A chat message's text: light Markdown (bold, italic, strikethrough,
 * code, links, quotes, lists; headings show as paragraphs, images as
 * links, HTML as typed) with its `:shortcode:` emoji and
 * mentions rendered by `mention`. Line breaks show as typed.
 */
function ChatMarkdown({ body, className, emoji, mention }: IChatMarkdownProps) {
    const components = React.useMemo<Components>(
        () => ({
            a: ({ children, href }) => (
                <MessageLink href={href}>{children}</MessageLink>
            ),
            blockquote: ({ children }) => (
                <blockquote
                    className={cn(
                        'border-l-2',
                        'border-muted-foreground/40',
                        'pl-3',
                        'text-muted-foreground',
                    )}
                >
                    {children}
                </blockquote>
            ),
            code: ({ children, className: language }) => (
                <code
                    className={cn(
                        'bg-muted',
                        'font-mono',
                        'px-1',
                        'py-0.5',
                        'rounded',
                        'text-[0.85em]',

                        language,
                    )}
                >
                    {children}
                </code>
            ),
            h1: Paragraph,
            h2: Paragraph,
            h3: Paragraph,
            h4: Paragraph,
            h5: Paragraph,
            h6: Paragraph,
            img: ({ alt, src }) => (
                <MessageLink href={typeof src === 'string' ? src : undefined}>
                    {alt || String(src ?? '')}
                </MessageLink>
            ),
            ol: ({ children }) => (
                <ol className={cn('list-decimal', 'pl-5')}>{children}</ol>
            ),
            p: Paragraph,
            pre: ({ children }) => (
                <pre
                    className={cn(
                        '[&>code]:bg-transparent',
                        '[&>code]:p-0',
                        'bg-muted',
                        'overflow-x-auto',
                        'p-2',
                        'rounded-md',
                        'text-xs',
                    )}
                >
                    {children}
                </pre>
            ),
            span: tokenSpan({ emoji, mention }),
            ul: ({ children }) => (
                <ul className={cn('list-disc', 'pl-5')}>{children}</ul>
            ),
        }),
        [emoji, mention],
    );

    return (
        <div
            className={cn(
                'flex',
                'flex-col',
                'gap-1',
                'text-sm',

                className,
            )}
            data-slot="chat-markdown"
        >
            <Markdown
                allowedElements={ALLOWED}
                components={components}
                remarkPlugins={REMARK_PLUGINS}
                unwrapDisallowed
            >
                {body}
            </Markdown>
        </div>
    );
}

/**
 * A chat message's text without its formatting: the words of its
 * Markdown, with its mentions and emoji drawn as {@link ChatMarkdown}
 * does. Inline, its lines separated by line breaks.
 */
function ChatMarkdownText({
    body,
    emoji,
    mention,
}: Omit<IChatMarkdownProps, 'className'>) {
    const components = React.useMemo<Components>(
        () => ({ span: tokenSpan({ emoji, mention }) }),
        [emoji, mention],
    );
    return (
        <Markdown
            components={components}
            rehypePlugins={REHYPE_TEXT_PLUGINS}
            remarkPlugins={REMARK_PLUGINS}
        >
            {body}
        </Markdown>
    );
}

export { ChatMarkdown, ChatMarkdownText };
