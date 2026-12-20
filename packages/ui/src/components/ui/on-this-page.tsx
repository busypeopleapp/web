import * as React from 'react';

import useI18N from '@busypeople/ui/hooks/i18n/use';
import { cn } from '@busypeople/ui/lib/utils';

/** A section of the page: its element's `id`, and its name. */
export interface IOnThisPageItem {
    id: string;
    label: string;
}

interface IOnThisPageProps {
    className?: string;
    items: IOnThisPageItem[];
}

/** How long, in milliseconds, a section named by the address is kept in view while the page loads. */
const HASH_SETTLE_MS = 1500;

/**
 * The page's sections, to jump to one; the one being read is marked as the
 * page scrolls (whatever element scrolls it). A section named by the
 * address (`#export`) is scrolled to when the page opens.
 */
export function OnThisPage({ className, items }: IOnThisPageProps) {
    const { __ } = useI18N();
    const [current, setCurrent] = React.useState(items[0]?.id);
    const key = items.map((i) => i.id).join(',');

    React.useEffect(() => {
        const ids = key.split(',');
        const elements = ids
            .map((id) => document.getElementById(id))
            .filter((e): e is HTMLElement => !!e);
        if (!elements.length) return;
        // The sections in the top third of the screen; the current one is
        // the first of them, else the last one above it.
        const visible = new Set<string>();
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) visible.add(entry.target.id);
                    else visible.delete(entry.target.id);
                }
                const first = ids.find((id) => visible.has(id));
                if (first) {
                    setCurrent(first);
                    return;
                }
                const above = elements.filter(
                    (e) => e.getBoundingClientRect().top < 0,
                );
                const last = above[above.length - 1];
                if (last) setCurrent(last.id);
            },
            { rootMargin: '0px 0px -66% 0px' },
        );
        for (const e of elements) observer.observe(e);
        return () => observer.disconnect();
    }, [key]);

    // Opened on a section (`/preferences#export`): it's brought to the top,
    // again while the sections above it load and push it down, until the
    // person scrolls themselves.
    React.useEffect(() => {
        const id = decodeURIComponent(window.location.hash.slice(1));
        if (!id || !key.split(',').includes(id)) return;
        const started = performance.now();
        let frame = 0;
        let stopped = false;
        const stop = () => {
            stopped = true;
        };
        const events = ['keydown', 'pointerdown', 'touchstart', 'wheel'];
        for (const e of events) {
            window.addEventListener(e, stop, { capture: true, once: true });
        }
        const settle = () => {
            if (stopped) return;
            const target = document.getElementById(id);
            if (target && Math.abs(target.getBoundingClientRect().top) > 1) {
                target.scrollIntoView({ block: 'start' });
                setCurrent(id);
            }
            if (performance.now() - started < HASH_SETTLE_MS) {
                frame = requestAnimationFrame(settle);
            }
        };
        frame = requestAnimationFrame(settle);
        return () => {
            cancelAnimationFrame(frame);
            for (const e of events) {
                window.removeEventListener(e, stop, { capture: true });
            }
        };
    }, [key]);

    const jump = (event: React.MouseEvent, id: string) => {
        event.preventDefault();
        const target = document.getElementById(id);
        if (!target) return;
        const reduced = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        target.scrollIntoView({
            behavior: reduced ? 'auto' : 'smooth',
            block: 'start',
        });
        setCurrent(id);
    };

    return (
        <nav
            aria-label={__('On this page')}
            className={cn(
                'border-l',
                'flex',
                'flex-col',
                'gap-0.5',

                className,
            )}
            data-slot="on-this-page"
        >
            <span
                className={cn(
                    'font-medium',
                    'pb-2',
                    'pl-3.5',
                    'text-muted-foreground',
                    'text-xs',
                )}
            >
                {__('On this page')}
            </span>
            {items.map((item) => (
                <a
                    aria-current={item.id === current ? 'location' : undefined}
                    className={cn(
                        '-ml-px',
                        'aria-[current=location]:border-primary',
                        'aria-[current=location]:font-medium',
                        'aria-[current=location]:text-foreground',
                        'border-l-2',
                        'border-transparent',
                        'hover:text-foreground',
                        'pl-3.5',
                        'py-1',
                        'text-muted-foreground',
                        'text-sm',
                        'transition-colors',
                    )}
                    href={`#${item.id}`}
                    key={item.id}
                    onClick={(event) => jump(event, item.id)}
                >
                    {item.label}
                </a>
            ))}
        </nav>
    );
}
