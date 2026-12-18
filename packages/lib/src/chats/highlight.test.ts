import { highlightTerms } from '@busypeople/lib/chats/highlight';

import { describe, it } from 'vitest';

const marked = (text: string, query: string) =>
    highlightTerms(text, query)
        .map((p) => (p.match ? `[${p.text}]` : p.text))
        .join('');

describe('highlightTerms', () => {
    it.concurrent('marks word starts, accents and case aside', ({ expect }) => {
        expect(marked('Réunion de planning', 'reu PLAN')).toBe(
            '[Réu]nion de [plan]ning',
        );
        // Not inside a word.
        expect(marked('replanning', 'plan')).toBe('replanning');
        expect(marked('Plan, plan.', 'plan')).toBe('[Plan], [plan].');
    });

    it.concurrent('keeps the text as is without a query', ({ expect }) => {
        expect(highlightTerms('Hello', '  ')).toEqual([
            { match: false, text: 'Hello' },
        ]);
        expect(highlightTerms('', 'x')).toEqual([]);
    });
});
