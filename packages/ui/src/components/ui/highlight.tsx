import * as React from 'react';

import { markWords } from '@busypeople/lib/strings/match';
import { cn } from '@busypeople/ui/lib/utils';

/** A character without its accents, lower-cased, for matching. */
const fold = (s: string) =>
    s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Where `query` is in `text`: [start, end) ranges, ignoring case and accents. */
function matches(text: string, query: string): [number, number][] {
    const needle = fold(query.trim());
    if (!needle) return [];
    // Folded character by character, to map back onto `text`.
    const folded: string[] = [];
    const origin: number[] = [];
    for (let i = 0; i < text.length; i++) {
        const f = fold(text[i]);
        for (const c of f) {
            folded.push(c);
            origin.push(i);
        }
    }
    const haystack = folded.join('');
    const found: [number, number][] = [];
    let from = 0;
    for (;;) {
        const at = haystack.indexOf(needle, from);
        if (at < 0) break;
        const end = at + needle.length - 1;
        found.push([origin[at], origin[end] + 1]);
        from = at + needle.length;
    }
    return found;
}

/** Where the words of `query` are in `text`: [start, end) ranges. */
function wordRanges(text: string, query: string): [number, number][] {
    const found: [number, number][] = [];
    let at = 0;
    for (const part of markWords(text, query)) {
        if (part.match) found.push([at, at + part.text.length]);
        at += part.text.length;
    }
    return found;
}

interface IHighlightProps {
    className?: string;
    /** What was searched for: its matches are marked. */
    query: string;
    text: string;
    /**
     * Each word of the query marked on its own, wherever it is (a member
     * search matches words across first name, last name, email…); else
     * the whole query, as typed.
     */
    words?: boolean;
}

/**
 * A text with what was searched for lightly marked (case and accents
 * ignored): to see why a result matches.
 */
export function Highlight({ className, query, text, words }: IHighlightProps) {
    const found = words ? wordRanges(text, query) : matches(text, query);
    if (!found.length) return <>{text}</>;
    const parts: React.ReactNode[] = [];
    let last = 0;
    for (const [start, end] of found) {
        if (start > last) parts.push(text.slice(last, start));
        parts.push(
            <mark
                className={cn(
                    'bg-amber-200/60',
                    'dark:bg-amber-400/25',
                    'rounded-xs',
                    'text-inherit',

                    className,
                )}
                data-slot="highlight"
                key={start}
            >
                {text.slice(start, end)}
            </mark>,
        );
        last = end;
    }
    if (last < text.length) parts.push(text.slice(last));
    return <>{parts}</>;
}
