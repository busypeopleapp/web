import {
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
    useEffect,
    useRef,
    useState,
} from 'react';

import { canQuoteMessage } from '@busypeople/lib/chats/quotable';
import { blockSelector } from '@busypeople/lib/documents/blocks';
import {
    SOURCE_EXAMPLES,
    type SourceKind,
} from '@busypeople/lib/documents/embed-source';
import { answerKey } from '@busypeople/lib/documents/references';
import {
    type IPanZoom,
    PAN_ZOOM_FIT,
    panBy,
    wheelFactor,
    ZOOM_STEP,
    zoomAt,
} from '@busypeople/lib/geometry/pan-zoom';
import { Button } from '@busypeople/ui/components/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@busypeople/ui/components/dialog';
import { UnavailableReference } from '@busypeople/ui/components/hidden-reference';
import { CaptionButton } from '@busypeople/ui/components/rich-text-editor-caption';
import { RenderedSource } from '@busypeople/ui/components/rich-text-editor-rendered';
import { SourceDialog } from '@busypeople/ui/components/rich-text-editor-source-dialog';
import useI18N from '@busypeople/ui/hooks/i18n/use';
import { useResolvedMemberName } from '@busypeople/ui/hooks/members/use-member';
import useReference, {
    useReferences,
} from '@busypeople/ui/hooks/references/use';
import useEditorEditable from '@busypeople/ui/hooks/use-editor-editable';
import { cn } from '@busypeople/ui/lib/utils';

import {
    type NodeViewProps,
    NodeViewWrapper,
    useEditorState,
} from '@tiptap/react';
import {
    CalendarDays,
    FileText,
    MapPin,
    Maximize2,
    MessageSquare,
    Pencil,
    Repeat,
    Scan,
    Trash2,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { DateTime } from 'luxon';

/** A block's frame: a card, dragged by itself, not edited as text. */
function EmbedFrame({
    children,
    className,
    slot,
}: {
    children: ReactNode;
    className?: string;
    slot: string;
}) {
    return (
        <NodeViewWrapper
            className={cn('my-2', 'relative', className)}
            contentEditable={false}
            data-drag-handle=""
            data-slot={slot}
        >
            {children}
        </NodeViewWrapper>
    );
}

/** The pencil over a block, to edit its source; only while editing. */
function EditButton({
    label,
    onClick,
}: {
    label: string;
    onClick: () => void;
}) {
    return (
        <button
            aria-label={label}
            className={cn(
                'absolute',
                'bg-background/80',
                'hover:bg-muted',
                'p-1',
                'right-2',
                'rounded-sm',
                'text-muted-foreground',
                'top-2',
                'z-10',
            )}
            title={label}
            type="button"
            onClick={onClick}
        >
            <Pencil className={cn('size-4')} />
        </button>
    );
}

/** Pixels moved by an arrow key (with Shift: more). */
const PAN_STEP = 60;

/**
 * A diagram on its own, as large as the window allows, zoomed and moved:
 * with its buttons, the keys (+ and -, the arrows, 0 to fit), the wheel
 * (around the pointer) and by dragging it.
 */
function ExpandedDiagram({
    onOpenChange,
    source,
    title,
}: {
    onOpenChange: (open: boolean) => void;
    source: string;
    title: string;
}) {
    const { __, __p } = useI18N();
    const [view, setView] = useState<IPanZoom>(PAN_ZOOM_FIT);
    const box = useRef<HTMLDivElement>(null);
    // The box once there (the dialog's content comes later): its wheel.
    const [boxNode, setBoxNode] = useState<HTMLDivElement | null>(null);
    const drag = useRef<null | { x: number; y: number }>(null);

    /** Zoomed around the box's centre. */
    const zoom = (factor: number) => {
        const rect = box.current?.getBoundingClientRect();
        setView((v) =>
            zoomAt(v, factor, {
                x: (rect?.width ?? 0) / 2,
                y: (rect?.height ?? 0) / 2,
            }),
        );
    };

    // The wheel zooms around the pointer, the page not scrolled (a passive
    // listener can't prevent it).
    useEffect(() => {
        const node = boxNode;
        if (!node) return;
        const onWheel = (event: WheelEvent) => {
            event.preventDefault();
            const rect = node.getBoundingClientRect();
            setView((v) =>
                zoomAt(v, wheelFactor(event.deltaY), {
                    x: event.clientX - rect.left,
                    y: event.clientY - rect.top,
                }),
            );
        };
        node.addEventListener('wheel', onWheel, { passive: false });
        return () => node.removeEventListener('wheel', onWheel);
    }, [boxNode]);

    const onKeyDown = (event: ReactKeyboardEvent) => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const step = event.shiftKey ? PAN_STEP * 4 : PAN_STEP;
        const moves: Record<string, () => void> = {
            '0': () => setView(PAN_ZOOM_FIT),
            '+': () => zoom(ZOOM_STEP),
            '-': () => zoom(1 / ZOOM_STEP),
            '=': () => zoom(ZOOM_STEP),
            _: () => zoom(1 / ZOOM_STEP),
            // The arrows move the view: the drawing goes the other way.
            ArrowDown: () => setView((v) => panBy(v, 0, -step)),
            ArrowLeft: () => setView((v) => panBy(v, step, 0)),
            ArrowRight: () => setView((v) => panBy(v, -step, 0)),
            ArrowUp: () => setView((v) => panBy(v, 0, step)),
        };
        const move = moves[event.key];
        if (!move) return;
        event.preventDefault();
        move();
    };

    const percent = Math.round(view.scale * 100);
    const tool = (
        label: string,
        icon: ReactNode,
        onClick: () => void,
        disabled = false,
    ) => (
        <Button
            aria-label={label}
            disabled={disabled}
            size="icon"
            title={label}
            variant="ghost"
            onClick={onClick}
        >
            {icon}
        </Button>
    );

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'flex',
                    'flex-col',
                    'h-[calc(100dvh-2rem)]',
                    'sm:max-w-[calc(100vw-2rem)]',
                    'w-[calc(100vw-2rem)]',
                )}
                data-slot="rich-text-editor-diagram-expanded"
                onKeyDown={onKeyDown}
                onOpenAutoFocus={(event) => {
                    // The drawing focused: its keys work at once.
                    event.preventDefault();
                    box.current?.focus();
                }}
            >
                <DialogHeader
                    className={cn(
                        'flex-row',
                        'flex-wrap',
                        'gap-2',
                        'items-center',
                        'pr-8',
                    )}
                >
                    <DialogTitle
                        className={cn('flex-1', 'min-w-0', 'truncate')}
                    >
                        {title || __p('editor', 'Diagram')}
                    </DialogTitle>
                    <DialogDescription className={cn('sr-only')}>
                        {__(
                            'Zoom with + and - or the wheel, move with the arrows or by dragging, 0 to fit.',
                        )}
                    </DialogDescription>
                    <div
                        aria-label={__p('diagram', 'Zoom')}
                        className={cn('flex', 'gap-1', 'items-center')}
                        role="toolbar"
                    >
                        {tool(
                            __('Zoom out'),
                            <ZoomOut />,
                            () => zoom(1 / ZOOM_STEP),
                            view.scale <= 0.25,
                        )}
                        <span
                            aria-live="polite"
                            className={cn(
                                'tabular-nums',
                                'text-center',
                                'text-muted-foreground',
                                'text-xs',
                                'w-12',
                            )}
                            data-slot="diagram-zoom"
                        >
                            {__('%d%%', percent)}
                        </span>
                        {tool(
                            __('Zoom in'),
                            <ZoomIn />,
                            () => zoom(ZOOM_STEP),
                            view.scale >= 8,
                        )}
                        {tool(__('Fit to the window'), <Scan />, () =>
                            setView(PAN_ZOOM_FIT),
                        )}
                    </div>
                </DialogHeader>
                <div
                    aria-label={__(
                        'Diagram: + and - zoom, the arrows move it, 0 fits it.',
                    )}
                    className={cn(
                        'active:cursor-grabbing',
                        'cursor-grab',
                        'flex-1',
                        'focus-visible:outline-none',
                        'focus-visible:ring-2',
                        'focus-visible:ring-ring',
                        'min-h-0',
                        'overflow-hidden',
                        'relative',
                        'rounded-md',
                        'touch-none',
                    )}
                    data-slot="diagram-canvas"
                    ref={(node) => {
                        box.current = node;
                        setBoxNode(node);
                    }}
                    role="application"
                    tabIndex={0}
                    onPointerCancel={() => {
                        drag.current = null;
                    }}
                    onPointerDown={(event) => {
                        drag.current = { x: event.clientX, y: event.clientY };
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                        const from = drag.current;
                        if (!from) return;
                        drag.current = { x: event.clientX, y: event.clientY };
                        setView((v) =>
                            panBy(
                                v,
                                event.clientX - from.x,
                                event.clientY - from.y,
                            ),
                        );
                    }}
                    onPointerUp={() => {
                        drag.current = null;
                    }}
                >
                    <div
                        className={cn('absolute', 'inset-0', 'origin-top-left')}
                        style={{
                            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                        }}
                    >
                        <RenderedSource
                            className={cn('h-full', 'select-none')}
                            fit
                            kind="diagram"
                            source={source}
                        />
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/**
 * A diagram or a formula block: drawn; while editing, a pencil (or a
 * double click) opens its source. A new one opens its source at once.
 */
function SourceBlock({
    attribute,
    deleteNode,
    editor,
    kind,
    node,
    updateAttributes,
}: NodeViewProps & { attribute: 'latex' | 'source'; kind: SourceKind }) {
    const { __ } = useI18N();
    const editable = useEditorEditable(editor);
    const source = String(node.attrs[attribute] ?? '');
    // Just inserted (empty): its source opens.
    const [editing, setEditing] = useState(editable && !source);
    // Saved once: kept, even if its source was empty when opened.
    const saved = useRef(false);
    const label =
        kind === 'diagram' ? __('Edit the diagram') : __('Edit the formula');
    // A diagram shown on its own, as large as the window allows.
    const [expanded, setExpanded] = useState(false);
    const expandable = kind === 'diagram' && !!source.trim();
    return (
        <EmbedFrame
            className={cn(
                'border',
                'flex',
                'justify-center',
                'p-4',
                'rounded-lg',

                kind === 'diagram' && 'bg-card',
            )}
            slot={
                kind === 'diagram'
                    ? 'rich-text-editor-diagram'
                    : 'rich-text-editor-math-block'
            }
        >
            {editable && (
                <EditButton label={label} onClick={() => setEditing(true)} />
            )}
            {expandable && (
                <button
                    aria-label={__('Expand the diagram')}
                    className={cn(
                        'absolute',
                        'bg-background/80',
                        'hover:bg-muted',
                        'p-1',
                        'rounded-sm',
                        'text-muted-foreground',
                        'top-2',
                        'z-10',

                        // Left of the caption and the pencil, while editing.
                        editable ? 'right-16' : 'right-2',
                    )}
                    title={__('Expand the diagram')}
                    type="button"
                    onClick={() => setExpanded(true)}
                >
                    <Maximize2 className={cn('size-4')} />
                </button>
            )}
            {editable && (
                <CaptionButton
                    attrs={node.attrs}
                    className={cn(
                        'absolute',
                        'bg-background/80',
                        'right-9',
                        'top-2',
                        'z-10',
                    )}
                    onSave={updateAttributes}
                />
            )}
            <div
                className={cn('max-w-full', 'min-w-0', 'w-full')}
                onDoubleClick={() => editable && setEditing(true)}
            >
                <RenderedSource
                    kind={kind === 'diagram' ? 'diagram' : 'math'}
                    source={source}
                />
            </div>
            {expanded && (
                <ExpandedDiagram
                    source={source}
                    title={String(node.attrs.title ?? '')}
                    onOpenChange={setExpanded}
                />
            )}
            {editing && (
                <SourceDialog
                    initial={source || SOURCE_EXAMPLES[kind]}
                    kind={kind}
                    open
                    onOpenChange={(open) => {
                        if (open) return;
                        setEditing(false);
                        // Left before its first save: not kept.
                        if (!source && !saved.current) deleteNode();
                    }}
                    onSave={(next) => {
                        saved.current = true;
                        updateAttributes({ [attribute]: next });
                    }}
                />
            )}
        </EmbedFrame>
    );
}

/** A Mermaid diagram. */
export function DiagramView(props: NodeViewProps) {
    return <SourceBlock {...props} attribute="source" kind="diagram" />;
}

/** A formula on its own line. */
export function MathBlockView(props: NodeViewProps) {
    return <SourceBlock {...props} attribute="latex" kind="mathBlock" />;
}

/** A formula inside a line: a click on it, while editing, opens its LaTeX. */
export function MathInlineView({
    deleteNode,
    editor,
    node,
    updateAttributes,
}: NodeViewProps) {
    const { __ } = useI18N();
    const editable = useEditorEditable(editor);
    const latex = String(node.attrs.latex ?? '');
    const [editing, setEditing] = useState(editable && !latex);
    const saved = useRef(false);
    return (
        <NodeViewWrapper
            as="span"
            className={cn(
                'inline-block',
                'px-0.5',
                'rounded-sm',
                editable && 'cursor-pointer',
                editable && 'hover:bg-muted',
            )}
            contentEditable={false}
            data-slot="rich-text-editor-math-inline"
            role={editable ? 'button' : undefined}
            tabIndex={editable ? 0 : undefined}
            title={editable ? __('Edit the formula') : undefined}
            onClick={() => editable && setEditing(true)}
        >
            <RenderedSource display={false} kind="math" source={latex} />
            {editing && (
                <SourceDialog
                    initial={latex || SOURCE_EXAMPLES.mathInline}
                    kind="mathInline"
                    open
                    onOpenChange={(open) => {
                        if (open) return;
                        setEditing(false);
                        if (!latex && !saved.current) deleteNode();
                    }}
                    onSave={(next) => {
                        saved.current = true;
                        updateAttributes({ latex: next });
                    }}
                />
            )}
        </NodeViewWrapper>
    );
}

/** A heading listed by the table of contents. */
interface IHeading {
    id: null | string;
    level: number;
    text: string;
}

/**
 * The page's headings down to a level, as links to them, kept up to date
 * as the page changes. While editing, the level is picked here.
 */
export function TableOfContentsView({
    editor,
    node,
    updateAttributes,
}: NodeViewProps) {
    const { __, __p } = useI18N();
    const editable = useEditorEditable(editor);
    const maxLevel = Number(node.attrs.maxLevel) || 3;
    const headings: IHeading[] | null = useEditorState<IHeading[]>({
        editor,
        equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
        selector: ({ editor: e }): IHeading[] => {
            const list: IHeading[] = [];
            e.state.doc.descendants((n) => {
                if (n.type.name === 'heading') {
                    list.push({
                        id: (n.attrs['busypeople.id'] as null | string) ?? null,
                        level: Number(n.attrs.level),
                        text: n.textContent,
                    });
                    return false;
                }
                return true;
            });
            return list;
        },
    });
    const shown = (headings ?? []).filter(
        (h) => h.level <= maxLevel && h.text.trim(),
    );
    const jump = (id: null | string) => {
        const selector = id ? blockSelector(id) : null;
        const target = selector
            ? editor.view.dom.querySelector<HTMLElement>(selector)
            : null;
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return (
        <EmbedFrame
            className={cn(
                'bg-muted/30',
                'border',
                'px-4',
                'py-3',
                'rounded-lg',
            )}
            slot="rich-text-editor-toc"
        >
            <div
                className={cn(
                    'flex',
                    'items-center',
                    'justify-between',
                    'mb-1',
                )}
            >
                <span
                    className={cn(
                        'font-medium',
                        'text-muted-foreground',
                        'text-xs',
                        'uppercase',
                    )}
                >
                    {__p('editor-toc', 'Contents')}
                </span>
                {editable && (
                    <label
                        className={cn(
                            'flex',
                            'gap-1',
                            'items-center',
                            'text-muted-foreground',
                            'text-xs',
                        )}
                    >
                        {__p('editor-toc', 'Down to')}
                        <select
                            className={cn(
                                'bg-transparent',
                                'rounded-sm',
                                'text-xs',
                            )}
                            value={maxLevel}
                            onChange={(e) =>
                                updateAttributes({
                                    maxLevel: Number(e.target.value),
                                })
                            }
                        >
                            {[1, 2, 3].map((level) => (
                                <option key={level} value={level}>
                                    {__('Heading %s', level)}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>
            {shown.length ? (
                <nav aria-label={__p('editor-toc', 'Contents')}>
                    <ul
                        className={cn('flex', 'flex-col', 'gap-0.5', 'text-sm')}
                    >
                        {shown.map((h, index) => (
                            <li
                                key={h.id ?? index}
                                style={{
                                    paddingLeft: `${(h.level - 1) * 1}rem`,
                                }}
                            >
                                <button
                                    className={cn(
                                        'hover:underline',
                                        'text-left',
                                        'underline-offset-4',
                                    )}
                                    type="button"
                                    onClick={() => jump(h.id)}
                                >
                                    {h.text}
                                </button>
                            </li>
                        ))}
                    </ul>
                </nav>
            ) : (
                <p className={cn('text-muted-foreground', 'text-sm')}>
                    {__('Headings of the page show here.')}
                </p>
            )}
        </EmbedFrame>
    );
}

/**
 * A quoted chat message: its author, chat and date, its text, a link to
 * it in the chat. One the reader can't see, or one of a private (end-to-end
 * encrypted) chat, is said so, nothing of it shown.
 */
export function MessageQuoteView({ node }: NodeViewProps) {
    const { __, locale } = useI18N();
    const nameOf = useResolvedMemberName();
    const { hidden, href, linkComponent: Link } = useReferences();
    const id = String(node.attrs.message ?? '');
    const message = useReference('message', id);
    const author = useReference('member', message?.author ?? '');
    const target = message ? href('message', id, message) : null;
    // No author (their data erased), or one no longer known: a former
    // member; "Someone" while it's read.
    const who =
        message && (!message.author || author?.deleted)
            ? __('Former member')
            : (author && nameOf(author)) || __('Someone');
    const when = message?.created_at
        ? DateTime.fromISO(message.created_at)
              .setLocale(locale?.luxonCode ?? 'en-US')
              .toLocaleString(DateTime.DATETIME_MED)
        : '';

    let body: ReactNode;
    if (hidden) {
        body = (
            <UnavailableReference>
                {__('A chat message, not shown here')}
            </UnavailableReference>
        );
    } else if (!message) {
        body = (
            <span className={cn('text-muted-foreground', 'text-sm')}>…</span>
        );
    } else if (message.deleted) {
        body = (
            <UnavailableReference>
                {__('This message was deleted.')}
            </UnavailableReference>
        );
    } else if (message.restricted) {
        body = (
            <UnavailableReference>
                {__("A message you can't see.")}
            </UnavailableReference>
        );
    } else if (!canQuoteMessage(message)) {
        // A private chat's (the server answers only that): nothing of it.
        body = (
            <UnavailableReference>
                {__('Message from a private chat, not shown')}
            </UnavailableReference>
        );
    } else {
        body = (
            <>
                <p className={cn('text-muted-foreground', 'text-xs')}>
                    {[who, message.chat?.name, when]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
                <p className={cn('text-sm', 'whitespace-pre-wrap')}>
                    {message.body || __('A message')}
                </p>
                {target && Link && (
                    <Link
                        className={cn(
                            'hover:underline',
                            'text-muted-foreground',
                            'text-xs',
                            'underline-offset-4',
                        )}
                        href={target}
                    >
                        {__('Open in the chat')}
                    </Link>
                )}
            </>
        );
    }
    return (
        <EmbedFrame
            className={cn('border-l-4', 'flex', 'gap-3', 'pl-4', 'py-1')}
            slot="rich-text-editor-message-quote"
        >
            <MessageSquare
                aria-hidden
                className={cn(
                    'mt-0.5',
                    'shrink-0',
                    'size-4',
                    'text-muted-foreground',
                )}
            />
            <div className={cn('flex', 'flex-col', 'gap-1', 'min-w-0')}>
                {body}
            </div>
        </EmbedFrame>
    );
}

/**
 * A calendar event (or one occurrence of a recurring one): its title, when
 * and where, a link to it in the calendar. Busy-only, it shows as busy;
 * one the reader can't see is said so.
 */
export function EventCardView({ node }: NodeViewProps) {
    const { __, __p, locale } = useI18N();
    const { get, hidden, href, linkComponent: Link, request } = useReferences();
    const id = String(node.attrs.event ?? '');
    const occurrence = (node.attrs.occurrence as null | string) ?? undefined;
    useEffect(() => {
        if (id) request([{ id, kind: 'event', occurrence }]);
    }, [id, occurrence, request]);
    const event = get('event', answerKey({ id, kind: 'event', occurrence }));
    const target = event ? href('event', id, event) : null;
    const luxon = locale?.luxonCode ?? 'en-US';
    const when = (() => {
        if (!event?.start) return '';
        const start = DateTime.fromISO(event.start).setLocale(luxon);
        if (event.all_day) return start.toLocaleString(DateTime.DATE_HUGE);
        const end = event.end
            ? DateTime.fromISO(event.end).setLocale(luxon)
            : null;
        const day = start.toLocaleString(DateTime.DATE_HUGE);
        const from = start.toLocaleString(DateTime.TIME_SIMPLE);
        return end
            ? `${day}, ${from} – ${end.toLocaleString(DateTime.TIME_SIMPLE)}`
            : `${day}, ${from}`;
    })();

    let body: ReactNode;
    if (hidden) {
        body = (
            <UnavailableReference>
                {__('An event, not shown here')}
            </UnavailableReference>
        );
    } else if (!event) {
        body = (
            <span className={cn('text-muted-foreground', 'text-sm')}>…</span>
        );
    } else if (event.deleted) {
        body = (
            <UnavailableReference>
                {__('This event was deleted.')}
            </UnavailableReference>
        );
    } else if (event.restricted) {
        body = (
            <UnavailableReference>
                {__("An event you can't see.")}
            </UnavailableReference>
        );
    } else {
        const title = event.busy
            ? __p('reference', 'Busy')
            : event.title || __('Untitled event');
        body = (
            <>
                <p
                    className={cn(
                        'font-medium',
                        event.cancelled && 'line-through',
                        event.cancelled && 'text-muted-foreground',
                    )}
                >
                    {target && Link ? (
                        <Link
                            className={cn(
                                'hover:underline',
                                'underline-offset-4',
                            )}
                            href={target}
                        >
                            {title}
                        </Link>
                    ) : (
                        title
                    )}
                    {event.cancelled && (
                        <span className={cn('ml-2', 'no-underline', 'text-xs')}>
                            {__p('reference', 'Cancelled')}
                        </span>
                    )}
                </p>
                <p
                    className={cn(
                        'flex',
                        'gap-1.5',
                        'items-center',
                        'text-muted-foreground',
                        'text-sm',
                    )}
                >
                    {when}
                    {event.recurring && (
                        <Repeat
                            aria-label={__p('event', 'Recurring')}
                            className={cn('size-3.5')}
                        />
                    )}
                </p>
                {event.location && !event.busy && (
                    <p
                        className={cn(
                            'flex',
                            'gap-1.5',
                            'items-center',
                            'text-muted-foreground',
                            'text-sm',
                        )}
                    >
                        <MapPin aria-hidden className={cn('size-3.5')} />
                        {event.location}
                    </p>
                )}
            </>
        );
    }
    return (
        <EmbedFrame
            className={cn(
                'bg-card',
                'border',
                'flex',
                'gap-3',
                'p-3',
                'rounded-lg',
            )}
            slot="rich-text-editor-event-card"
        >
            <CalendarDays
                aria-hidden
                className={cn(
                    'mt-0.5',
                    'shrink-0',
                    'size-5',
                    'text-muted-foreground',
                )}
            />
            <div className={cn('flex', 'flex-col', 'gap-0.5', 'min-w-0')}>
                {body}
            </div>
        </EmbedFrame>
    );
}

/**
 * A link to a page, as a card: its name, leading to it. A page the reader
 * can't open (gone, or not shared with them) is said so, its name kept
 * hidden; one in the trash shows dimmed.
 */
export function PageLinkView({ node }: NodeViewProps) {
    const { __, __p } = useI18N();
    const { hidden, href, linkComponent: Link } = useReferences();
    const id = String(node.attrs.document ?? '');
    const page = useReference('document', id);
    const target =
        page && !page.deleted && !page.restricted
            ? href('document', id, page)
            : null;

    let body: ReactNode;
    if (hidden) {
        body = (
            <UnavailableReference>
                {__('A link to a page, not shown here')}
            </UnavailableReference>
        );
    } else if (!page) {
        body = (
            <span className={cn('text-muted-foreground', 'text-sm')}>…</span>
        );
    } else if (page.deleted) {
        body = (
            <UnavailableReference>
                {__('This page was deleted.')}
            </UnavailableReference>
        );
    } else if (page.restricted) {
        body = (
            <UnavailableReference>
                {__("A page you can't open.")}
            </UnavailableReference>
        );
    } else {
        const name = page.name || __('Untitled');
        body = (
            <p
                className={cn(
                    'flex',
                    'gap-2',
                    'items-center',
                    'min-w-0',

                    page.trashed && 'text-muted-foreground',
                )}
            >
                {target && Link ? (
                    <Link
                        className={cn(
                            'font-medium',
                            'hover:underline',
                            'truncate',
                            'underline-offset-4',
                        )}
                        href={target}
                    >
                        {name}
                    </Link>
                ) : (
                    <span className={cn('font-medium', 'truncate')}>
                        {name}
                    </span>
                )}
                {page.trashed && (
                    <span
                        className={cn(
                            'flex',
                            'gap-1',
                            'items-center',
                            'shrink-0',
                            'text-xs',
                        )}
                    >
                        <Trash2 aria-hidden className={cn('size-3')} />
                        {__p('reference', 'In the trash')}
                    </span>
                )}
            </p>
        );
    }
    return (
        <EmbedFrame
            className={cn(
                'bg-card',
                'border',
                'flex',
                'gap-3',
                'items-center',
                'p-3',
                'rounded-lg',
            )}
            slot="rich-text-editor-page-link"
        >
            <FileText
                aria-hidden
                className={cn('shrink-0', 'size-5', 'text-muted-foreground')}
            />
            <div className={cn('min-w-0')}>{body}</div>
        </EmbedFrame>
    );
}
